import './migrate.js';
import { linux, windowSize, saveSize, autostart } from './desktop.js';
import { installMpris } from './mpris.js';
import { dataDir } from '../services/paths.js';
import { saveTrack } from '../services/saveTrack.js';
import { scanLocal, localFile, localExtensions, localMediaFile } from '../services/local.js';
import {bio,trends} from '../services/discovery.js';
import {execFile as runServiceCommand} from 'node:child_process';
import {forPlayer,forwardAudio} from '../services/relay.js';
import {connect, testRoute, type Route} from '../services/network.js';
import {session} from 'electron';
// Должен импортироваться первым: переносит старые данные до инициализации electron-store.
import { screen, app, BrowserWindow, dialog, ipcMain, Menu, nativeImage, protocol, shell, Tray } from 'electron';
import {
  createReadStream,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
} from 'node:fs';
import path from 'node:path';
import {open,stat} from 'node:fs/promises';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { cacheStream, cacheInfo, cachedFile, clearCache, getCacheDir, setCacheDir } from '../services/cache.js';
import { artistPhoto, cacheCover } from '../services/covers.js';
import { logger } from '../services/logger.js';
import { findLyrics } from '../services/lyrics.js';
import { importLink, resolveStream, search } from '../services/searchHub.js';
import { freshReleases } from '../services/releases.js';
import { similarForArtists } from '../services/similar.js';
import { getData, setData } from '../services/store.js';
import type { AppData, SourceFilter, StorageInfo, Track } from '../types.js';

app.commandLine.appendSwitch('js-flags','--optimize-for-size');
const currentDir = path.dirname(fileURLToPath(import.meta.url));

let tray: Tray | null = null;
let minimizeToTray = false;
let quitting = false;

process.on('unhandledRejection', (reason) => {
  logger.error('MAIN', 'необработанная ошибка', reason instanceof Error ? reason.message : String(reason));
});
process.on('uncaughtException', (error) => {
  logger.error('MAIN', 'исключение', error.message);
});

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'media',
    privileges: { standard: true, secure: true, stream: true, supportFetchAPI: true, corsEnabled: true, bypassCSP: true },
  },
]);

let mainWindow: BrowserWindow | null = null;
let floating:BrowserWindow|null=null
ipcMain.handle('lotus:overlay',(_event,action:string,w:number,h:number,x:number,y:number)=>{
  if(!mainWindow)return
  if(action==='restore'){mainWindow.show();mainWindow.focus();return}
  if(action==='off'){floating?.destroy();floating=null;return}
  if(!floating&&action!=='on')return
  const area=screen.getDisplayMatching(mainWindow.getBounds()).workArea
  const width=Math.round(Math.min(w,800,area.width-24)),height=Math.round(Math.min(h,680,area.height-24))
  const bounds={width,height,x:area.x+12+Math.round((area.width-width-24)*x),y:area.y+12+Math.round((area.height-height-24)*y)}
  if(!floating){
    const win=new BrowserWindow({...bounds,show:false,transparent:true,hasShadow:false,frame:false,resizable:false,alwaysOnTop:true,skipTaskbar:true,title:'Lotus Mini',webPreferences:{backgroundThrottling:false,preload:path.join(currentDir,'..','preload.cjs'),sandbox:linux,contextIsolation:true,nodeIntegration:false}})
    floating=win
    win.on('closed',()=>{if(floating===win){floating=null;mainWindow?.webContents.send('lotus:overlay-close')}})
    if(app.isPackaged)void win.loadFile(path.join(currentDir,'..','..','dist','index.html'),{hash:'overlay'})
    else void win.loadURL((process.env.VIBECLOUD_DEV_URL||'http://127.0.0.1:5173')+'/#overlay')
    win.once('ready-to-show',()=>{if(!win.isDestroyed())win.showInactive()})
  }else floating.setBounds(bounds)
})

function createWindow(): void {
  mainWindow = new BrowserWindow({
    icon:path.join(currentDir,'..','..','build','lotus.png'),
    ...windowSize(),
    backgroundColor: '#0E0E10',
    frame: false,hasShadow:false,
    title: 'Lotus',
    webPreferences: {
      preload: path.join(currentDir, '..', 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: linux,
      spellcheck: false,backgroundThrottling:false,
    },
  });

  const devUrl = process.env.VIBECLOUD_DEV_URL || 'http://127.0.0.1:5173';
  if (!app.isPackaged) {
    void mainWindow.loadURL(devUrl);
    mainWindow.webContents.openDevTools({ mode: 'detach' });
  } else {
    void mainWindow.loadFile(path.join(currentDir, '..', '..', 'dist', 'index.html'));
  }

  // Крестик может прятать окно в трей — музыка продолжает играть.
  mainWindow.on('close', (event) => {
    if (mainWindow) saveSize(mainWindow);
    if (tray && minimizeToTray && !quitting && mainWindow && !mainWindow.isDestroyed()) {
      event.preventDefault();
      mainWindow.hide();
    }
  });
  mainWindow.on('closed', () => { mainWindow = null; floating?.destroy(); });
}

function folderStats(folder: string): { files: number; bytes: number } {
  const result = { files: 0, bytes: 0 };
  if (!existsSync(folder)) return result;
  const walk = (dir: string) => {
    let entries: import('node:fs').Dirent[] = [];
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      try {
        if (entry.isDirectory()) walk(full);
        else {
          result.bytes += statSync(full).size;
          result.files += 1;
        }
      } catch {
        /* файл мог исчезнуть */
      }
    }
  };
  walk(folder);
  return result;
}

function isInside(child: string, parent: string): boolean {
  const relative = path.relative(path.resolve(parent), path.resolve(child));
  return Boolean(relative) && !relative.startsWith('..') && !path.isAbsolute(relative);
}

function storageInfo(): StorageInfo {
  const userData = app.getPath('userData');
  const cacheDir = getCacheDir();
  const downloadsDir = path.join(userData, 'downloads');
  const artworkDir = linux ? path.join(dataDir(),'covers') : path.join(userData, 'artwork');
  const all = folderStats(userData);
  const cache = folderStats(cacheDir);
  const downloads = folderStats(downloadsDir);
  const artwork = folderStats(artworkDir);
  const cacheInside = isInside(cacheDir, userData);
  const other = {
    files: Math.max(0, all.files - downloads.files - (linux ? 0 : artwork.files) - (cacheInside ? cache.files : 0)),
    bytes: Math.max(0, all.bytes - downloads.bytes - (linux ? 0 : artwork.bytes) - (cacheInside ? cache.bytes : 0)),
  };
  return {
    userData,
    cacheDir,
    cache,
    downloads,
    artwork,
    other,
    total: other.bytes + cache.bytes + downloads.bytes + artwork.bytes,
  };
}

async function trayIcon(): Promise<import('electron').NativeImage> {
  const iconPath = path.join(currentDir, '..', '..', 'build', 'lotus.png');
  if (existsSync(iconPath)) {
    const image = nativeImage.createFromPath(iconPath);
    if (!image.isEmpty()) return image.resize({width:24,height:24});
  }
  return app.getFileIcon(process.execPath);
}

function refreshTrayMenu(): void {
  if (!tray) return;
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Показать Lotus', click: () => { mainWindow?.show(); mainWindow?.focus(); } },
    ...[['Оверлей','overlay'],['Текст в оверлее','lines'],['В избранное / убрать','like'],['Звук','mute'],['Предыдущий','prev'],['Следующий','next']].map(([label,id])=>({label,click:()=>{mainWindow?.webContents.send('lotus-menu',id)}})),
    { label: 'Воспроизвести / пауза', click: () => { mainWindow?.webContents.send('tray:toggle'); } },
    ...(linux ? [
      { label: 'Следующая композиция', click: () => mainWindow?.webContents.send('media:command',{action:'next'}) },
      { label: 'Предыдущая композиция', click: () => mainWindow?.webContents.send('media:command',{action:'previous'}) },
      { label: 'Показать текущий трек', click: () => {
        mainWindow?.show(); mainWindow?.focus(); mainWindow?.webContents.send('media:command',{action:'show'});
      } },
    ] : []),
    { type: 'separator' },
    { label: 'Выход из Lotus', click: () => { quitting = true; app.quit(); } },
  ]));
}

function registerIpc(): void {
  ipcMain.handle('music:route',(_event,route:Route)=>connect(session.defaultSession,route));
  ipcMain.handle('music:zapret', async (_event, start:boolean)=>{
    if(process.platform!=='win32')return 'Только для Windows';
    const query=(verb:'query'|'start')=>new Promise<string>(resolve=>{
      runServiceCommand((process.env.SystemRoot||'C:/Windows')+'/System32/sc.exe',[verb,'zapret'],{windowsHide:true,timeout:6000},(err,out)=>{
        if(err)return resolve(err.code===1060?'Служба zapret не установлена':err.code===5?'Недостаточно прав для запуска службы':'Ошибка службы Windows '+err.code);
        resolve(out.includes('RUNNING')?'Служба запущена':out.includes('STOPPED')?'Служба остановлена':'Служба меняет состояние');
      });
    });
    const status=await query('query');
    if(start!==true||status!=='Служба остановлена')return status;
    const result=await query('start');
    if(result!=='Служба меняет состояние')return result;
    await new Promise(resolve=>setTimeout(resolve,1200));
    return query('query');
  });
  ipcMain.handle('music:test',(_event,route:Route)=>testRoute(session.fromPartition('lotus-route-test',{cache:false}),route));
  ipcMain.handle('data:get', (): AppData => getData());
  ipcMain.on('data:exit', (event, data: AppData) => {
    try {
      setData(data);
      event.returnValue = true;
    } catch (error) {
      logger.error('STORE', 'Ошибка сохранения при выходе', String(error));
      event.returnValue = false;
    }
  });
  ipcMain.handle('data:set', (_event, data: AppData) => {
    setData(data);
    return true;
  });
  ipcMain.handle('search:query', (_event, query: string, source: SourceFilter) => search(query, source));
  ipcMain.handle('stream:resolve', (_event, track: Track, priority?: 'soundcloud' | 'youtube', quality?: 'low' | 'medium' | 'high',retry?:boolean) => resolveStream(track, priority, quality,retry).then(forPlayer));
  ipcMain.handle('discovery:trends',(_,id)=>trends(id));
  ipcMain.handle('discovery:bio',(_,name)=>bio(name));
  ipcMain.handle('import:link', (event, url: string) => importLink(url, (done, total) => { if (!event.sender.isDestroyed()) event.sender.send('import:progress', {done, total}); }));
  ipcMain.handle('cache:info', () => cacheInfo());
  ipcMain.handle('cache:download', async (_,track: Track) => {
    if (!cachedFile(track.id)) {
      const stream = await resolveStream(track);
      if (!stream.url.startsWith('media://')) await cacheStream(stream.url, track.id);
    }
    return !!cachedFile(track.id);
  });
  ipcMain.handle('cache:cachedIds', (_event, ids: string[]) => (Array.isArray(ids) ? ids.filter((id) => typeof id === 'string' && cachedFile(id) !== null) : []));
  ipcMain.handle('cache:clear', () => {
    clearCache();
    return cacheInfo();
  });
  ipcMain.handle('shell:open', async (_event, url: string) => {
    if (/^https?:\/\//i.test(url)) await shell.openExternal(url);
  });
  ipcMain.handle('window:control', (_event, action: 'minimize' | 'maximize' | 'close') => {
    if (!mainWindow) return;
    if (action === 'minimize') mainWindow.minimize();
    else if (action === 'maximize') {
      if (mainWindow.isMaximized()) mainWindow.unmaximize();
      else mainWindow.maximize();
    } else mainWindow.close();
  });

  ipcMain.handle('similar:artists', async (_event, names: string[]) => (
    Array.isArray(names) ? similarForArtists(names.slice(0, 5)) : { artists: [], tracks: [] }
  ));

  ipcMain.handle('releases:fresh', (_event, artists: string[]) => (
    Array.isArray(artists) ? freshReleases(artists.slice(0, 8)) : []
  ));

  ipcMain.handle('cover:cache', (_event, payload: { url?: string; artist?: string; title?: string }) => cacheCover(payload ?? {}));
  ipcMain.handle('artist:photo', (_event, name: string) => artistPhoto(String(name ?? '')));

  ipcMain.handle('storage:info', () => storageInfo());

  ipcMain.handle('storage:chooseCacheFolder', async () => {
    const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow!, {
      title: 'Папка кэша Lotus',
      properties: ['openDirectory', 'createDirectory'],
      defaultPath: getCacheDir(),
    });
    if (canceled || !filePaths?.[0]) return null;
    const target = path.join(filePaths[0], 'lotuscloud-cache');
    try {
      mkdirSync(target, { recursive: true });
      setCacheDir(target);
      logger.info('APP', `папка кэша изменена: ${target}`);
      return target;
    } catch (error) {
      throw new Error(error instanceof Error ? error.message : String(error));
    }
  });

  ipcMain.handle('app:systemSettings', (_event, settings: { autoStart?: boolean; minimizeToTray?: boolean }) => {
    if (typeof settings?.autoStart === 'boolean') {
      autostart(settings.autoStart);
      logger.info('APP', `автозапуск: ${settings.autoStart ? 'включён' : 'выключен'}`);
    }
    if (typeof settings?.minimizeToTray === 'boolean') {
      minimizeToTray = settings.minimizeToTray;
      logger.info('APP', `сворачивание в трей: ${minimizeToTray ? 'включено' : 'выключено'}`);
    }
    return true;
  });

  ipcMain.handle('log:audioError', (_event, payload: { message?: string; url?: string; code?: number | string }) => {
    logger.error('AUDIO', payload?.message ?? 'ошибка воспроизведения', {
      url: typeof payload?.url === 'string' ? payload.url.slice(0, 200) : undefined,
      code: payload?.code,
    });
  });

  ipcMain.handle('profile:pickAvatar', async (): Promise<string | null> => {
    const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow!, {
      title: 'Выберите изображение',
      properties: ['openFile'],
      filters: [{ name: 'Изображения', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif'] }],
    });
    const file = filePaths?.[0];
    if (canceled || !file) return null;
    if(statSync(file).size>6*1024*1024)throw new Error("Выберите изображение до 6 МБ");
    const buffer = readFileSync(file);
    if (buffer.length > 6 * 1024 * 1024) throw new Error('Файл больше 6 МБ — выберите картинку поменьше');
    const extension = file.split('.').pop()?.toLowerCase() ?? 'png';
    const mime = extension === 'jpg' || extension === 'jpeg' ? 'image/jpeg' : `image/${extension}`;
    logger.info('PROFILE', `изображение загружено из файла: ${file}`);
    return `data:${mime};base64,${buffer.toString('base64')}`;
  });

  ipcMain.handle('profile:pickFont', async (): Promise<string | null> => {
    const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow!, {
      title: 'Выберите шрифт',
      properties: ['openFile'],
      filters: [{ name: 'Шрифты', extensions: ['ttf', 'otf', 'woff', 'woff2'] }],
    });
    const file = filePaths?.[0];
    if (canceled || !file) return null;
    const buffer = readFileSync(file);
    if (buffer.length > 8 * 1024 * 1024) throw new Error('Файл шрифта больше 8 МБ');
    const extension = file.split('.').pop()?.toLowerCase() ?? 'ttf';
    const mime = extension === 'otf' ? 'font/otf' : extension === 'woff' ? 'font/woff' : extension === 'woff2' ? 'font/woff2' : 'font/ttf';
    logger.info('APP', `шрифт загружен из файла: ${file}`);
    return `data:${mime};base64,${buffer.toString('base64')}`;
  });

  ipcMain.handle('lyrics:get', async (_event, track: Track) => findLyrics(track));

  ipcMain.handle('app:openFolder', async (_event, target: 'cache' | 'userData' | 'logs') => {
    const folder = target === 'cache'
      ? getCacheDir()
      : target === 'logs'
        ? path.dirname(logger.file)
        : app.getPath('userData');
    const error = await shell.openPath(folder);
    if (error) logger.warn('APP', `не удалось открыть папку ${folder}: ${error}`);
    else logger.info('APP', `открыта папка: ${folder}`);
  });

  ipcMain.handle('file:save', (_, track: Track) => saveTrack(track,mainWindow!));
  if (linux) {
    ipcMain.handle('local:scan', async (_, mode: 'files'|'folder'|'drop', paths?: string[]) => {
      if (mode === 'drop' && Array.isArray(paths)) return scanLocal(paths);
      const folder = mode === 'folder';
      const result = await dialog.showOpenDialog(mainWindow!, {
        properties: folder ? ['openDirectory'] : ['openFile','multiSelections'],
        filters: folder ? [] : [{name:'Музыка',extensions:localExtensions}],
        defaultPath: app.getPath('music')
      });
      return result.canceled ? [] : scanLocal(result.filePaths);
    });
    ipcMain.handle('local:show', (_, id:string) => {
      const file = localFile(id);
      if (!file || !existsSync(file)) return false;
      shell.showItemInFolder(file);
      return true;
    });
  }
}

/** Определяет MIME по первым байтам файла: media:// должен отдавать корректный audio-тип. */
const formats=new Map<string,string>();
async function sniffMime(file: string): Promise<string> {
  try {
    const fd=await open(file,'r');
    const buffer=Buffer.alloc(16);
    try { await fd.read(buffer,0,16,0); } finally { await fd.close(); }
    if (buffer.subarray(0, 3).toString('latin1') === 'ID3') return 'audio/mpeg';
    if (buffer[0] === 0xff && (buffer[1]! & 0xe0) === 0xe0) return 'audio/mpeg';
    if (buffer.subarray(4, 8).toString('latin1') === 'ftyp') return 'audio/mp4';
    if (buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3) return 'audio/webm';
    if (buffer.subarray(0, 4).toString('latin1') === 'OggS') return 'audio/ogg';
    if (buffer.subarray(0, 4).toString('latin1') === 'fLaC') return 'audio/flac';
    if (buffer.subarray(0, 4).toString('latin1') === 'RIFF') return 'audio/wav';
  } catch {
    /* файл мог удалиться между запросами */
  }
  return 'audio/mpeg';
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    logger.info('APP', `Lotus ${app.getVersion()} запущен`, {
      log: logger.file,
      userData: app.getPath('userData'),
      packaged: app.isPackaged,
    });

    // media:// отдаёт локальный аудиофайл с CORS-заголовками и Range-запросами:
    // без этого Web Audio (нормализация) глушит <audio> как cross-origin ресурс,
    // а без Range ломается перемотка.
    protocol.handle('media', async (request) => {
      const cors: Record<string, string> = {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
        'Access-Control-Allow-Headers': 'Range, Content-Type',
        'Access-Control-Expose-Headers': 'Content-Range, Content-Length, Accept-Ranges',
      };
      if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

      if(new URL(request.url).hostname==='stream')return forwardAudio(request,cors);
      let name = '';
      try {
        name = decodeURIComponent(new URL(request.url).pathname).replace(/^\/+/, '');
      } catch {
        return new Response('Bad request', { status: 400, headers: cors });
      }
      const base = path.basename(name);
      const isAudio = /^[a-f0-9]{40}\.audio$/.test(base);
      const isCover = /^[a-f0-9]{40}\.(?:png|jpg|jpeg|webp|gif)$/.test(base);
      if (!isAudio && !isCover) return new Response('Not found', { status: 404, headers: cors });
      const target = isCover ? path.join(dataDir(), 'covers', base) : localMediaFile(base) ?? path.join(getCacheDir(), base);
      const details=await stat(target).catch(()=>null);
      if (!details?.isFile()) {
        logger.warn('MEDIA', `файл кэша не найден: ${base}`);
        return new Response('Not found', { status: 404, headers: cors });
      }

      const size = details.size;
      const version=JSON.stringify([target,size,details.mtimeMs]);
      let mime=formats.get(version);
      if(!mime){
        mime=isCover ? 'image/' + (base.split('.').pop() === 'jpg' ? 'jpeg' : base.split('.').pop()) :
          /\.aac$/i.test(target) ? 'audio/aac' : await sniffMime(target);
        if(formats.size>=128)formats.delete(formats.keys().next().value!);
        formats.set(version,mime);
      }
      const range = request.headers.get('range');
      if (range) {
        const match = /bytes=(\d*)-(\d*)/.exec(range);
        if(!match||(!match[1]&&!match[2]))return new Response(null,{status:416,headers:cors});
        const start=match[1]?Number(match[1]):Math.max(0,size-Number(match[2]));
        const end=match[1]&&match[2]?Math.min(Number(match[2]),size-1):size-1;
        if (start > end || start >= size) {
          return new Response(null, { status: 416, headers: { ...cors, 'Content-Range': `bytes */${size}` } });
        }
        const stream = request.method==='HEAD'?null:Readable.toWeb(createReadStream(target, { start, end })) as unknown as ReadableStream;
        return new Response(request.method==='HEAD'?null:stream, {
          status: 206,
          headers: {
            ...cors,
            'Content-Type': mime,
            'Content-Length': String(end - start + 1),
            'Content-Range': `bytes ${start}-${end}/${size}`,
            'Accept-Ranges': 'bytes',
          },
        });
      }
      const stream = request.method==='HEAD'?null:Readable.toWeb(createReadStream(target)) as unknown as ReadableStream;
      return new Response(request.method==='HEAD'?null:stream, {
        status: 200,
        headers: { ...cors, 'Content-Type': mime, 'Content-Length': String(size), 'Accept-Ranges': 'bytes' },
      });
    });

    registerIpc();

    // Восстанавливаем системные настройки из сохранённых данных.
    try {
      const saved = getData();
      if (saved?.settings) {
        await connect(session.defaultSession,saved.settings.proxy);
        minimizeToTray = Boolean(saved.settings.minimizeToTray);
        autostart(Boolean(saved.settings.autoStart));
      }
    } catch (error) {
      logger.warn('APP', `не удалось восстановить системные настройки: ${error instanceof Error ? error.message : String(error)}`);
    }

    if (linux) installMpris(() => mainWindow);
    try {
    const icon = await trayIcon();
    tray = new Tray(icon);
    tray.setToolTip('Lotus');
    refreshTrayMenu();
    tray.on('double-click', () => { mainWindow?.show(); mainWindow?.focus(); });

    if (linux) tray.on('click', () => mainWindow?.show());
    } catch (error) { tray = null; logger.warn('APP','Трей недоступен', String(error)); }
    createWindow();

    app.on('activate', () => {
      if (mainWindow && !mainWindow.isVisible()) mainWindow.show();
      else if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('before-quit', () => { quitting = true; });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
