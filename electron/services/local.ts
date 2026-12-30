import { readFileSync, realpathSync, statSync } from 'node:fs';
import { mkdir, readdir, realpath, rename, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Track } from '../types.js';
import { dataDir } from './paths.js';
import { hash } from './utils.js';
import { logger } from './logger.js';

export const localExtensions = ['mp3', 'flac', 'wav', 'ogg', 'opus', 'aac', 'm4a'];
const supported = (file: string) => localExtensions.includes(path.extname(file).slice(1).toLowerCase());

// Keep paths out of renderer data. Only files registered during import are served.
const files = new Map<string,string>();
const indexFile = () => path.join(dataDir(), 'local-files.json');
let loaded = false;
function loadIndex() {
  if (loaded) return;
  loaded = true;
  try {
    const saved = JSON.parse(readFileSync(indexFile(), 'utf8'));
    for (const file of saved) {
      if (typeof file === 'string' && path.isAbsolute(file) && supported(file)) files.set(hash(file), file);
    }
  } catch (error: any) {
    if (error.code !== 'ENOENT') logger.warn('LOCAL', 'Не удалось прочитать список файлов');
  }
}

export function localFile(id: string) {
  if (!/^local:[a-f0-9]{40}$/.test(id)) return;
  loadIndex();
  const file = files.get(id.slice(6));
  try {
    if (file && realpathSync(file) === file && statSync(file).isFile()) return file;
  } catch { /* Removable drive or deleted file. */ }
}

export function localMediaFile(base: string) {
  return localFile('local:' + base.replace(/\.audio$/, ''));
}

let saving = Promise.resolve();
async function saveIndex() {
  const target = indexFile();
  await mkdir(dataDir(), { recursive:true, mode:0o700 });
  await writeFile(target + '.tmp', JSON.stringify([...files.values()]), { mode:0o600 });
  await rename(target + '.tmp', target);
}

export async function scanLocal(paths: string[]): Promise<Track[]> {
  const { parseFile } = await import('music-metadata');
  loadIndex();
  const seen = new Set<string>();
  const tracks: Track[] = [];
  const pending = paths.filter(file => typeof file === 'string' && path.isAbsolute(file));
  while (pending.length) {
    const entry = pending.pop()!;
    try {
      const file = await realpath(entry);
      if (seen.has(file)) continue;
      seen.add(file);
      const info = await stat(file);
      if (info.isDirectory()) {
        for (const child of await readdir(file)) pending.push(path.join(file, child));
        continue;
      }
      if (!info.isFile() || !supported(file)) continue;
      const { common, format } = await parseFile(file, { duration: true });
      const key = hash(file);
      let artwork = '';
      const image = common.picture?.find(p => /^image\/(jpeg|png|webp|gif)$/.test(p.format) && p.data.length <= 8 * 1024 * 1024);
      if (image) {
        const name = hash(file + ':' + info.mtimeMs) + '.' + image.format.slice(6);
        const dir = path.join(dataDir(), 'covers');
        await mkdir(dir, { recursive:true, mode:0o700 });
        await writeFile(path.join(dir, name), image.data);
        artwork = 'media://local/covers/' + name;
      }
      files.set(key, file);
      tracks.push({
        id: 'local:' + key, source:'local', title: common.title || path.parse(file).name,
        artist: common.artist || common.albumartist || 'Неизвестный исполнитель',
        album: common.album, genre: common.genre?.[0], artwork,
        duration: Math.round(format.duration || 0), addedAt: Date.now(),
      });
    } catch (error) {
      logger.warn('LOCAL', 'Файл пропущен', String(error));
    }
  }
  if (!tracks.length) throw Error('Нет доступных аудиофайлов. Поддерживаются MP3, FLAC, WAV, OGG, OPUS, AAC и M4A.');
  saving = saving.catch(() => {}).then(saveIndex);
  await saving;
  return tracks;
}
