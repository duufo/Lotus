import {searchYandex} from './yandexSearch';
import {nativeFetch} from './http';
import {youtubeStreams} from './innerPlayer';
import {searchMusic} from './youtubeMusic';
import {searchItunes} from './generated/releases';
import type {Settings,Track,SourceFilter,SearchResponse,StreamResponse,ImportResponse,AudioQuality} from '../src/types';
import * as yandex from './generated/yandex';
import {fetchText,fetchJson} from './generated/utils';

const enc=encodeURIComponent;
let spotifyCooldown=0;
let networkKey='';
const failures=new Map<string,number>();

function available(key:string){return (failures.get(key)??0)<=Date.now()}
function cool(key:string,error:unknown){
 if(/HTTP (429|451|5\d\d)|timeout|network|соединени|fetch failed|время ожидания/i.test(String(error)))
   failures.set(key,Date.now()+45000);
}
export function resetNetwork(){failures.clear();streams.clear();spotifyCooldown=0}

const scRoot='https://api-v2.soundcloud.com/';
let client='',preview=false,piped='';
const streams=new Map<string,{until:number,result:Promise<StreamResponse>,cancel?:AbortController}>();
export function cancelStreams(only?:Promise<StreamResponse>,keepId?:string){
 for(const [key,entry] of streams){
  if(entry.cancel&&(!keepId||JSON.parse(key)[0]!==keepId)&&(!only||entry.result===only)){entry.cancel.abort();streams.delete(key)}
 }
}
export function configureCatalog(s:Settings){
 const routeKey=JSON.stringify(s.proxy??null);
 if(routeKey!==networkKey){networkKey=routeKey;resetNetwork()}

 const next=s.phoneClient?.trim()||import.meta.env.VITE_SOUNDCLOUD_CLIENT_ID||'';
 let server='';
 try{
  const url=new URL(s.phonePiped||'');
  if(url.protocol==='https:'&&!url.username&&!url.password)server=url.origin;
 }catch{/* No custom server configured. */}
 if(next!==client||preview!==!!s.phonePreview||server!==piped)streams.clear();
 piped=server;
 client=next;preview=!!s.phonePreview;
}
let publicId='',expires=0,loading:Promise<string>|undefined;
async function discoverClient(){
 for(const page of ['https://m.soundcloud.com/','https://soundcloud.com/']){
  const html=await fetchText(page).catch(()=>'');
  const match=html.match(/\bclient_?id\b["']?\s*[:=]\s*["']?([a-z0-9]{32})\b/i);
  if(match){
   publicId=match[1];
   expires=Date.now()+3600000;
   return publicId;
  }
 }
 throw Error('SoundCloud не вернул публичный client_id');
}
function autoClient(){
 if(publicId&&Date.now()<expires)return Promise.resolve(publicId);
 return loading??=discoverClient().finally(()=>{loading=undefined});
}
async function sc(path:string,signal?:AbortSignal){
 const read=async(url:string)=>{
  if(!signal)return fetchJson(url);
  const response=await nativeFetch(url,{signal,headers:{'user-agent':navigator.userAgent,accept:'application/json'}});
  if(!response.ok)throw Error('HTTP '+response.status+': SoundCloud');
  return response.json();
 };
 const url=new URL(path,scRoot);
 if(url.origin!==new URL(scRoot).origin)throw Error('Недопустимый адрес потока');
 const manual=client;
 const id=manual||await autoClient();
 url.searchParams.set('client_id',id);
 try{return await read(url.href)}
 catch(error){
  if(manual||!/^HTTP (401|403):/.test(String((error as Error).message)))throw error;
  if(publicId===id)expires=0;
  const fresh=await autoClient();
  if(fresh===id)throw error;
  url.searchParams.set('client_id',fresh);
  return read(url.href);
 }
}
function sound(item:any):Track{
 return {id:'sc:'+item.id,plays:Number(item.playback_count)||0,source:'soundcloud',sourceUrl:item.permalink_url,
 artist:item.publisher_metadata?.artist||item.user?.username||'',title:item.title,
 artistPhoto:item.user?.avatar_url,
 artwork:(item.artwork_url||item.user?.avatar_url||'').replace('-large.','-t500x500.'),
 duration:Math.round((item.full_duration||item.duration)/1000),addedAt:Date.now(),genre:item.genre,album:item.publisher_metadata?.album_title};
}
async function scSearch(q:string,signal?:AbortSignal):Promise<Track[]>{
 const data=await sc('search/tracks?q='+enc(q)+'&limit=35',signal);
 return data.collection.filter((t:any)=>t.title&&t.streamable!==false&&t.policy!=='SNIP'&&t.policy!=='BLOCK').map(sound);
}
export function parseSpotify(html:string):ImportResponse{
 const doc=new DOMParser().parseFromString(html,'text/html');
 const block=doc.querySelector('#__NEXT_DATA__')?.textContent;
 if(!block)throw Error('Spotify не отдал публичные метаданные');
 const entity=JSON.parse(block).props?.pageProps?.state?.data?.entity;
 const rows=entity?.trackList??[entity];
 const cover=entity?.coverArt?.sources?.[0]?.url??entity?.visualIdentity?.image?.[0]?.url??'';
 const tracks:Track[]=rows.filter((x:any)=>x?.title||x?.name).map((x:any)=>{
  const id=x.uri?.split(':').pop()||x.id;
  return {id:'sp:'+id,title:x.title||x.name,artist:x.subtitle||x.artists?.map((a:any)=>a.name).join(', ')||'',
   source:'spotify',sourceUrl:'https://open.spotify.com/track/'+id,album:entity.type==='album'?entity.name:x.album?.name,
   artwork:x.coverArt?.sources?.[0]?.url||cover,duration:Math.round((x.duration||x.durationMs||0)/1000),addedAt:Date.now()};
 });
 if(!tracks.length||tracks.some(t=>t.id==='sp:undefined'))throw Error('Spotify не вернул треки');
 return {tracks,source:'spotify',name:entity.name||entity.title,cover,warning:entity.trackList?'Импортированы доступные в публичном плеере треки. Сверьте количество.':undefined};
}
async function spotify(path:string):Promise<ImportResponse>{
 try{return parseSpotify(await fetchText('https://open.spotify.com/embed/'+path,7500))}
 catch(error){
  if(path.startsWith('track/'))throw error;
  const html=await fetchText('https://open.spotify.com/'+path,7500);
  const links=Array.from(html.matchAll(/<meta[^>]+(?:music:song|music:album:track)[^>]+content=["']https:\/\/open\.spotify\.com\/track\/([A-Za-z0-9]{22})["']/gi),m=>m[1]);
  if(!links.length)throw error;
  const tracks:Track[]=[];
  for(let i=0;i<Math.min(links.length,50);i+=4){
   const rows=await Promise.all(links.slice(i,Math.min(i+4,50)).map(id=>spotify('track/'+id).then(x=>x.tracks).catch(()=>[])));
   tracks.push(...rows.flat());
   if(!tracks.length)break;
  }
  if(!tracks.length)throw error;
  const name=new DOMParser().parseFromString(html,'text/html').title||'Spotify';
  return {source:'spotify' as const,name,tracks,warning:'Импортированы доступные публичные записи, до 50 треков. Сверьте количество.'};
 }
}
async function spotifySearch(q:string){
 if(Date.now()<spotifyCooldown)throw Error('Spotify временно ограничил запросы');
 const html=await fetchText('https://open.spotify.com/search/'+enc(q)+'/tracks').catch(error=>{
  if(String(error).includes('429'))spotifyCooldown=Date.now()+60000;
  throw error;
 });
 const ids=[...new Set(Array.from(html.matchAll(/\/track\/([A-Za-z0-9]{22})/g),m=>m[1]))].slice(0,10);
 const rows=await Promise.all(ids.map(id=>spotify('track/'+id).then(r=>r.tracks).catch(()=>[])));
 if(!rows.flat().length)throw Error('Публичная выдача Spotify недоступна. Вставьте ссылку на трек или плейлист.');
 return rows.flat();
}
export async function trends(id:string):Promise<Track[]>{
 if(id==='soundcloud')return (await sc('charts?kind=top&genre=soundcloud%3Agenres%3Aall-music&limit=20')).collection.filter((v:any)=>v.track?.streamable).map((v:any)=>sound(v.track));
 if(id==='spotify')return (await spotify('playlist/37i9dQZEVXbMDoHDwVN2tF')).tracks;
 if(id==='yandex')return (await fetchJson('https://api.music.yandex.net/landing3/chart/russia')).result.chart.tracks.map((i:any)=>yandex.mapYandex(i.track||i)).filter(Boolean);
 if(id==='itunes')return (await fetchJson('https://rss.applemarketingtools.com/api/v2/us/music/most-played/25/songs.json')).feed.results.map((i:any)=>({id:'it:'+i.id,title:i.name,artist:i.artistName,sourceUrl:i.url,artwork:i.artworkUrl100.replace('100x100','360x360'),duration:0,source:'itunes',addedAt:Date.now()}));
 return [];
}
const searchers={youtube:searchMusic,itunes:searchItunes,soundcloud:scSearch,spotify:spotifySearch,yandex:searchYandex};
export async function search(q:string,source:SourceFilter,services?:(keyof typeof searchers)[],signal?:AbortSignal,partial?:(response:SearchResponse)=>void):Promise<SearchResponse>{
 const preferred:(keyof typeof searchers)[]=['soundcloud','yandex','itunes','spotify'];
 const keys:(keyof typeof searchers)[]=services??(source==='all'?(preferred.some(available)?preferred.filter(available):preferred):[source]);
 const errors:SearchResponse['errors']={};
 let collections:SearchResponse['collections'];
 async function lookup(id:keyof typeof searchers):Promise<Track[]>{
  let timer:ReturnType<typeof setTimeout>|undefined;
  try{
   const response=await Promise.race([id==='yandex'?searchYandex(q,signal):searchers[id](q),new Promise<never>((_,reject)=>{
    timer=setTimeout(()=>reject(Error('Истекло время ожидания')),16000);
   })]);
   if(signal?.aborted)return [];
   failures.delete(id);
   if(Array.isArray(response))return response;
   collections=response.collections;
   if(keys.length>1&&(response.results.length||collections.length))partial?.({...response,errors:{}});
   return response.results;
  }catch(e){
   if(signal?.aborted)return [];
   cool(id,e);
   errors[id]=id==='yandex'&&e instanceof Error&&/^(Для поиска|Не удалось прочитать)/.test(e.message)?e.message:'Источник временно недоступен';
   return [];
  }
  finally{clearTimeout(timer)}
 }
 const lists=await Promise.all(keys.map(lookup));
 let results=lists.flatMap((list,i)=>list.map((track,n)=>({track,rank:n*keys.length+i}))).sort((a,b)=>a.rank-b.rank).map(r=>r.track);
 const seen=new Set<string>();
 return {collections,results:results.filter(t=>{if(seen.has(t.id))return false;seen.add(t.id);return true}),errors};
}
export async function importLink(raw:string,progress:(done:number,total:number)=>void):Promise<ImportResponse>{
 const url=new URL(raw);
 if(url.protocol!=='https:'||url.username||url.password)throw Error('Нужна публичная HTTPS-ссылка');
 if(/^music\.yandex\.(ru|com)$/.test(url.hostname))return {...await yandex.importLink(url.href,progress),source:'yandex'};
 if(url.hostname==='open.spotify.com'){
  const path=url.pathname.match(/(?:^|\/)((?:album|playlist|track)\/[a-zA-Z0-9]{22})/);
  if(path)return spotify(path[1]);
 }
 if(/^(?:www\.|m\.)?soundcloud\.com$/.test(url.hostname)){
  const item=await sc('resolve?url='+enc(url.href)).catch(async error=>{

   const page=await fetchText(url.href,7500);
   const payload=page.match(/window\.__sc_hydration\s*=\s*(\[[\s\S]*?\])\s*;/)?.[1];
   const row=payload&&JSON.parse(payload).find((row:any)=>['playlist','sound'].includes(row.hydratable))?.data;
   if(!row?.title)throw error;
   return row;
  });
  const rows=item.tracks??[item], tracks:Track[]=[];
  for(let i=0;i<rows.length;i+=40){
   const part=rows.slice(i,i+40),ids=part.filter((x:any)=>!x.title).map((x:any)=>x.id);
   const more=ids.length?await sc('tracks?ids='+ids.join(',')).catch(()=>[]):[];
   for(const row of part){
    const t=row.title?row:more.find((x:any)=>x.id===row.id);
    if(!t?.title)continue;
    tracks.push(sound(t));
   }
   progress(tracks.length,rows.length);
  }
  if(!tracks.length)throw Error('SoundCloud вернул неполный плейлист');
  return {source:'soundcloud',name:item.title,tracks,warning:tracks.length<Math.max(rows.length,item.track_count||0)?'Импортированы только доступные записи':undefined};
 }
 throw Error('Ссылка не поддерживается');
}
async function soundStream(track:Track,quality:AudioQuality='high',download=false,retry=false,signal?:AbortSignal):Promise<StreamResponse>{
 const item=await sc('tracks/'+enc(track.id.slice(3)),signal);
 if(item.id!=null&&String(item.id)!==track.id.slice(3))throw Error('Неверный идентификатор SoundCloud');
 if(item.policy==='SNIP'||item.policy==='BLOCK'||item.streamable===false)
  throw Error('SoundCloud ограничил доступ к полной записи');
 const choices=(item.media?.transcodings??[]).filter((x:any)=>!x.snipped&&['progressive','hls'].includes(x.format?.protocol)&&(!download||x.format.protocol==='progressive'));
 const score=(x:any)=>(x.quality==='hq'?(quality==='high'?4:-4):0)+(x.format.protocol==='progressive'?2:0);
 choices.sort((a:any,b:any)=>score(b)-score(a));
 if(retry&&choices.length>1)choices.push(choices.shift());
 for(const choice of choices){
   const endpoint=new URL(choice.url);
   if(item.track_authorization)endpoint.searchParams.set('track_authorization',item.track_authorization);
   const result=await sc(endpoint.href,signal).catch(()=>null);
   if(result?.url?.startsWith('https://'))return {url:result.url,hls:choice.format.protocol==='hls',cached:false,via:'SoundCloud',alternates:[]};
 }
 throw Error(download?'Нет прямого файла для кэша':'Нет доступного потока');
}
function normalize(value:string){
 return value.normalize('NFKC').toLowerCase().replace(/ё/g,'е')
  .replace(/\s*[(\[]?(official (audio|video)|original mix|lyrics?)[)\]]?$/i,'')
  .replace(/[^\p{L}\p{N}]+/gu,' ').trim();
}
function matchScore(wanted:Track,candidate:Track){
 const title=normalize(wanted.title),artist=normalize(wanted.artist);
 const by=normalize(candidate.artist),name=normalize(candidate.title);
 // Older Yandex imports use 1 second for unknown duration.
 const timed=!!(wanted.duration&&candidate.duration)&&!(wanted.source==='yandex'&&wanted.duration<=1);
 const delta=timed&&!(wanted.source==='soundcloud'&&wanted.duration===30)&&candidate.duration?Math.abs(wanted.duration-candidate.duration):0;
 if(!title||!artist||!by||delta>Math.max(7,wanted.duration*.04))return -1;
 const combined=artist+' '+title;
 if(name.startsWith(combined+' ')&&delta<=4&&timed){
  const suffix=name.slice(combined.length);
  if(/original (soundtrack|motion picture soundtrack)|official (audio|video)/.test(suffix)&&!/(cover|instrumental|demo|remix|live|slowed|acoustic)/.test(suffix))return 76-delta;
 }
 if(name===title&&by===artist)return 100-delta;
 if(wanted.source==='yandex'&&timed&&delta<=3){
  // Yandex imports often contain just the lead artist.
  const lead=(value:string)=>normalize(value.split(/,\s+|\s+(?:feat\.?|ft\.?|&|x)\s+/i)[0]);
  const song=(value:string)=>normalize(value.replace(/\s*[(\[]?(?:feat|ft)\.?\s+[^)\]]+[)\]]?$/i,''));
  if(lead(candidate.artist)===lead(wanted.artist)&&song(candidate.title)===song(wanted.title)
    && !/(remix|live|instrumental|cover|karaoke|slowed|sped up|ремикс|кавер)/i.test(name+' '+by))return 86-delta;
 }
 if((name===artist+' '+title||name===title+' '+artist)&&timed&&delta<=4&&!/\b(cover|remix|karaoke|tribute|live)\b/.test(by))return 90-delta;
 return -1;
}
const failed=new Map<string,Set<string>>();
const last=new Map<string,StreamResponse>();
const identity=(s:StreamResponse)=>s.candidateId??s.url;
const expiresAt=(url:string)=>Number(url.match(/[?&/]expire[=/](\d{10})(?:[&/]|$)/)?.[1])*1000-30000;
async function resolveOnline(track:Track,quality:AudioQuality,download:boolean,retry:boolean,priority:string,signal?:AbortSignal):Promise<StreamResponse>{
 if(track.source==='local')throw Error('Локальный файл недоступен');
 const exclude=new Set<string>(retry?failed.get(track.id):undefined);
 const previous=last.get(track.id);
 // Refresh signed URLs even if the source, format and track ID are unchanged.
 if(retry&&previous&&(previous.hls||previous.candidateId===track.id)){
  const refreshed='refresh:'+identity(previous);
  if(exclude.has(refreshed))exclude.add(identity(previous));
  else exclude.add(refreshed);
 }
 if(retry&&previous&&!previous.hls&&previous.candidateId!==track.id&&!(expiresAt(previous.url)<=Date.now()))
  exclude.add(identity(previous));
 let reason='';
 const accept=(s:StreamResponse)=>{
  signal?.throwIfAborted();
  if(!download){
   if(last.size>=64){const key=last.keys().next().value!;last.delete(key);failed.delete(key)}
   last.set(track.id,s);failed.set(track.id,exclude);
  }
  return s;
 };
 async function direct(videoId:string,requestSignal=signal){
  try{
   for await(const stream of youtubeStreams(videoId,quality,exclude,piped,requestSignal)){
    if(!exclude.has(identity(stream)))return stream;
   }
  }catch(error){if(!reason&&error instanceof Error)reason=error.message}
 }
 if(!download&&track.source==='youtube'){
  const stream=await direct(track.id.replace(/^yt:|^youtube:/,''));
  if(stream)return accept(stream);
 }
 const sound=async(t:Track,requestSignal=signal)=>{
  if(exclude.has(t.id))return;
  const result=await soundStream(t,quality,download,retry,requestSignal);
  return {...result,candidateId:t.id,via:t.id===track.id?'SoundCloud':'SoundCloud · совпадение'};
 };
 if(track.source==='soundcloud'&&/^sc:\d+$/.test(track.id)){
  try{const stream=await sound(track);if(stream)return accept(stream)}catch(error){
   reason=String(error).includes('ограничил доступ')?'SoundCloud ограничил доступ к полной записи':'SoundCloud не предоставил поток';
   if(download)throw Error(reason);
  }
 }
 if(!download){
  const query=track.artist+' - '+track.title;
  const matches=(found:Track[])=>found.filter(t=>t.id!==track.id&&!exclude.has(t.id)).map(t=>({t,score:matchScore(track,t)}))
   .filter(m=>m.score>=0).sort((a,b)=>b.score-a.score).slice(0,3);
  const soundMatches=async(signal?:AbortSignal)=>{
   for(const {t} of matches(await scSearch(query,signal).catch(()=>[]))){
    signal?.throwIfAborted();
    try{const stream=await sound(t,signal);if(stream)return stream}catch{continue}
   }
  };
  const youtubeMatches=async(signal?:AbortSignal)=>{
   for(const {t} of matches(await searchMusic(query,signal).catch(()=>[]))){
    signal?.throwIfAborted();
    const stream=await direct(t.id.slice(3),signal);
    if(stream)return {...stream,via:stream.via+' · совпадение'};
    if(/требует входа|нужна подписка|ограничил запросы/.test(reason))break;
   }
  };
  // A metadata-only service never supplies a playable YouTube identifier.
  // Search by metadata, then use only a verified candidate's own ID.
  const [first,second]=priority==='youtube'&&track.source!=='youtube'?[youtubeMatches,soundMatches]:[soundMatches,youtubeMatches];
  if(track.source==='youtube'||track.source==='soundcloud'){
   const stream=await first(signal)??await second(signal);
   if(stream)return accept(stream);
  }else{
   // Give the preferred service a head start without waiting for its timeout.
   const controller=new AbortController();
   const abort=()=>controller.abort();
   signal?.throwIfAborted();
   signal?.addEventListener('abort',abort,{once:true});
   let timer:ReturnType<typeof setTimeout>|undefined;
   try{
    const primary=first(controller.signal).catch(()=>undefined);
    const early=await Promise.race([primary,new Promise<undefined>(done=>{timer=setTimeout(()=>done(undefined),280)})]);
    if(early)return accept(early);
    signal?.throwIfAborted();
    const fallback=second(controller.signal).catch(()=>undefined);
    const winner=await Promise.race([primary,fallback])??await primary??await fallback;
    if(winner)return accept(winner);
   }finally{
    clearTimeout(timer);
    signal?.removeEventListener('abort',abort);
    abort();
   }
  }
  signal?.throwIfAborted();

 }
 if(track.source==='itunes'&&preview&&!download&&/^it:\d+$/.test(track.id)){
   const id=track.id.slice(3);
   const data=await fetchJson('https://itunes.apple.com/lookup?id='+id);
   const row=data.results?.find((x:any)=>String(x.trackId)===id&&x.previewUrl?.startsWith('https://'));
   if(row&&!exclude.has(row.previewUrl))return accept({url:row.previewUrl,via:'Фрагмент Apple Music',cached:false,alternates:[]});
 }
 throw Error(download?'Нет прямого файла для кэша':reason||'Запись недоступна на проверенных площадках');
}
export function resolve(track:Track,quality:AudioQuality='high',download=false,priority='soundcloud',retry=false){
 const key=JSON.stringify([track.id,quality,download,priority]);
 const old=streams.get(key);
 if(!retry&&old&&old.until>Date.now())return old.result;
 if(retry)for(const [k,v] of streams)if(JSON.parse(k)[0]===track.id&&!JSON.parse(k)[2]){v.cancel?.abort();streams.delete(k)}
 const cancel=download?undefined:new AbortController();
 const result=resolveOnline(track,quality,download,retry,priority,cancel?.signal);
 if(streams.size>=12)streams.delete(streams.keys().next().value!);
 streams.set(key,{result,cancel,until:Date.now()+90000});
 void result.then(({url})=>{
  if(streams.get(key)?.result!==result)return;
  streams.get(key)!.cancel=undefined;
  const expiry=expiresAt(url);
  if(expiry)streams.get(key)!.until=Math.min(expiry,Date.now()+90000);
 },()=>{});
 void result.catch(()=>{if(streams.get(key)?.result===result)streams.delete(key)});
 return result;
}
