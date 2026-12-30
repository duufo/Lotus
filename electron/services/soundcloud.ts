import { musicFetch as fetch } from './network.js';
import type { Track } from '../types.js';
import { logger } from './logger.js';
import { clampNumber, fetchJson, fetchText, placeholderCover, safeMessage, trackId, USER_AGENT } from './utils.js';

const TAG = 'SOUNDCLOUD';
const CLIENT_ID_TTL = 3600_000;

export interface ResolvedStream {
  /** progressive — обычный файл по прямой ссылке; hls — m3u8-плейлист, который нужно склеить. */
  kind: 'progressive' | 'hls';
  url: string;
  mime: string;
}

let clientIdCache = { value: '', expires: 0 };

function extractClientIdCandidates(html: string): string[] {
  const found = new Set<string>();
  const patterns = [
    /clientId["']?\s*[:=]\s*["']?([a-zA-Z0-9]{32})/g,
    /client_id["']?\s*[:=]\s*["']?([a-zA-Z0-9]{32})/g,
    /\b([a-zA-Z0-9]{32})\b/g,
  ];
  for (const pattern of patterns) {
    for (const match of html.matchAll(pattern)) {
      if (match[1]) found.add(match[1]);
    }
  }
  return [...found];
}

async function validateClientId(id: string): Promise<boolean> {
  try {
    const response = await fetch(
      `https://api-v2.soundcloud.com/search/tracks?q=test&client_id=${encodeURIComponent(id)}&limit=1`,
      { headers: { 'user-agent': USER_AGENT }, signal: AbortSignal.timeout(8000) },
    );
    return response.ok;
  } catch {
    return false;
  }
}

/**
 * Публичный client_id SoundCloud. Основной источник — мобильная страница m.soundcloud.com
 * (доступна там, где soundcloud.com блокируется). Каждый кандидат проверяется запросом к API.
 */
export async function getClientId(): Promise<string> {
  if (clientIdCache.value && clientIdCache.expires > Date.now()) return clientIdCache.value;

  const configured = process.env.SOUNDCLOUD_CLIENT_ID || process.env.SOUNDCLOUD_API_KEY;
  if (configured) {
    clientIdCache = { value: configured, expires: Date.now() + CLIENT_ID_TTL };
    logger.info(TAG, 'client_id взят из переменной окружения');
    return configured;
  }

  for (const page of ['https://m.soundcloud.com/', 'https://soundcloud.com/']) {
    let html = '';
    try {
      html = await fetchText(page, 15000);
    } catch (error) {
      logger.warn(TAG, `не удалось загрузить ${page}: ${safeMessage(error)}`);
      continue;
    }
    const candidates = extractClientIdCandidates(html);
    logger.debug(TAG, `кандидатов client_id со страницы ${page}: ${candidates.length}`);
    for (const candidate of candidates) {
      if (await validateClientId(candidate)) {
        clientIdCache = { value: candidate, expires: Date.now() + CLIENT_ID_TTL };
        logger.info(TAG, `рабочий client_id получен со страницы ${page}`);
        return candidate;
      }
    }
    logger.warn(TAG, `ни один client_id со страницы ${page} не прошёл проверку API`);
  }

  throw new Error('SoundCloud не отдал публичный client_id (сайт недоступен в этой сети)');
}

function artwork(url: unknown, title: string): string {
  if (typeof url === 'string' && url.length > 0) return url.replace('-large.', '-t500x500.');
  return placeholderCover(title, '#4A3BC5', '#151529');
}

export function mapTrack(item: any): Track {
  return {
    id: trackId('sc', String(item.id)), plays:Number(item.playback_count)||0,
    title: String(item.title ?? 'Без названия'),
    artist: String(item.user?.username ?? item.publisher_metadata?.artist ?? 'Неизвестный артист'),
    artwork: artwork(item.artwork_url ?? item.user?.avatar_url, String(item.title ?? '')),
    duration: Math.max(1, Math.round(clampNumber(item.duration, 0) / 1000)),
    album: item.publisher_metadata?.album_title, genre: item.genre,
    source: 'soundcloud',
    sourceUrl: typeof item.permalink_url === 'string' ? item.permalink_url : undefined,
    addedAt: Date.now(),
  };
}

export async function search(query: string): Promise<Track[]> {
  const clientId = await getClientId();
  const url = `https://api-v2.soundcloud.com/search/tracks?q=${encodeURIComponent(query)}&client_id=${encodeURIComponent(clientId)}&limit=24&offset=0`;
  logger.info(TAG, `поиск: "${query}"`);
  const json = await fetchJson<any>(url, 20000);
  const collection = Array.isArray(json?.collection) ? json.collection : [];
  const playable = collection.filter((item: any) => item && item.id && item.title && item.streamable !== false);
  logger.info(TAG, `сырой ответ: ${collection.length} треков, играбельных ${playable.length}`, playable.slice(0, 3).map((item: any) => item.permalink_url));
  return playable.map(mapTrack);
}

/** Разрешает трек в реальный аудиопоток: сначала progressive, затем HLS (mp3, потом mp4). */
export async function resolve(id: string): Promise<ResolvedStream> {
  const clientId = await getClientId();
  logger.info(TAG, `резолв трека ${id}`);
  const details = await fetchJson<any>(
    `https://api-v2.soundcloud.com/tracks/${encodeURIComponent(id)}?client_id=${encodeURIComponent(clientId)}`,
    20000,
  );
  const transcodings: any[] = Array.isArray(details?.media?.transcodings) ? details.media.transcodings : [];
  logger.debug(TAG, `transcodings: ${transcodings.length}`, transcodings.map((item) => `${item?.format?.protocol}/${item?.format?.mime_type}`));

  const rank = (item: any): number => {
    const protocol = item?.format?.protocol;
    const mime = String(item?.format?.mime_type ?? '');
    if (protocol === 'progressive' && /mpeg|mp3/.test(mime)) return 0;
    if (protocol === 'progressive') return 1;
    if (protocol === 'hls' && /mp4|mp3/.test(mime)) return 2;
    if (protocol === 'hls') return 3;
    return 4;
  };
  const ordered = transcodings.filter((item) => item?.url).sort((a, b) => rank(a) - rank(b));

  for (const transcoding of ordered) {
    try {
      const endpoint = new URL(transcoding.url);
      if (endpoint.protocol !== 'https:' || endpoint.hostname !== 'api-v2.soundcloud.com') continue;
      endpoint.searchParams.set('client_id',clientId);
      if(details.track_authorization)endpoint.searchParams.set('track_authorization',details.track_authorization);
      const media = await fetchJson<any>(endpoint.href, 10000);
      if (typeof media?.url === 'string' && media.url.startsWith('http')) {
        const kind = transcoding.format?.protocol === 'hls' ? 'hls' : 'progressive';
        logger.info(TAG, `поток найден: ${kind} (${transcoding.format?.mime_type})`);
        return { kind, url: media.url, mime: String(transcoding.format?.mime_type ?? (kind === 'hls' ? 'audio/mpegurl' : 'audio/mpeg')) };
      }
    } catch (error) {
      logger.warn(TAG, `transcoding ${transcoding.format?.protocol} не отдал ссылку: ${safeMessage(error)}`);
    }
  }

  // Резервный путь: endpoint /stream, который редиректит на CDN.
  const streamResponse = await fetch(
    `https://api-v2.soundcloud.com/tracks/${encodeURIComponent(id)}/stream?client_id=${encodeURIComponent(clientId)}`,
    { headers: { 'user-agent': USER_AGENT }, redirect: 'follow', signal: AbortSignal.timeout(20000) },
  );
  const contentType = streamResponse.headers.get('content-type') ?? '';
  if (streamResponse.ok && streamResponse.url.startsWith('http')) {
    const kind = /mpegurl/.test(contentType) || streamResponse.url.includes('.m3u8') ? 'hls' : 'progressive';
    logger.info(TAG, `поток через /stream: ${kind} (${contentType || 'без content-type'})`);
    return { kind, url: streamResponse.url, mime: contentType || 'audio/mpeg' };
  }
  throw new Error('SoundCloud не вернул аудиопоток для этого трека');
}

function normalize(value: string): string {
  return value.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

/** Выбирает из выдачи трек, наиболее похожий на запрос «Артист - Название». */
export async function resolveByQuery(query: string): Promise<ResolvedStream> {
  const results = await search(query);
  if (!results.length) throw new Error(`SoundCloud: ничего не найдено по запросу «${query}»`);

  const needle = normalize(query);
  const tokens = needle.split(' ').filter((token) => token.length > 1);
  const scored = results.map((track) => {
    const hay = normalize(`${track.artist} ${track.title}`);
    let score = 0;
    for (const token of tokens) if (hay.includes(token)) score += 2;
    if (hay.includes(needle)) score += 6;
    if (track.duration > 60) score += 1;
    return { track, score };
  }).sort((a, b) => b.score - a.score);

  const best = scored[0]!;
  logger.info(TAG, `лучшее совпадение: ${best.track.artist} — ${best.track.title} (score ${best.score})`);
  const id = best.track.id.split(':').slice(1).join(':');
  try {
    return await resolve(id);
  } catch (error) {
    throw new Error(`SoundCloud: ${safeMessage(error)}`);
  }
}

export function extractId(url: string): { id: string; isPlaylist: boolean } | null {
  try {
    const parsed = new URL(url);
    if (!/(^|\.)soundcloud\.com$/i.test(parsed.hostname)) return null;
    const parts = parsed.pathname.split('/').filter(Boolean);
    if (parts.length >= 2) {
      const kind = parts[parts.length - 2];
      if (kind === 'sets') return { id: parts[parts.length - 1]!, isPlaylist: true };
    }
    return { id: parsed.pathname, isPlaylist: false };
  } catch {
    return null;
  }
}

export async function resolveUrl(url: string): Promise<any> {
  const clientId = await getClientId();
  return fetchJson<any>(
    `https://api-v2.soundcloud.com/resolve?url=${encodeURIComponent(url)}&client_id=${encodeURIComponent(clientId)}`,
    20000,
  );
}

/** Импорт SoundCloud: трек по ссылке или плейлист через публичный API. */
export async function importLink(url: string): Promise<{ name: string; tracks: Track[] }> {
  const parsed = extractId(url);
  if (!parsed) throw new Error('Это не публичная ссылка SoundCloud');
  const clientId = await getClientId();
  logger.info(TAG, `импорт ссылки: ${url}`);

  if (!parsed.isPlaylist) {
    const item = await resolveUrl(url);
    if (!item?.id) throw new Error('Трек SoundCloud не найден или недоступен');
    logger.info(TAG, `импортирован трек: ${item.title}`);
    return { name: String(item.title), tracks: [mapTrack(item)] };
  }

  const set = await resolveUrl(url);
  if (!set?.id) throw new Error('Плейлист SoundCloud не найден или недоступен');

  const collected: any[] = Array.isArray(set.tracks) ? [...set.tracks] : [];
  let next: string | undefined = set.next_href;
  while (next && collected.length < 500) {
    const page = await fetchJson<any>(
      next.includes('client_id=') ? next : `${next}&client_id=${encodeURIComponent(clientId)}`,
      20000,
    );
    const items = Array.isArray(page?.collection) ? page.collection : [];
    collected.push(...items);
    next = page?.next_href;
  }

  const tracks = collected.filter((item: any) => item?.id && item.streamable !== false).map(mapTrack);
  logger.info(TAG, `импортирован плейлист «${set.title}»: ${tracks.length} треков`);
  return { name: String(set.title ?? 'Импортированный плейлист'), tracks };
}
