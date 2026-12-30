import { copyFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';

const root = process.cwd();
mkdirSync(path.join(root, 'dist-electron'), { recursive: true });
copyFileSync(
  path.join(root, 'electron', 'preload.cjs'),
  path.join(root, 'dist-electron', 'preload.cjs'),
);
console.log('preload.cjs → dist-electron/preload.cjs');
