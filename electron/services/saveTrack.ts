import { app, dialog, type BrowserWindow } from 'electron';
import { copyFile, open } from 'node:fs/promises';
import path from 'node:path';
import type { Track } from '../types.js';
import { cacheStream, cachedFile } from './cache.js';
import { localFile } from './local.js';
import { resolveStream } from './searchHub.js';

async function extension(file: string) {
  const fd = await open(file, 'r');
  try {
    const bytes = Buffer.alloc(12);
    await fd.read(bytes, 0, bytes.length, 0);
    if (bytes.toString('latin1', 4, 8) === 'ftyp') return 'm4a';
    if (bytes.readUInt32BE(0) === 0x1a45dfa3) return 'webm';
    if (bytes[0] === 255 && (bytes[1] & 246) === 240) return 'aac';
    switch (bytes.toString('latin1', 0, 4)) {
      case 'OggS': return 'ogg';
      case 'fLaC': return 'flac';
      case 'RIFF': return 'wav';
      default: return 'mp3';
    }
  } finally { await fd.close(); }
}

export async function saveTrack(track: Track, parent: BrowserWindow) {
  const local = localFile(track.id);
  let file = local || cachedFile(track.id);
  if (!file) {
    const stream = await resolveStream(track);
    if (!stream.cached) await cacheStream(stream.url, track.id);
    file = cachedFile(track.id);
  }
  if (!file) throw Error('Не удалось получить аудиофайл');
  const ext = local ? path.extname(local).slice(1) : await extension(file);
  const title = (track.artist + ' - ' + track.title).replace(/[\\/<>:"|?*\x00-\x1f]/g, '_').slice(0, 100);
  const filename = title + '.' + ext;
  const { canceled, filePath } = await dialog.showSaveDialog(parent, {
    title: 'Скачать трек',
    defaultPath: process.platform === 'linux' ? path.join(app.getPath('music'), filename) : filename,
    filters: [{ name: 'Audio', extensions: [ext] }],
  });
  if (canceled || !filePath) return { saved: false };
  if (file !== filePath) await copyFile(file, filePath);
  return { saved: true, path: filePath };
}
