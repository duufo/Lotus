import { musicFetch as fetch, cooldown } from './network.js';
import type { Track } from '../types.js';
import { logger } from './logger.js';
import { clampNumber, fetchJson, placeholderCover, safeMessage, trackId, USER_AGENT } from './utils.js';

const TAG = 'SPOTIFY';
const API = 'https://api.spotify.com/v1';

interface Token {
  value: string;
  expires: number;
  via: string;
}

let tokenCache: Token = { value: '', expires: 0, via: '' };

async function requestToken(): Promise<Token> {
  const accessToken = process.env.SPOTIFY_ACCESS_TOKEN;
  if (accessToken) return { value: accessToken, expires: Date.now() + 30 * 60_000, via: 'SPOTIFY_ACCESS_TOKEN' };

  const clientId = process.env.SPOTIFY_CLIENT_ID;
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET;
  if (clientId && clientSecret) {
    const response = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: {
        authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`,
        'content-type': 'application/x-www-form-urlencoded',
      },
      body: 'grant_type=client_credentials',
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error(`Spotify отклонил ключи приложения (HTTP ${response.status})`);
    const json = await response.json() as any;
    if (!json?.access_token) throw new Error('Spotify не выдал токен по ключам приложения');
    return { value: String(json.access_token), expires: Date.now() + (Number(json.expires_in) || 3600) * 1000 - 60_000, via: 'ключи приложения' };
  }

  // Публичный токен веб-плеера (в части стран Spotify его отдаёт, в заблокированных — 403).
  try {
    const json = await fetchJson<any>(
      'https://open.spotify.com/get_access_token?reason=transport&productType=web_player',
      15000,
      { referer: 'https://open.spotify.com/', origin: 'https://open.spotify.com' },
    );
    if (typeof json?.accessToken === 'string' && json.accessToken) {
      return { value: json.accessToken, expires: Number(json.accessTokenExpirationTimestampMs) || Date.now() + 45 * 60_000, via: 'веб-плеер' };
    }
  } catch (error) {
    logger.warn(TAG, `веб-токен недоступен: ${safeMessage(error)}`);
  }

  // Токен embed-плеера: работает даже когда основной веб-плеер заблокирован.
  try {
    const json = await fetchJson<any>('https://open.spotify.com/embed/api/token', 15000);
    if (typeof json?.accessToken === 'string' && json.accessToken) {
      return {
        value: json.accessToken,
        expires: Number(json.accessTokenExpirationTimestampMs) || Date.now() + 30 * 60_000,
        via: 'embed-плеер',
      };
    }
  } catch (error) {
    logger.warn(TAG, `embed-токен недоступен: ${safeMessage(error)}`);
  }

  throw new Error('Spotify не выдал токен. Укажите SPOTIFY_CLIENT_ID и SPOTIFY_CLIENT_SECRET (или SPOTIFY_ACCESS_TOKEN)');
}

let requesting:Promise<Token>|undefined;
async function getToken(): Promise<Token> {
  if (tokenCache.value && tokenCache.expires > Date.now()) return tokenCache;
  if(cooldown())throw Error('Spotify ограничил частоту запросов. Повторите через '+cooldown()+' с.');
  requesting ??= requestToken().finally(()=>{requesting=undefined});
  tokenCache = await requesting;
  logger.info(TAG, `токен получен (${tokenCache.via})`);
  return tokenCache;
}

function artwork(images: unknown, title: string): string {
  if (Array.isArray(images) && images.length > 0 && typeof images[0]?.url === 'string') return images[0].url;
  return placeholderCover(title, '#1DB954', '#0B3B24');
}

function mapSpotifyTrack(item: any): Track | null {
  if (!item?.id || !item?.name) return null;
  return {
    id: trackId('sp', String(item.id)),
    title: String(item.name),
    artist: Array.isArray(item.artists) && item.artists.length > 0 ? String(item.artists[0].name) : 'Неизвестный артист',
    artwork: artwork(item.album?.images, String(item.name)),
    duration: Math.max(1, Math.round(clampNumber(item.duration_ms, 0) / 1000)),
    album: item.album?.name, genre: item.album?.genres?.[0],
    source: 'spotify',
    sourceUrl: typeof item.external_urls?.spotify === 'string' ? item.external_urls.spotify : undefined,
    addedAt: Date.now(),
  };
}

const hits=new Map<string,{until:number;tracks:Track[]}>();
const inflight=new Map<string,Promise<Track[]>>();
export async function search(query:string):Promise<Track[]>{
 const key=query.trim().replace(/\s+/g,' ').toLowerCase();
 const saved=hits.get(key);
 if(saved&&saved.until>Date.now())return saved.tracks;
 const existing=inflight.get(key);
 if(existing)return existing;
 const task=lookup(query).then(tracks=>{
  if(hits.size>=24)hits.delete(hits.keys().next().value!);
  hits.set(key,{tracks,until:Date.now()+300000});
  return tracks;
 }).catch(error=>{
  if(saved&&saved.until>Date.now()-3600000)return saved.tracks;
  if(cooldown())throw Error('Spotify ограничил частоту запросов. Повторите через '+cooldown()+' с.');
  throw error;
 }).finally(()=>inflight.delete(key));
 inflight.set(key,task);
 return task;
}

async function lookup(query:string,refresh=true):Promise<Track[]> {
  const token = await getToken();
  logger.info(TAG, `поиск: "${query}" (токен: ${token.via})`);
  const response = await fetch(
    `${API}/search?q=${encodeURIComponent(query)}&type=track&limit=10`,
    { headers: { authorization: `Bearer ${token.value}`, 'user-agent': USER_AGENT }, signal: AbortSignal.timeout(20000) },
  );
  if (response.status===401 && refresh) {
    tokenCache.expires=0;
    return lookup(query,false);
  }
  if (!response.ok) throw new Error(`HTTP ${response.status}: Spotify отклонил поиск`);
  const json = await response.json() as any;
  const items = json?.tracks?.items;
  const tracks = Array.isArray(items) ? items.map(mapSpotifyTrack).filter(Boolean) as Track[] : [];
  logger.info(TAG, `сырой ответ: ${Array.isArray(items) ? items.length : 0} треков`, tracks.slice(0, 3).map((track) => track.sourceUrl));
  return tracks;
}

export function extractId(url: string): { id: string; type: 'track' | 'playlist' } | null {
  const match = url.match(/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(track|playlist)\/([A-Za-z0-9]+)/i)
    ?? url.match(/spotify:(track|playlist):([A-Za-z0-9]+)/i);
  if (!match) return null;
  return { id: match[2]!, type: match[1]!.toLowerCase() as 'track' | 'playlist' };
}

async function oembed(url: string): Promise<{ title: string; author: string; image: string } | null> {
  try {
    const json = await fetchJson<any>(`https://open.spotify.com/oembed?url=${encodeURIComponent(url)}`, 15000);
    if (!json?.title) return null;
    return {
      title: String(json.title),
      author: String(json.author_name ?? 'Spotify'),
      image: typeof json.thumbnail_url === 'string' ? json.thumbnail_url : '',
    };
  } catch {
    return null;
  }
}

export async function importLink(url: string): Promise<{ name: string; tracks: Track[]; warning?: string }> {
  const parsed = extractId(url);
  if (!parsed) throw new Error('Это не публичная ссылка Spotify');
  logger.info(TAG, `импорт ссылки: ${url}`);

  let token = '';
  try {
    token = (await getToken()).value;
  } catch (error) {
    logger.warn(TAG, `импорт без токена: ${safeMessage(error)}`);
  }

  if (parsed.type === 'track' && token) {
    const json = await fetchJson<any>(`${API}/tracks/${parsed.id}`, 15000, { authorization: `Bearer ${token}` });
    const track = mapSpotifyTrack(json);
    if (track) return { name: track.title, tracks: [track] };
  }

  if (parsed.type === 'playlist' && token) {
    try {
      const [meta, items] = await Promise.all([
        fetchJson<any>(`${API}/playlists/${parsed.id}?fields=name,images(url)`, 15000, { authorization: `Bearer ${token}` }),
        fetchJson<any>(
          `${API}/playlists/${parsed.id}/tracks?fields=items(track(id,name,duration_ms,artists(name),album(images(url)),external_urls(spotify)))&limit=100`,
          20000,
          { authorization: `Bearer ${token}` },
        ),
      ]);
      const tracks = Array.isArray(items?.items)
        ? items.items.map((entry: any) => mapSpotifyTrack(entry?.track)).filter(Boolean) as Track[]
        : [];
      if (tracks.length) {
        logger.info(TAG, `импортирован плейлист «${meta?.name}»: ${tracks.length} треков`);
        return { name: String(meta?.name ?? 'Плейлист Spotify'), tracks };
      }
    } catch (error) {
      // API может быть недоступен (429/403) — ниже пробуем публичный oEmbed.
      logger.warn(TAG, `плейлист через API не прочитался: ${safeMessage(error)}`);
    }
  }

  if(parsed.type==='playlist')throw Error('Не удалось получить состав плейлиста Spotify. Повторите позже.');
  const embed = await oembed(url);
  if (!embed) throw new Error('Ссылка Spotify недоступна или трек удалён');
  const [titlePart, artistPart] = embed.title.split(' · ');
  logger.info(TAG, `импорт через oEmbed: ${embed.title}`);
  return {
    name: embed.title,
    tracks: [{
      id: trackId('sp', parsed.id),
      title: (titlePart || embed.title).trim(),
      artist: (artistPart || embed.author).trim(),
      artwork: embed.image || placeholderCover(embed.title, '#1DB954', '#0B3B24'),
      duration: 0,
      source: 'spotify',
      sourceUrl: url,
      addedAt: Date.now(),
    }],
    warning: 'Spotify скрыл состав: импортирован только основной элемент',
  };
}
