import path from 'node:path';
import { xdg } from './xdg.js';
import { fileURLToPath } from 'node:url';

/** Модуль работает и внутри Electron, и в обычном Node (автотест). */
let electronApp: any = null;
try {
  const imported: any = await import('electron');
  electronApp = imported?.app ?? imported?.default?.app ?? null;
} catch {
  electronApp = null;
}

const compiledDir = path.dirname(fileURLToPath(import.meta.url));

export function projectRoot(): string {
  if (electronApp?.getAppPath) {
    const appPath = electronApp.getAppPath();
    if (appPath && !appPath.endsWith('.asar')) return appPath;
  }
  return path.resolve(compiledDir, '..', '..');
}

export function userDataDir(): string {
  if (electronApp?.getPath) return electronApp.getPath('userData');
  return path.join(projectRoot(), '.userdata');
}

export function resourcesDir(): string {
  if (electronApp?.isPackaged && process.resourcesPath) return process.resourcesPath;
  return projectRoot();
}

export function appPath(): string {
  return electronApp?.getAppPath?.() ?? projectRoot();
}

const linux = process.platform === 'linux' && electronApp?.isReady !== undefined;
export const cacheRoot = () => linux ? xdg('CACHE') : userDataDir();
export const dataDir = () => linux ? xdg('DATA') : userDataDir();
export const stateDir = () => linux ? xdg('STATE') : userDataDir();
