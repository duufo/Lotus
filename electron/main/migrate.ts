import { app } from 'electron';
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { xdg } from '../services/xdg.js';

/**
 * После ребрендинга userData называется иначе. Копируем старую базу VibeCloud в новую папку,
 * если в новой ещё нет файла данных.
 * Важно: модуль импортируется ПЕРВЫМ в main/index.ts, до создания electron-store.
 */
function migrateLegacyUserData(): void {
  try {
    // app.getPath('userData') на раннем этапе может быть закэширован как «Electron»,
    // поэтому целевую папку считаем явно: appData + имя приложения из package.json.
    const appData = app.getPath('appData');
    const current = profile;
    const legacy = path.join(appData, 'vibecloud');
    if (path.resolve(current) === path.resolve(legacy)) return;

    const legacyData = path.join(legacy, 'vibecloud-data.json');
    const currentData = path.join(current, 'vibecloud-data.json');
    if (!existsSync(legacyData)) return;

    // Существующий файл может содержать профиль в старом формате.
    if (existsSync(currentData)) return;

    mkdirSync(current, { recursive: true });
    copyFileSync(legacyData, currentData);
    console.info('APP', 'данные перенесены из старой папки VibeCloud', { from: legacy, to: current });
  } catch (error) {
    console.warn('APP', `не удалось перенести старые данные: ${error instanceof Error ? error.message : String(error)}`);
  }
}

// Keep the existing desktop profile across the display-name change.
const profile = process.platform === 'linux' ? xdg('CONFIG') : path.join(app.getPath('appData'),'lotuscloud');
mkdirSync(profile,{recursive:true, mode:0o700});
app.setPath('userData',profile);
if (process.platform === 'linux') {
  for (const kind of ['DATA','STATE','CACHE'] as const) mkdirSync(xdg(kind), { recursive:true, mode:0o700 });
  app.commandLine.appendSwitch('disk-cache-dir', path.join(xdg('CACHE'), 'chromium'));
}
migrateLegacyUserData();
