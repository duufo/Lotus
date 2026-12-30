import {searchItunes} from './releases.js';
import { musicFetch as fetch } from './network.js';
import type { AudioQuality, ImportResponse, SearchResponse, SourceFilter, StreamResponse, Track } from '../types.js';
import { cacheStream, cachedFile, materializeHls, mediaUrl } from './cache.js';
import { logger } from './logger.js';
import * as spotify from './spotify.js';
import * as soundcloud from './soundcloud.js';
import { fetchJson, safeMessage, USER_AGENT } from './utils.js';
import * as yandex from './yandex.js';
import * as yt from './yt.js';
import { localFile } from './local.js';

const TAG = 'SEARCH';

interface Candidate {
  kind: 'progressive' | 'hls';
  url: string;
  via: string;
}

const memory = new Map<string, Candidate[]>();

function dedupe(tracks: Track[]): Track[] {
  const seen = new Set<string>();
  return tracks.filter((track) => {
    const key = `${track.title.trim().toLowerCase()}|${track.artist.trim().toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export async function search(query: string, source: SourceFilter): Promise<SearchResponse> {
  const clean = query.trim();
  logger.info(TAG, `запрос: "${clean}", источник: ${source.toUpperCase()}`);
  if (!clean) return { results: [], errors: {} };

  const sources: Exclude<SourceFilter, 'all'>[] = source === 'all'
    ? ['soundcloud', 'spotify', 'yandex']
    : [source];

  const responses = await Promise.allSettled(
    sources.map(async (name) => {
      switch (name) {
        case 'soundcloud': return dedupe(await soundcloud.search(clean));
        case 'itunes': return dedupe(await searchItunes(clean));
        case 'spotify': return dedupe(await spotify.search(clean));
        case 'yandex': return dedupe(await yandex.search(clean));
      }
    }),
  );

  const results: Track[] = [];
  const errors: Partial<Record<SourceFilter, string>> = {};
  responses.forEach((response, index) => {
    const name = sources[index]!;
    if (response.status === 'fulfilled') {
      logger.info(TAG, `${name}: ${response.value.length} реальных треков`);
      results.push(...response.value);
    } else {
      errors[name] = safeMessage(response.reason);
      logger.error(TAG, `${name}: ${safeMessage(response.reason)}`);
    }
  });

  if(!results.length&&errors.spotify){
    try{
      results.push(...await searchItunes(clean));
      if(results.length)errors.spotify='Временно недоступен. Показаны совпадения из iTunes.';
    }catch{ /* Keep the original error when both providers are offline. */ }
  }
  logger.info(TAG, `итого: ${results.length} треков, ошибок: ${Object.keys(errors).length}`);
  return { results:dedupe(results), errors };
}

async function probeStream(url: string): Promise<{ ok: boolean; status: number; contentType: string; cors?: boolean }> {
  try {
    const response = await fetch(url, {
      headers: { 'user-agent': USER_AGENT, range: 'bytes=0-2047' },
      signal: AbortSignal.timeout(15000),
    });
    const contentType = response.headers.get('content-type') ?? '';
    try { await response.body?.cancel(); } catch { /* ignore */ }
    const ok = (response.status === 200 || response.status === 206)
      && (/^audio\//i.test(contentType) || /octet-stream/i.test(contentType) || contentType === '');
    logger.info(TAG, `проверка потока: HTTP ${response.status}, ${contentType || 'без content-type'} → ${ok ? 'OK' : 'не аудио'}`);
    return { ok, status: response.status, contentType, cors: response.headers.get('access-control-allow-origin') === '*' };
  } catch (error) {
    logger.warn(TAG, `проверка потока не удалась: ${safeMessage(error)}`);
    return { ok: false, status: 0, contentType: '' };
  }
}

/** Гибридный резолв: метаданные из исходного сервиса, аудио — из SoundCloud или YouTube. */
const resolving=new Map<string,Promise<StreamResponse>>();
export function resolveStream(track:Track,priority:'soundcloud'|'youtube'='soundcloud',quality:AudioQuality='high',retry=false){
 const key=[track.id,priority,quality,retry].join('|');
 const pending=resolving.get(key);
 if(pending)return pending;
 const task=resolveOnce(track,priority,quality,retry).finally(()=>resolving.delete(key));
 resolving.set(key,task);
 return task;
}
async function resolveOnce(track: Track, priority: 'soundcloud' | 'youtube' = 'soundcloud', quality: AudioQuality = 'high',retry=false): Promise<StreamResponse> {
  if (track.id.startsWith('local:')) {
    if (!localFile(track.id)) throw Error('Файл недоступен. Подключите накопитель или добавьте трек заново.');
    return { url: 'media://local/' + track.id.slice(6) + '.audio', alternates: [], via: 'Локальный файл', cached: true };
  }
  const cached = !retry&&cachedFile(track.id);
  if (cached) {
    logger.info(TAG, `воспроизведение из кэша: ${track.artist} — ${track.title}`);
    return { url: mediaUrl(track.id), alternates: [], via: 'Локальный кэш', cached: true };
  }

  if(retry)memory.delete(track.id);
  const known = memory.get(track.id);
  if (known?.length) {
    for(const c of known){
      const used=await useCandidate(c,track,known.filter(x=>x!==c));
      if(used)return used;
    }
    memory.delete(track.id);
  }

  const query = `${track.artist} - ${track.title}`.replace(/(^|\s)@+\S+/g,' ').replace(/_/g,' ').replace(/^\s*-\s*/, '').replace(/\s+/g,' ').replace(/\s*-\s*$/, '').trim();
  logger.info(TAG, `гибридный поиск аудио: «${query}» для ${track.source} трека ${track.id}`);

  // Прямой поток SoundCloud: не тратим время на гибридный поиск, если трек уже есть в SoundCloud.
  if (!retry && track.source === 'soundcloud' && track.id.startsWith('sc:')) {
    try {
      const resolved = await soundcloud.resolve(track.id.slice(3));
      logger.info(TAG, `прямой поток SoundCloud: ${resolved.kind}`);
      const direct = await useCandidate({ kind: resolved.kind, url: resolved.url, via: 'SoundCloud' }, track, []);
      if (direct) return direct;
    } catch (error) {
      logger.warn(TAG, `прямой поток SoundCloud не удался: ${safeMessage(error)}`);
    }
  }

  const candidates: Candidate[] = [];
  const soundcloudHybrid = async () => {
    try {
      const resolved = await soundcloud.resolveByQuery(query);
      candidates.push({ kind: resolved.kind, url: resolved.url, via: 'SoundCloud (гибридный поиск)' });
    } catch (error) {
      logger.warn(TAG, `SoundCloud гибрид: ${safeMessage(error)}`);
    }
  };
  const youtubeHybrid = async () => {
    try {
      const url = await yt.resolveAudio(query, quality);
      candidates.push({ kind: 'progressive', url, via: 'YouTube (yt-dlp)' });
    } catch (error) {
      logger.warn(TAG, `yt-dlp: ${safeMessage(error)}`);
    }
  };

  logger.info(TAG, `приоритет источника: ${priority}`);
  const order=priority==='youtube'?[youtubeHybrid,soundcloudHybrid]:[soundcloudHybrid,youtubeHybrid];
  await order[0]();
  if(candidates.length){
    const first=await useCandidate(candidates[0],track,[]);
    if(first){
      if(memory.size>=60)memory.delete(memory.keys().next().value!);
      memory.set(track.id,[candidates[0]]);
      return first;
    }
    candidates.length=0;
  }
  await order[1]();
  const unique = dedupeCandidates(candidates);
  if (!unique.length) {
    throw new Error(`Не удалось найти аудио для «${query}». Проверьте интернет и yt-dlp (инструкция в README)`);
  }

  if(memory.size>=60)memory.delete(memory.keys().next().value!);
  memory.set(track.id, unique);
  for (const candidate of unique) {
    const used = await useCandidate(candidate, track, unique.filter((item) => item !== candidate));
    if (used) return used;
  }

  throw new Error(`Найденные потоки для «${query}» не отдают аудио. Попробуйте другой трек`);
}

/** Проверяет кандидата и возвращает готовый к воспроизведению ответ или null. */
async function useCandidate(candidate: Candidate, track: Track, rest: Candidate[]): Promise<StreamResponse | null> {
  if (candidate.kind === 'hls') {
    try {
      const file = await materializeHls(candidate.url, track.id);
      logger.info(TAG, `stream_url: ${mediaUrl(track.id)} (HLS склеен, ${file})`);
      return { url: mediaUrl(track.id), alternates: [], via: candidate.via, cached: true, remoteUrl: candidate.url, hls: true };
    } catch (error) {
      logger.warn(TAG, `HLS не склеился: ${safeMessage(error)}`);
      return null;
    }
  }

  const probe = await probeStream(candidate.url);
  if (!probe.ok) return null;
  logger.info(TAG,'Поток проверен: '+candidate.via);
  void cacheAudio(candidate.url, track.id);
  return {
    url: candidate.url,
    alternates: rest.filter((item) => item.kind === 'progressive').map((item) => item.url),
    via: candidate.via,
    cached: false,
    cors: probe.cors,
    remoteUrl: candidate.url,
  };
}

function dedupeCandidates(list: Candidate[]): Candidate[] {
  const seen = new Set<string>();
  return list.filter((item) => {
    if (seen.has(item.url)) return false;
    seen.add(item.url);
    return true;
  });
}

function cacheAudio(url: string, key: string): void {
  void cacheStream(url, key).catch((error) => {
    logger.debug(TAG, `фоновый кэш пропущен: ${safeMessage(error)}`);
  });
}

export async function importLink(url: string, progress?: (done: number, total: number) => void): Promise<ImportResponse> {
  const clean = url.trim();
  if (!/^https?:\/\//i.test(clean)) throw new Error('Вставьте ссылку, начинающуюся с http:// или https://');
  logger.info(TAG, `импорт ссылки: ${clean}`);

  if (/soundcloud\.com/i.test(clean)) {
    const result = await soundcloud.importLink(clean);
    if (!result.tracks.length) throw new Error('В SoundCloud ссылке нет доступных треков');
    return { name: result.name, tracks: result.tracks, source: 'soundcloud' };
  }
  if (/open\.spotify\.com|spotify:track:|spotify:playlist:/i.test(clean)) {
    const result = await spotify.importLink(clean);
    if (!result.tracks.length) throw new Error('В ссылке Spotify нет доступных треков');
    return { name: result.name, tracks: result.tracks, source: 'spotify', warning: result.warning };
  }
  if (/music\.yandex\.(ru|com)/i.test(clean)) {
    const result = await yandex.importLink(clean, progress);
    if (!result.tracks.length) throw new Error('В ссылке Яндекс Музыки нет доступных треков');
    return { name: result.name, tracks: result.tracks, source: 'yandex', cover: result.cover, warning: result.warning };
  }
  throw new Error('Поддерживаются ссылки SoundCloud, Spotify и Яндекс Музыки');
}
