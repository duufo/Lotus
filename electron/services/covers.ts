import { musicFetch as fetch } from './network.js';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { dataDir } from './paths.js';
import { logger } from './logger.js';
import { fetchJson, USER_AGENT } from './utils.js';

const TAG = 'COVERS';
const EXTENSIONS = ['jpg', 'png', 'webp', 'gif'];

function coversDir(): string {
  const folder = path.join(dataDir(), 'covers');
  mkdirSync(folder, { recursive: true });
  return folder;
}

function keyHash(key: string): string {
  return createHash('sha1').update(key).digest('hex');
}

function existing(key: string): string | null {
  const hash = keyHash(key);
  for (const extension of EXTENSIONS) {
    const file = path.join(coversDir(), `${hash}.${extension}`);
    if (existsSync(file)) return `media://local/covers/${hash}.${extension}`;
  }
  return null;
}

async function download(url: string, key: string): Promise<string | null> {
  const cached = existing(key);
  if (cached) return cached;
  try {
    const response = await fetch(url, {
      headers: { 'user-agent': USER_AGENT, accept: 'image/*,*/*' },
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) return null;
    const type = response.headers.get('content-type') ?? '';
    if (type && !/^image\//i.test(type)) return null;
    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.length < 256 || buffer.length > 8 * 1024 * 1024) return null;
    const extension = /png/i.test(type) ? 'png' : /webp/i.test(type) ? 'webp' : /gif/i.test(type) ? 'gif' : 'jpg';
    const file = `${keyHash(key)}.${extension}`;
    writeFileSync(path.join(coversDir(), file), buffer);
    return `media://local/covers/${file}`;
  } catch (error) {
    logger.debug(TAG, `не удалось скачать обложку: ${error instanceof Error ? error.message : String(error)}`);
    return null;
  }
}

/**
 * Надёжная обложка: сначала пробуем исходный URL, затем умный фолбэк-поиск
 * по «Артист - Трек» через iTunes и Deezer. Всё скачанное кэшируется локально
 * в userData/covers и отдается через media:// (с CORS для canvas).
 */
export async function cacheCover(payload: { url?: string; artist?: string; title?: string }): Promise<string | null> {
  const url = typeof payload?.url === 'string' ? payload.url.trim() : '';
  if (url) {
    if (url.startsWith('media://') || url.startsWith('data:')) return url;
    const cached = await download(url, `url:${url}`);
    if (cached) return cached;
  }

  const artist = String(payload?.artist ?? '').trim();
  const title = String(payload?.title ?? '').trim();
  if (!artist) return null;
  const term = [artist, title].filter(Boolean).join(' ');
  const key = `lookup:${artist.toLowerCase()}|${title.toLowerCase()}`;
  const cached = existing(key);
  if (cached) return cached;

  try {
    const itunes = await fetchJson<{ results?: Array<{ artworkUrl100?: string }> }>(
      `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=song&limit=5`,
      15000,
    );
    const artwork = itunes.results?.find((item) => item.artworkUrl100)?.artworkUrl100;
    if (artwork) {
      const result = await download(artwork.replace(/100x100bb/, '400x400bb'), key);
      if (result) return result;
    }
  } catch { /* iTunes может быть недоступен */ }

  try {
    const deezer = await fetchJson<{ data?: Array<{ album?: { cover_medium?: string; cover_big?: string } }> }>(
      `https://api.deezer.com/search?q=${encodeURIComponent(term)}&limit=3`,
      15000,
    );
    const cover = deezer.data?.find((item) => item.album?.cover_big || item.album?.cover_medium)?.album;
    if (cover?.cover_big || cover?.cover_medium) {
      return download(cover.cover_big ?? cover.cover_medium!, key);
    }
  } catch { /* Deezer может быть недоступен */ }

  return null;
}

/* ---------- Аватарки исполнителей (Deezer Artist Search) ---------- */

interface ArtistCacheShape { [name: string]: string }

let artistCache: ArtistCacheShape | null = null;

function artistCacheFile(): string {
  return path.join(dataDir(), 'artist-avatars.json');
}

function loadArtistCache(): ArtistCacheShape {
  if (artistCache) return artistCache;
  try {
    artistCache = JSON.parse(readFileSync(artistCacheFile(), 'utf8')) as ArtistCacheShape;
  } catch {
    artistCache = {};
  }
  return artistCache;
}

function saveArtistCache(): void {
  try {
    writeFileSync(artistCacheFile(), JSON.stringify(artistCache ?? {}));
  } catch { /* кэш не критичен */ }
}

/** Фото артиста из Deezer (picture_medium), кэш по имени. */
export async function artistPhoto(name: string): Promise<string> {
  const clean = String(name ?? '').trim();
  if (!clean) return '';
  const cache = loadArtistCache();
  const key = clean.toLowerCase();
  if (key in cache) return cache[key]!;
  let photo = '';
  try {
    const json = await fetchJson<{ data?: Array<{ name?: string; picture_medium?: string; picture_big?: string }> }>(
      `https://api.deezer.com/search/artist?q=${encodeURIComponent(clean)}&limit=3`,
      12000,
    );
    const best = json.data?.find((item) => item.picture_medium || item.picture_big);
    photo = best?.picture_medium ?? best?.picture_big ?? '';
  } catch { /* без сети остаётся фолбэк-инициал */ }
  cache[key] = photo;
  saveArtistCache();
  return photo;
}
