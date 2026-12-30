import { musicFetch as fetch } from './network.js';
import {
  appendFileSync,
  createWriteStream,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
  accessSync,
  constants,
  renameSync,
  statSync,
  unlinkSync,
} from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { CacheInfo } from '../types.js';
import { logger } from './logger.js';
import { localFile } from './local.js';
import { cacheRoot, userDataDir } from './paths.js';
import { fetchText, hash, USER_AGENT } from './utils.js';

let cacheDir = '';

export function getCacheDir(): string {
  if (!cacheDir) {
    cacheDir = path.join(cacheRoot(), 'audio-cache');
    if (process.platform === 'linux' && process.versions.electron) {
      try {
        const saved = readFileSync(path.join(userDataDir(), 'cache-path'), 'utf8');
        if (path.isAbsolute(saved) && path.basename(saved) === 'lotuscloud-cache') {
          accessSync(saved, constants.W_OK | constants.X_OK);
          if (statSync(saved).isDirectory()) cacheDir = saved;
        }
      } catch { /* Missing or unmounted external folder. */ }
    }
    mkdirSync(cacheDir, { recursive: true });
  }
  return cacheDir;
}

/** Меняет папку кэша (выбирается пользователем через системное окно). */
export function setCacheDir(folder: string): void {
  const target = path.resolve(folder);
  mkdirSync(target, { recursive: true });
  if (process.platform === 'linux' && process.versions.electron) {
    accessSync(target, constants.W_OK | constants.X_OK);
    writeFileSync(path.join(userDataDir(), 'cache-path'), target, { mode: 0o600 });
  }
  cacheDir = target;
  logger.info('CACHE', `папка кэша: ${target}`);
}

function fileName(key: string): string {
  return `${hash(key)}.audio`;
}

export function cachedFile(key: string): string | null {
  if (key.startsWith('local:')) return localFile(key) ?? null;
  const target = path.join(getCacheDir(), fileName(key));
  return existsSync(target) && statSync(target).size > 1024 ? target : null;
}

export function mediaUrl(key: string): string {
  // Явный хост нужен, иначе браузер нормализует media:///file → media://file/ и имя файла становится хостом.
  return `media://local/${fileName(key)}`;
}

/** Скачивает поток в кэш. Ошибка не прерывает воспроизведение — кэш используется при следующем запуске. */
const pending = new Map<string,Promise<void>>();
export function cacheStream(url:string,key:string) {
  const active = pending.get(key);
  if (active) return active;
  const task = downloadStream(url,key).finally(()=>pending.delete(key));
  pending.set(key,task);
  return task;
}

async function downloadStream(url: string, key: string): Promise<void> {
  const dir = getCacheDir();
  const finalPath = path.join(dir, fileName(key));
  if (cachedFile(key)) return;
  const tempPath = `${finalPath}.part`;

  try {
    const response = await fetch(url, {
      headers: { 'user-agent': USER_AGENT, accept: '*/*' },
      signal: AbortSignal.timeout(120000),
    });
    if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);
    await pipeline(Readable.fromWeb(response.body as any), createWriteStream(tempPath));
    const type=response.headers.get('content-type')||'';
    const length=Number(response.headers.get('content-length'));
    const bytes=statSync(tempPath).size;
    if(/html|json|mpegurl/i.test(type)||bytes<=1024||(length&&!response.headers.has('content-encoding')&&bytes!==length))throw Error('Неполный аудиофайл');
    renameSync(tempPath, finalPath);
  } catch (error) {
    try {
      if (existsSync(tempPath)) unlinkSync(tempPath);
    } catch {
      /* ignore */
    }
    throw error;
  }
}

/**
 * Склеивает HLS-плейлист (MP3-сегменты или fMP4 init + m4s) в один локальный файл.
 * Возвращает путь к готовому файлу в кэше.
 */
const assembling=new Map<string,Promise<string>>();
export function materializeHls(playlistUrl:string,key:string){
 const running=assembling.get(key);
 if(running)return running;
 const task=assembleHls(playlistUrl,key).finally(()=>assembling.delete(key));
 assembling.set(key,task);
 return task;
}
async function assembleHls(playlistUrl: string, key: string): Promise<string> {
  const finalPath = path.join(getCacheDir(), fileName(key));
  if (existsSync(finalPath) && statSync(finalPath).size > 1024) return finalPath;
  const tempPath = `${finalPath}.hls.part`;

  try {
    let playlist = await fetchText(playlistUrl, 30000, { accept: '*/*' });
    const variant = playlist
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => line && !line.startsWith('#'));
    if (/#EXT-X-STREAM-INF/i.test(playlist) && variant) {
      playlistUrl=new URL(variant,playlistUrl).href;
      playlist = await fetchText(playlistUrl, 30000, { accept: '*/*' });
    }
    if (/#EXT-X-KEY:.*METHOD=(?!NONE)/i.test(playlist)) throw new Error('HLS-поток зашифрован и не поддерживается');

    const lines = playlist.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    const initUri = lines.find((line) => line.startsWith('#EXT-X-MAP:'))?.match(/URI="([^"]+)"/)?.[1];
    const segments = lines.filter((line) => line && !line.startsWith('#')).map((line) => new URL(line, playlistUrl).toString());
    if (!segments.length) throw new Error('HLS-плейлист не содержит сегментов');

    if (existsSync(tempPath)) unlinkSync(tempPath);
    const urls = [...(initUri ? [new URL(initUri, playlistUrl).toString()] : []), ...segments];
    logger.info('HLS', `склейка ${urls.length} частей в кэш`, { key });

    for (let index = 0; index < urls.length; index += 1) {
      const response = await fetch(urls[index]!, {
        headers: { 'user-agent': USER_AGENT, accept: '*/*' },
        signal: AbortSignal.timeout(60000),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status} на сегменте ${index + 1}/${urls.length}`);
      const buffer = Buffer.from(await response.arrayBuffer());
      if(!buffer.length||/html|json/i.test(response.headers.get('content-type')||''))throw Error('Неверный сегмент HLS');
      appendFileSync(tempPath, buffer);
      if (index === 0 || (index + 1) % 10 === 0 || index + 1 === urls.length) {
        logger.debug('HLS', `скачано ${index + 1}/${urls.length} частей`);
      }
    }

    const size = statSync(tempPath).size;
    if (size < 1024) throw new Error('HLS-поток пустой');
    renameSync(tempPath, finalPath);
    logger.info('HLS', `готово: ${Math.round(size / 1024)} КБ`);
    return finalPath;
  } catch (error) {
    try {
      if (existsSync(tempPath)) unlinkSync(tempPath);
    } catch {
      /* ignore */
    }
    throw error;
  }
}

export function clearCache(): void {
  const dir = getCacheDir();
  for (const name of readdirSync(dir)) {
    if(!/^[a-f0-9]{40}\.audio$/.test(name))continue;
    try {
      unlinkSync(path.join(dir, name));
    } catch {
      /* ignore */
    }
  }
}

export function cacheInfo(): CacheInfo {
  const dir = getCacheDir();
  let bytes = 0;
  let files = 0;
  for (const name of readdirSync(dir)) {
    if(!/^[a-f0-9]{40}\.audio$/.test(name))continue;
    try {
      bytes += statSync(path.join(dir, name)).size;
      files += 1;
    } catch {
      /* ignore */
    }
  }
  return { files, bytes };
}
