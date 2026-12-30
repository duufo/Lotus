import { app, screen, type BrowserWindow } from 'electron';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { xdg } from '../services/xdg.js';

export const linux = process.platform === 'linux';
if (linux) {
  app.setDesktopName('com.lotuscloud.desktop.desktop');
  app.commandLine.appendSwitch('class', 'com.lotuscloud.desktop');
  app.commandLine.appendSwitch('disable-features', 'HardwareMediaKeyHandling,MediaSessionService');
  if (!app.commandLine.hasSwitch('ozone-platform'))
    app.commandLine.appendSwitch('ozone-platform', process.env.WAYLAND_DISPLAY ? 'wayland' : 'x11');
}

export function autostart(enabled: boolean) {
  if (!linux) return app.setLoginItemSettings({ openAtLogin: enabled });
  if (!app.isPackaged) return;
  const dir = path.join(path.dirname(xdg('CONFIG')), 'autostart');
  const file = path.join(dir,'lotuscloud.desktop');
  if (!enabled) return rmSync(file,{force:true});
  const exe = process.env.APPIMAGE || process.execPath;
  if (/[\r\n]/.test(exe)) throw Error('Недопустимое имя файла');
  const command = process.env.FLATPAK_ID ? 'flatpak run com.lotuscloud.desktop' :
    '"' + exe.replace(/["$\\`]/g, '\\$&').replaceAll('\\','\\\\').replaceAll('%','%%') + '"';
  mkdirSync(dir,{recursive:true, mode:0o700});
  writeFileSync(file, ['[Desktop Entry]', 'Type=Application','Name=Lotus',
    'Icon=com.lotuscloud.desktop','Exec='+command,'Terminal=false',''].join('\n'),{mode:0o600});
}

const stateFile = () => path.join(xdg('STATE'),'window.json');
export function windowSize() {
  if (!linux) return {width:1440,height:900,minWidth:1040,minHeight:680};
  const {width,height} = screen.getPrimaryDisplay().workAreaSize;
  let size = {width:1440,height:900};
  try {
    const saved = JSON.parse(readFileSync(stateFile(),'utf8'));
    if (Number.isInteger(saved.width) && Number.isInteger(saved.height)) size = saved;
  } catch { /* first launch */ }
  return {width:Math.min(width,Math.max(size.width,960)),height:Math.min(height,Math.max(size.height,600)),
    minWidth:Math.min(width,960),minHeight:Math.min(height,600)};
}

export function saveSize(win:BrowserWindow) {
  if (!linux) return;
  try { writeFileSync(stateFile(),JSON.stringify(win.getNormalBounds()),{mode:0o600}); }
  catch (error) { console.warn(error); }
}
