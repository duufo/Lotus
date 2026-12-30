import type { AppData, Track } from './types';

export type WaveVibe = 'flow' | 'relax' | 'drive' | 'night' | 'focus' | 'melancholy' | 'energy' | 'favorite' | 'underground';
export type WaveLanguage = 'any' | 'ru' | 'foreign';

export interface WaveTags {
  style?:WaveStyleId;
  familiarity?: 'familiar'|'balanced'|'discover';
  vibe: WaveVibe;
  language: WaveLanguage;
}

export const defaultWaveTags: WaveTags = { vibe: 'flow', language: 'any' };
export const WAVE_VIBES: WaveVibe[] = ['flow', 'relax', 'drive', 'night', 'focus', 'melancholy', 'energy', 'favorite', 'underground'];

const VIBE_QUERY: Record<WaveVibe, string> = {
  flow: '',
  relax: 'chill',
  drive: 'drive',
  night: 'night',
  focus: 'instrumental',
  melancholy: 'sad',
  energy: 'energetic dance', favorite: 'best songs',
  underground: 'underground',
};

/** Свежий seed для «Обновить» и для каждого нового запуска приложения. */
export function newWaveSeed(): number {
  return (Math.floor(Math.random() * 0x7fffffff) ^ Date.now()) >>> 0;
}

function rng(seed: number): () => number {
  let state = (seed >>> 0) || 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function shuffle<T>(items: T[], seed: number): T[] {
  const copy = [...items];
  const random = rng(seed);
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const target = Math.floor(random() * (index + 1));
    [copy[index], copy[target]] = [copy[target]!, copy[index]!];
  }
  return copy;
}

const GENRE_HINTS: Array<{ tag: string; pattern: RegExp }> = [
  { tag: 'hip hop', pattern: /\b(hip\s?hop|rap|trap|drill|фрэestyle)\b/i },
  { tag: 'rock', pattern: /\b(rock|alternative|indie|grunge|metal|панк)\b/i },
  { tag: 'electronic', pattern: /\b(electronic|edm|house|techno|dance|synth|электро)\b/i },
  { tag: 'lofi', pattern: /\b(lofi|lo-fi|chill|beats|study)\b/i },
  { tag: 'pop', pattern: /\b(pop|dance pop|синти)\b/i },
  { tag: 'jazz', pattern: /\b(jazz|blues|soul|funk|джаз)\b/i },
  { tag: 'classical', pattern: /\b(classical|piano|instrumental|оркестр)\b/i },
];

export function trackLanguage(track: Track): 'ru' | 'foreign' {
  return /[а-яё]/i.test(`${track.title} ${track.artist}`) ? 'ru' : 'foreign';
}

function matchesLanguage(track: Track, language: WaveLanguage): boolean {
  return language === 'any' || trackLanguage(track) === language;
}

function trackTags(track: Track): string[] {
  const value = `${track.title} ${track.artist}`;
  if (track.genre) return [...new Set(track.genre.toLowerCase().split(/[,;|]+/).map(x=>x.trim()).filter(Boolean))];
  return GENRE_HINTS.filter((hint) => hint.pattern.test(value)).map((hint) => hint.tag);
}

// Stable identifiers survive locale changes. The ordering is learned per profile.
const styleFamilies=[
 ['rap','Хип-хоп','Hip-hop',/hip.?hop|rap|trap|drill|рэп|хип.?хоп/],
 ['indie','Инди','Indie',/indie|инди/],
 ['alt','Альтернатива','Alternative',/alternative|grunge|shoegaze|альтернатив/],
 ['heavy','Метал','Metal',/metal|hardcore|метал/],
 ['rock','Рок','Rock',/rock|punk|рок|панк/],
 ['quiet','Эмбиент','Ambient',/ambient|lo.?fi|chill|downtempo|эмбиент/],
 ['dance','Клубная','Dance',/house|techno|dance|trance|dnb|drum.?bass|dubstep|bassgenre|техно/],
 ['electro','Электроника','Electronic',/electro|phonk|synth|электро|фонк/],
 ['soul','Соул и джаз','Soul & jazz',/jazz|blues|soul|r&b|rnb|funk|джаз/],
 ['pop','Поп','Pop',/pop|поп/],
 ['folk','Фолк','Folk',/folk|country|acoustic|фолк/],
 ['score','Саундтреки','Soundtracks',/score|soundtrack|videogame|саундтрек/],
 ['piano','Классика','Classical',/classical|piano|оркестр|классик/],
] as const;
export type WaveStyleId=typeof styleFamilies[number][0];
export function styleOf(t:Track){
  const genres=trackTags(t);
  for(const genre of genres){
    const row=styleFamilies.find(f=>f[3].test(genre));
    if(row)return row[0];
  }
}
export function waveStyles(data:AppData){
  const liked=new Set(data.likedIds),seen=new Set<string>();
  const groups=new Map<WaveStyleId,{weight:number;count:number;artists:Map<string,number>}>();
  for(const t of archive(data).values()){
    const key=songKey(t);
    const signal=data.waveScores?.['song:'+key]??data.waveScores?.['track:'+t.id]??0;
    const plays=data.stats.trackPlays[t.id]??0;
    if(seen.has(key)||signal<0||data.settings.hiddenWave?.[key]||data.settings.hiddenSources?.includes(t.source)||
       (data.settings.tasteBoosts?.[t.artist]??0)<=-8)continue;
    if(!liked.has(t.id)&&signal<=0&&plays<2)continue;
    const id=styleOf(t);
    if(!id)continue;
    seen.add(key);
    const group=groups.get(id)??{weight:0,count:0,artists:new Map<string,number>()};
    const gain=(liked.has(t.id)?4:0)+Math.min(3,Math.log2(1+plays))+Math.min(3,signal/2);
    group.count++;
    group.weight+=gain;
    group.artists.set(t.artist,(group.artists.get(t.artist)??0)+gain);
    groups.set(id,group);
  }
  if(seen.size<4)return [];
  const total=[...groups.values()].reduce((s,g)=>s+g.weight,0);
  return styleFamilies.flatMap(([id,ru,en])=>{
    const g=groups.get(id);
    if(!g||g.count<2)return [];
    const artists=[...g.artists].sort((a,b)=>b[1]-a[1]).map(([a])=>a);
    return [{id,ru,en,artists,share:g.weight/total}];
  }).sort((a,b)=>b.share-a.share);
}
function selectedStyle(data:AppData,tags:WaveTags){
  return tags.style?waveStyles(data).find(s=>s.id===tags.style):undefined;
}

export function artistKey(name:string){
  return name.normalize('NFKC').trim().toLowerCase().split(/\s+(?:feat\.?|ft\.?|&)\s+|,\s+/i)[0].replace(/\s+/g,' ');
}
export function songKey(t:Pick<Track,'title'|'artist'>){
  const title=t.title.toLowerCase().normalize('NFKC')
    .replace(/[\[(](?:feat|ft|(?:\d{4} )?remaster|official|radio edit|explicit|original mix).*?[\])]|[-–—]\s*(?:\d{4} )?remaster.*$/gi,'')
    .replace(/[^\p{L}\p{N}]+/gu,'');
  return artistKey(t.artist)+'|'+title;
}
export function period(hour=new Date().getHours()){
  return hour<6?'Ночь':hour<12?'Утро':hour<18?'День':hour<23?'Вечер':'Ночь';
}
export function waveTarget(tags:WaveTags){
  return tags.vibe==='favorite'?0:tags.familiarity==='familiar'?.1:tags.familiarity==='discover'?.7:.4;
}

// Keep listening outcomes local and separate from provisional queue positions.
export function waveStart(data:AppData,t:Track){
  const key=songKey(t),artist=artistKey(t.artist);
  const known=knownRecordings(data);
  const fresh=!known.has(key);
  const newArtist=fresh&&![...known].some(k=>k.startsWith(artist+'|'));
  return [...(data.waveEvents??[]).slice(-29),{key,fresh,newArtist,outcome:'started' as const}];
}
function knownRecordings(data:AppData,library=archive(data)){
  const liked=new Set(data.likedIds);
  const keys=new Set(Object.keys(data.waveLast??{}));
  for(const t of library.values())if(data.stats.trackPlays[t.id]||liked.has(t.id)||data.recentIds.includes(t.id))keys.add(songKey(t));
  return keys;
}
export function waveOutcome(data:AppData,t:Track,patch:Partial<NonNullable<AppData['waveEvents']>[number]>){
  const events=data.waveEvents;
  if(!events?.length||events.at(-1)?.key!==songKey(t))return data;
  return {...data,waveEvents:[...events.slice(0,-1),{...events[events.length-1],...patch}]};
}
export function learn(data:AppData,track:Track,signal:2|4|-3):AppData{
  const scores={...data.waveScores};
  // Limit accumulated inertia so a change of taste can still affect the queue.
  const add=(key:string)=>{scores[key]=Math.max(-24,Math.min(48,(scores[key]??0)+signal))};
  add('song:'+songKey(track));add('artist:'+track.artist);add('track:'+track.id);
  for(const tag of trackTags(track))add('genre:'+tag);
  for(const key of [artistKey(track.artist),...trackTags(track)])add('time:'+period()+':'+key);
  const cooldown={...data.waveCooldown};
  if(signal>0)delete cooldown[artistKey(track.artist)];
  if(signal<0)cooldown[artistKey(track.artist)]=data.stats.totalPlays+5;
  return {...data,waveScores:scores,waveCooldown:cooldown};
}
export function played(last:AppData['waveLast'],track:Track,now=Date.now()){
  const fresh=Object.entries(last??{}).filter(([,at])=>now-at<14*86400000);
  return {...Object.fromEntries(fresh),[songKey(track)]:now};
}

const themes:[string,RegExp][]=[
  ['Хип-хоп',/hip.?hop|rap|trap|drill|рэп|хип.хоп/i],
  ['Гитары',/rock|punk|metal|grunge|indie|alternative|рок|панк/i],
  ['Электроника',/electro|house|edm|dance|techno|phonk|synth|электро/i],
  ['Тихая волна',/ambient|lo.?fi|chill|acoustic|piano|classical|инструмент/i],
  ['Соул и джаз',/jazz|blues|soul|funk|r&b|джаз/i],
  ['Поп',/pop|поп/i],
];
function theme(t:Track){
  const tags=trackTags(t).join(' ');
  return themes.find(([,re])=>re.test(tags))?.[0] || tags || '';
}
function archive(data:AppData){
  const map=new Map([...data.tracks,...(data.recentTracks??[])].map(t=>[t.id,t]));
  for(const [id,m] of Object.entries(data.stats.trackMeta??{})){
    if(!map.has(id)&&data.stats.trackPlays[id])map.set(id,{...m,id,source:'soundcloud',duration:0,addedAt:0});
  }
  return map;
}
export function tasteClusters(data:AppData){
  const tracks=[...archive(data).values()].filter(t=>!data.settings?.hiddenWave?.[songKey(t)]);
  const known=new Map<string,string>();
  for(const t of tracks)if(theme(t))known.set(artistKey(t.artist),theme(t));
  const base=(t:Track)=>theme(t)||known.get(artistKey(t.artist))||'artist:'+artistKey(t.artist);
  const likes=new Set(data.likedIds);
  const groups=new Map<string,Track[]>();
  for(const t of tracks){
    const id=base(t);
    if(!groups.has(id))groups.set(id,[]);
    groups.get(id)!.push(t);
  }
  // Split a broad genre into artist circles only when there are too few themes.
  const split=new Map<string,string>();
  while(groups.size<3){
    const group=[...groups].filter(([,ts])=>new Set(ts.map(t=>artistKey(t.artist))).size>1).sort((a,b)=>b[1].length-a[1].length)[0];
    if(!group)break;
    const [key,ts]=group,artist=artistKey(ts[0].artist),id=key+'|'+artist;
    split.set(id,id);
    groups.set(id,ts.filter(t=>artistKey(t.artist)===artist));
    groups.set(key,ts.filter(t=>artistKey(t.artist)!==artist));
  }
  const score=(t:Track)=>1+(likes.has(t.id)?5:0)+Math.log2(1+(data.stats.trackPlays[t.id]??0));
  const ranked=[...groups].map(([id,items])=>({id,items,weight:items.reduce((sum,t)=>sum+score(t),0)})).sort((a,b)=>b.weight-a.weight);
  const primary=new Set(ranked.slice(0,ranked.length>5?4:5).map(g=>g.id));
  const rest=ranked.filter(g=>!primary.has(g.id));
  const display=ranked.filter(g=>primary.has(g.id));
  if(rest.length)display.push({id:'other',items:rest.flatMap(g=>g.items),weight:rest.reduce((n,g)=>n+g.weight,0)});
  const total=display.reduce((n,g)=>n+g.weight,0)||1;
  let cumulative=0;
  const shades=display.map(({id,items,weight})=>{
    const start=Math.round(100*cumulative/total);
    cumulative+=weight;
    const label=id==='other'?'Другие направления':id.startsWith('artist:')||id.includes('|')?'Вокруг '+items[0].artist:id;
    return {id,label,items,percent:Math.round(100*cumulative/total)-start};
  });
  function classify(t:Track){
    const linked=t.relatedTo&&!theme(t)?artistKey(t.relatedTo):artistKey(t.artist);
    const key=theme(t)||known.get(artistKey(t.artist))||known.get(linked)||'artist:'+linked;
    const id=split.get(key+'|'+linked)??key;
    return primary.has(id)?id:rest.length&&groups.has(id)?'other':id;
  }
  return {shades,classify};
}
export interface TasteProfile {
  artists: Array<{ name: string; weight: number }>;
  tags: Array<{ name: string; weight: number }>;
  seeds: Track[];
  scores: Map<string,number>;
}

// Лайки и плейлисты вычисляются из текущей библиотеки, чтобы отмена не оставляла лишних весов.
export function tasteProfile(data: AppData, boosts: Record<string, number> = {}): TasteProfile {
  const weights = new Map<string, number>();
  const tagWeights = new Map<string, number>();
  const seedMap = new Map<string, Track>();

  const entries=archive(data);
  const resolve=(id:string)=>entries.get(id);
  const labels=new Map<string,string>();
  const bump = (artist: string, amount: number) => {
    const key = artistKey(artist);
    if(!labels.has(key))labels.set(key,artist.trim());
    if (!key || !Number.isFinite(amount) || amount === 0) return;
    weights.set(key, (weights.get(key) ?? 0) + amount);
  };
  const bumpTags = (track: Track, amount: number) => {
    for (const tag of trackTags(track)) tagWeights.set(tag, (tagWeights.get(tag) ?? 0) + amount);
  };
  const addSeed = (track: Track) => {
    if (!seedMap.has(track.id)) seedMap.set(track.id, track);
  };

  for(const name of data.settings?.likedArtists??[])bump(name,5);
  for (const id of data.likedIds ?? []) {
    const track = resolve(id);
    if (!track) continue;
    bump(track.artist, 5);
    bumpTags(track, 3);
    addSeed(track);
  }

  // A bulk import is a weak prior. Count each recording once across all lists.
  const imported=new Set<string>(),counts=new Map<string,number>();
  for(const list of data.playlists??[])for(const id of list.trackIds){
    const t=resolve(id);
    if(!t||imported.has(songKey(t))||data.settings.hiddenWave?.[songKey(t)])continue;
    imported.add(songKey(t));
    const artist=artistKey(t.artist),n=counts.get(artist)??0;
    counts.set(artist,n+1);
    const weight=1.5*Math.pow(.6,n);
    bump(t.artist,weight);
    bumpTags(t,weight*.4);
  }
  for(const t of Object.values(data.settings?.hiddenWave??{}))bump(t.artist,-10);
  for (const [key,score] of Object.entries(data.waveScores ?? {})) {
    if (key.startsWith('artist:')) bump(key.slice(7), score);
    if (key.startsWith('genre:')) tagWeights.set(key.slice(6), (tagWeights.get(key.slice(6)) ?? 0) + score);
  }
  // Only confirmed listens count towards the short-term profile. Merely
  // opening a track and skipping it must not make it a discovery seed.
  for (const [index,track] of (data.recentTracks ?? []).entries()) {
    const signal=data.waveScores?.['track:'+track.id]??0;
    if(signal<0 || data.settings?.hiddenWave?.[songKey(track)])continue;
    if(index<20 && (signal>0 || data.stats.trackPlays[track.id]>=2)){
      const recency=3*Math.pow(.86,index);
      bump(track.artist,recency);
      bumpTags(track,recency*.7);
    }
    if (!weights.has(artistKey(track.artist))) bump(track.artist,.2);
    addSeed(track);
  }
  // Recover the taste signal of older profiles that predate waveScores.
  for(const [id,count] of Object.entries(data.stats.trackPlays)){
    const track=resolve(id);
    if(!track||count<2||data.waveScores?.['track:'+id]!==undefined||data.settings?.hiddenWave?.[songKey(track)])continue;
    const weight=Math.min(4,Math.log2(count));
    bump(track.artist,weight);
    bumpTags(track,weight);
  }
  if (!weights.size) for (const track of data.tracks) bump(track.artist,.05);
  // Отрицательные значения («Реже» / «Нет») уменьшают вес артиста,
  // а не отбрасываются: итог фильтруется по weight > 0 ниже.
  for (const [artist, boost] of Object.entries(boosts ?? {})) {
    if (Number.isFinite(boost) && boost !== 0) bump(artist, boost);
  }

  const artists = [...weights.entries()]
    .filter(([, weight]) => weight > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([name, weight]) => ({ name:labels.get(name)??name, weight }));
  const tags = [...tagWeights.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([name, weight]) => ({ name, weight }));
  const seeds = [...seedMap.values()].slice(0, 12);
  return { artists, tags, seeds, scores:weights };
}

function dedupeTracks(tracks: Track[]): Track[] {
  const records=new Map<string,Track>();
  const ids=new Set<string>();
  for(const track of tracks){
    const key=songKey(track),first=records.get(key);
    if(first){
      if((!first.genre&&track.genre)||(!first.relatedTo&&track.relatedTo))
        records.set(key,{...first,genre:first.genre||track.genre,relatedTo:first.relatedTo||track.relatedTo});
    }else if(!ids.has(track.id)){
      ids.add(track.id);
      records.set(key,track);
    }
  }
  return [...records.values()];
}

// Fetch metadata only. Recommendations must retain real IDs from a visible provider.
async function tauriPool(data:AppData,tags:WaveTags,profile:TasteProfile,seed:number,exclude:Set<string>){
  const sources=(window.lotusNative?['soundcloud','itunes','youtube','yandex','spotify'] as const:['itunes','soundcloud','youtube','yandex','spotify'] as const)
    .filter(p=>!data.settings.hiddenSources?.includes(p));
  if(!sources.length)return [];
  const style=selectedStyle(data,tags);
  const relatedArtists=style?.artists.map(name=>({name,weight:1}))??profile.artists;
  const available=relatedArtists.filter(a=>a.weight>0 &&
    (data.waveCooldown?.[artistKey(a.name)]??0)<=data.stats.totalPlays);
  const leaders=available.slice(0,2);
  const relatedStyles=new Set(profile.tags.filter(t=>t.weight>0).slice(0,3).map(t=>genreFamily(t.name)));
  const compatible=new Set(data.tracks.filter(t=>trackTags(t).some(g=>relatedStyles.has(genreFamily(g)))).map(t=>artistKey(t.artist)));
  const rest=shuffle(available.slice(2,24),seed).sort((a,b)=>Number(compatible.has(artistKey(b.name)))-Number(compatible.has(artistKey(a.name))));
  const names=[...leaders,...rest.slice(0,2)].map(a=>a.name);
  const genre=style?.en??profile.tags.find(t=>t.weight>0)?.name;
  const mood=VIBE_QUERY[tags.vibe];
  const discovery=[tags.language==='ru'?'русская':'',genre,mood||(!genre?'pop':'')].filter(Boolean).join(' ');
  // Bound both the number of active searches and the time to return partial results.
  const found:Track[]=[];
  const jobs=names.slice(0,2).map(name=>({name,parent:undefined as string|undefined,exact:true}));
  if(genre||mood||!names.length)jobs.push({name:discovery,parent:undefined,exact:false});
  const deadline=Date.now()+4800;
  async function find({name,parent,exact}:typeof jobs[number]){
    const seen=new Set<string>();
    for(const source of sources){
      const left=deadline-Date.now();
      if(left<=0||seen.size>=8)break;
      const controller=new AbortController();
      const timer=setTimeout(()=>controller.abort(),Math.min(1400,left));
      try{
        const {results}=await window.api.search(name,source,[source],controller.signal);
        if(controller.signal.aborted)continue;
        for(const t of results){
          const key=songKey(t);
          if(exclude.has(t.id)||seen.has(key)||data.settings.hiddenWave?.[key]||
            !sources.includes(t.source as typeof sources[number])||
            (exact&&artistKey(t.artist.replace(/ - Topic$/i,''))!==artistKey(name))||
            !matchesLanguage(t,tags.language)||(t.duration&&(t.duration<45||t.duration>=720))||
            (data.waveScores?.['song:'+key]??0)<=-6||unwantedVersion(t))continue;
          seen.add(key);
          found.push(parent?{...t,relatedTo:parent}:t);
          if(seen.size>=20)break;
        }
      }catch{ /* Continue with another enabled catalog. */ }
      finally{clearTimeout(timer)}
    }
  }
  async function neighbours(){
    if(!names.length||!window.api.getSimilarArtists)return;
    const similar=await window.api.getSimilarArtists(names).catch(()=>null);
    if(!similar||Date.now()>=deadline)return;
    const used=new Set(names.map(artistKey));
    const choices=similar.artists.filter(a=>{
      const key=artistKey(a);
      if(used.has(key)||(data.waveCooldown?.[key]??0)>data.stats.totalPlays)return false;
      used.add(key);
      return true;
    });
    const selected=[...choices.slice(0,2),...shuffle(choices.slice(2,24),seed).slice(0,6)];
    for(const name of selected)jobs.push({name,parent:similar.relatedTo?.[name],exact:true});
    if(!selected.length)for(const name of names.slice(2))jobs.push({name,parent:undefined,exact:true});
  }
  const lookup=neighbours();
  async function worker(){
    while(jobs.length)await find(jobs.shift()!);
    await lookup;
    while(jobs.length)await find(jobs.shift()!);
  }
  let alarm:ReturnType<typeof setTimeout>|undefined;
  try{
    await Promise.race([Promise.all(Array.from({length:5},worker)),
      new Promise<void>(resolve=>{alarm=setTimeout(resolve,4800)})]);
  }finally{clearTimeout(alarm)}
  return dedupeTracks(found);
}

function unwantedVersion(track:Track){
  return /remix|ремикс|sped[ -]?up|slowed|nightcore|bootleg|mashup/i.test(track.title);
}

/** Candidate metadata from enabled providers. */
export async function externalPool(data: AppData, tags: WaveTags, exclude: Set<string>, boosts: Record<string, number>, seed: number): Promise<Track[]> {
  const profile = tasteProfile(data, boosts);
  if(typeof window!=='undefined'&&('__TAURI_INTERNALS__' in window||!!window.lotusNative)){
    return (await tauriPool(data,tags,profile,seed,exclude)).filter(t=>!exclude.has(t.id));
  }
  const names = profile.artists.slice(0, 4).map((artist) => artist.name);
  if (!names.length) return [];

  const suffix = VIBE_QUERY[tags.vibe];
  const collected: Track[] = [];

  // Публичный API похожих артистов (Deezer, при необходимости Last.fm) живёт в main-процессе.
  try {
    const similar = await window.api.getSimilarArtists(names);
    collected.push(...(similar.tracks ?? []));
    if (collected.length<12 && similar.artists?.length) {
      const rotated = shuffle(similar.artists, seed).slice(0, 5);
      const queries = rotated.map((name) => `${name} ${suffix}`.trim());
      const responses = await Promise.allSettled(queries.map((query) => window.api.search(query, globalThis.window?.lotusNative?'soundcloud':'all')));
      for (const [i,response] of responses.entries()) {
        const name=rotated[i];
        if (response.status === 'fulfilled') collected.push(...response.value.results
          .filter(t=>artistKey(t.artist)===artistKey(name))
          .map(t=>({...t,relatedTo:similar.relatedTo?.[name]??t.relatedTo})));
      }
    }
  } catch {
    // сеть/API недоступны — ниже остаётся запасной путь через поиск
  }

  if (!collected.length) {
    const queries = [
      ...names.slice(0, 3).map((name) => `radio ${name} ${suffix}`.trim()),
      ...profile.tags.slice(0, 2).map((tag) => `${tag.name} mix ${suffix}`.trim()),
    ];
    const responses = await Promise.allSettled(queries.map((query) => window.api.search(query, globalThis.window?.lotusNative?'soundcloud':'all')));
    for (const response of responses) {
      if (response.status === 'fulfilled') collected.push(...response.value.results);
    }
  }

  const seen = new Set<string>();
  return shuffle(dedupeTracks(collected), seed + 17).filter((track) => {
    if (exclude.has(track.id) || seen.has(track.id) || !matchesLanguage(track, tags.language)) return false;
    seen.add(track.id);
    return true;
  });
}

/** 20% — непрослушанные треки любимых артистов, 10% — лайки и плейлисты. */
export function knownPool(data: AppData, tags: WaveTags, exclude: Set<string>, boosts: Record<string, number>, seed: number): { unheard: Track[]; personal: Track[] } {
  const profile = tasteProfile(data, boosts);
  const names = new Set(profile.artists.map((artist) => artist.name));
  const recent = new Set(data.recentIds ?? []);
  const liked = new Set(data.likedIds ?? []);

  const tracks = dedupeTracks(data.tracks ?? []);
  const librarySeen = new Set<string>();
  const byFavorite = tracks.filter((track) => {
    librarySeen.add(track.id);
    return names.has(track.artist) && !liked.has(track.id) && !recent.has(track.id) && !exclude.has(track.id) && matchesLanguage(track, tags.language);
  });

  const personalIds = [...liked, ...(data.playlists ?? []).flatMap((playlist) => playlist.trackIds)];
  const personal = dedupeTracks(personalIds.map((id) => tracks.find((track) => track.id === id)).filter((track): track is Track => Boolean(track)))
    .filter((track) => !exclude.has(track.id) && matchesLanguage(track, tags.language));

  return {
    unheard: shuffle(byFavorite, seed + 101),
    personal: shuffle(personal, seed + 202),
  };
}

/** Чередует артистов по кругу, чтобы лента не залипала на одном исполнителе. */
function interleaveByArtist(tracks: Track[]): Track[] {
  const groups = new Map<string, Track[]>();
  for (const track of tracks) {
    const key = artistKey(track.artist);
    const list = groups.get(key) ?? [];
    if (!list.some((item) => item.id === track.id)) list.push(track);
    groups.set(key, list);
  }
  const lists = [...groups.values()];
  const result: Track[] = [];
  for (let round = 0; round < 8; round += 1) {
    for (const list of lists) {
      const track = list[round];
      if (track) result.push(track);
    }
  }
  return result;
}

/** Уже есть в медиатеке: тот же трек того же артиста. */
function isKnownRelease(track: Track, library: Track[]): boolean {
  const title = track.title.trim().toLowerCase();
  const artist = artistKey(track.artist);
  return library.some((item) => item.title.trim().toLowerCase() === title && artistKey(item.artist) === artist);
}

/** Запрет на два одинаковых артиста подряд. */
function avoidConsecutiveArtists(tracks: Track[]): Track[] {
  const result = [...tracks];
  for (let index = 1; index < result.length; index += 1) {
    const current = artistKey(result[index]!.artist);
    const previous = artistKey(result[index - 1]!.artist);
    if (!current || current !== previous) continue;
    const swap = result.findIndex((track, position) => position > index && artistKey(track.artist) !== current);
    if (swap < 0) break;
    [result[index], result[swap]] = [result[swap]!, result[index]!];
  }
  return result;
}

type ChartTrack = Track & {points:number;markets:number;bestRank:number};
const chartNote=new WeakMap<Track,number>();
export function waveMarkets(track:Track){return chartNote.get(track)}
// Keep market stats separate from saved tracks. Re-score them against the current
// taste on every queue refill, including after a skip or a change of mood.
let charts:ChartTrack[]=[];
let refreshed=0, retryAt=0, refreshing:Promise<void>|undefined;
function chartPool(data:AppData,tags:WaveTags):ChartTrack[]{
  if(typeof window==='undefined'||!('__TAURI_INTERNALS__' in window)||!window.api.trends||
     data.settings.hiddenSources?.includes('itunes')||['favorite','underground'].includes(tags.vibe))return [];
  const now=Date.now();
  if(!refreshing&&now>=retryAt){
    retryAt=now+5*60_000;
    refreshing=window.api.trends('global').then(list=>{
      const valid=list.filter((t):t is ChartTrack=>'points' in t&&typeof t.points==='number'&&t.points>0);
      if(!valid.length)return;
      charts=valid;
      refreshed=Date.now();
      retryAt=refreshed+(valid.length<150?15:120)*60_000;
      window.dispatchEvent?.(new Event('lotus-charts-ready'));
    }).catch(()=>{}).finally(()=>{refreshing=undefined});
  }
  return now-refreshed<12*3600_000?charts:[];
}

function genreFamily(tag:string){
  const key=tag.toLowerCase().trim();
  if(/holiday|christmas|рождеств|новогод|саундтрек|soundtrack/.test(key))return key;
  if(/hip.?hop|hiphop|rap|trap|drill|рэп|хип.?хоп/.test(key))return 'hip hop';
  if(/rock|punk|metal|grunge|alternative|indie rock|рок|панк/.test(key))return 'rock';
  if(/electro|house|edm|dance|techno|phonk|synth|drum.?bass|dubstep|trance|электро|фонк/.test(key))return 'electronic';
  if(/r&b|rnb|soul|соул/.test(key))return 'r&b';
  if(/^(pop|поп|поп-музыка)$/.test(key))return 'pop';
  return key;
}

export function personalCharts(data:AppData,profile:TasteProfile,external:Track[],rows:ChartTrack[]){
  if(!rows.length)return [];
  const styles=new Map<string,number>(), related=new Map<string,string>();
  const addStyle=(tag:string,n:number)=>{
    const family=genreFamily(tag);
    if(family&&family!=='music')styles.set(family,(styles.get(family)??0)+n);
  };
  for(const item of profile.tags)addStyle(item.name,item.weight);
  for(const track of external){
    if(track.relatedTo)related.set(artistKey(track.artist),track.relatedTo);
    // Older libraries may have artist names but no genre metadata.
    if(track.genre&&(profile.scores.get(artistKey(track.artist))??0)>=2){
      for(const tag of trackTags(track))if(!styles.has(genreFamily(tag)))addStyle(tag,2);
    }
  }
  const recent=new Set((data.recentTracks??[]).slice(0,10)
    .filter(t=>(data.waveScores?.['track:'+t.id]??0)>0).map(t=>artistKey(t.artist)));
  const ranked=rows.flatMap(row=>{
    const author=artistKey(row.artist),parent=related.get(author);
    const direct=profile.scores.get(author)??0;
    const indirect=parent?(profile.scores.get(artistKey(parent))??0):0;
    const style=styles.get(genreFamily(row.genre??''))??0;
    // A hit outside the listener's interests cannot buy its way into the queue.
    if(direct<0||style<0||direct<1&&indirect<2&&style<1)return [];
    if(data.settings.hiddenWave?.[songKey(row)]||(data.waveScores?.['track:'+row.id]??0)<0)return [];
    const fit=Math.min(12,direct*2)+Math.min(7,indirect)+Math.min(6,style)
      +(recent.has(author)||parent&&recent.has(artistKey(parent))?3:0);
    const reach=Math.log2(1+row.points/100)*1.5+Math.log2(1+row.markets)*.6+(101-row.bestRank)/50;
    return [{row,parent,score:fit+reach}];
  }).sort((a,b)=>b.score-a.score);
  const counts=new Map<string,number>();
  return ranked.filter(({row})=>{
    const key=artistKey(row.artist),n=counts.get(key)??0;
    counts.set(key,n+1);
    return n<3;
  }).slice(0,50);
}

export interface Direction { focus?:Track; avoid?:Track; reserved?:Track[] }
export function instantWave(data:AppData,tags:WaveTags,history:Track[],direction:Direction,seeds:Track[]=[]){
  const key=poolKey(data,tags,data.settings.tasteBoosts);
  const pool=(poolCache.get(key)?.until??0)>Date.now()?recentPool.get(key)??[]:[];
  return rankWave(data,tags,history.slice(-300).map(t=>t.id),data.settings.tasteBoosts,newWaveSeed(),history,pool,direction,3,seeds,chartPool(data,tags));
}
const recentPool=new Map<string,Track[]>();
function poolKey(data:AppData,tags:WaveTags,boosts:Record<string,number>){
  const profile=tasteProfile(data,boosts);
  return JSON.stringify([tags,selectedStyle(data,tags)?.artists.slice(0,4),data.settings.hiddenSources,profile.artists.slice(0,4).map(a=>a.name),profile.tags.find(t=>t.weight>0)?.name]);
}
const poolCache=new Map<string,{until:number;promise:Promise<Track[]>;pending:boolean}>();
function candidates(data:AppData,tags:WaveTags,boosts:Record<string,number>,seed:number,exclude=new Set<string>()){ 
  const key=poolKey(data,tags,boosts);
  const cached=poolCache.get(key);
  if(cached&&cached.until>Date.now()&&(!exclude.size||cached.pending))return cached.promise;
  if(poolCache.size>=8){
    const oldest=poolCache.keys().next().value!;
    poolCache.delete(oldest);
    recentPool.delete(oldest);
  }
  const promise=externalPool(data,tags,exclude,boosts,seed);
  poolCache.set(key,{promise,until:Date.now()+180000,pending:true});
  void promise.then(list=>{
    const item=poolCache.get(key);
    if(item?.promise!==promise)return;
    item.pending=false;
    if(list.length)recentPool.set(key,list);
    else {recentPool.delete(key);item.until=Date.now()+30000;}
  },()=>poolCache.delete(key));
  return promise;
}
export function rankWave(data:AppData,tags:WaveTags,excludeIds:string[],boosts:Record<string,number>,seed:number,history:Track[],external:Track[],direction:Direction={},limit=3,seeds:Track[]=[],chart:ChartTrack[]=[]){
  const profile=tasteProfile(data,boosts);
  const weights=profile.scores;
  const genres=new Map(profile.tags.map(g=>[g.name,g.weight]));
  // Compare broad style families across providers, then refine with the
  // current session, explicit seeds and individual recording feedback.
  const families=new Map<string,number>();
  for(const {name,weight} of profile.tags){
    const family=genreFamily(name);
    families.set(family,(families.get(family)??0)+weight);
  }
  const selected=seeds.length?undefined:selectedStyle(data,tags);
  const representatives=new Set(selected?.artists.map(artistKey));
  const styles=(t:Track)=>[...new Set(trackTags(t).map(genreFamily))];
  const session=new Map<string,number>();
  const reserved=direction.reserved??[];
  const queued=[...history,...reserved];
  const contextTracks=history.length?history.slice(-6).reverse():(data.recentTracks??[])
    .filter(t=>(data.waveScores?.['track:'+t.id]??0)>0).slice(0,6);
  for(const [i,t] of contextTracks.entries()){
    if((data.waveScores?.['track:'+t.id]??0)<0 || data.settings.hiddenWave?.[songKey(t)])continue;
    for(const style of styles(t))session.set(style,(session.get(style)??0)+3*Math.pow(.65,i));
  }
  const seedStyles=new Set(seeds.flatMap(styles));
  const seedArtists=new Set(seeds.map(t=>artistKey(t.artist)));
  const liked=new Set(data.likedIds);
  const likeOrder=new Map(data.likedIds.map((id,i)=>[id,i]));
  const library=archive(data);
  const feedback=new Map<string,number>();
  for(const t of library.values()){
    const n=data.waveScores?.['track:'+t.id];
    if(n!==undefined)feedback.set(songKey(t),n);
  }
  const seen=new Set([...queued.slice(-300),...seeds].map(songKey)), ids=new Set([...excludeIds,...reserved.map(t=>t.id),...seeds.map(t=>t.id)]);
  // Apply recent exclusions before genre fit, artist spacing and mix quotas.
  const recentKeys=new Set(Object.entries(data.waveLast??{})
    .sort((a,b)=>b[1]-a[1]).slice(0,300).map(([key])=>key));
  const familiar=knownRecordings(data,library);
  const knownArtists=new Set([...familiar].map(key=>key.split('|')[0]));
  for(const t of reserved)knownArtists.add(artistKey(t.artist));
  const novelty=[...(data.waveEvents??[]).map(e=>e.fresh),...reserved.map(t=>!familiar.has(songKey(t)))].slice(-29);
  const before=(data.recentTracks??[]).filter(t=>!seen.has(songKey(t))).slice(0,5).reverse();
  const last=[...before,...queued].slice(-5);
  const {classify}=tasteClusters(data);
  const focus=direction.focus&&classify(direction.focus),avoid=direction.avoid&&classify(direction.avoid);
  const remote=new Set(external.map(songKey));
  const random=rng(seed),now=Date.now(),time='time:'+period()+':';
  const levels=data.settings?.shadeLevels??{};
  const hidden=data.settings?.hiddenWave??{};
  const banned=new Set(Object.entries(boosts).filter(([,v])=>v<=-8).map(([a])=>artistKey(a)));
  const target=['drive','energy'].includes(tags.vibe)?2:['night','relax','melancholy'].includes(tags.vibe)?0:1;
  const hits=['favorite','underground'].includes(tags.vibe)||data.settings?.hiddenSources?.includes('itunes')
    ?[]:personalCharts(data,profile,external,chart.filter(t=>matchesLanguage(t,tags.language)&&
       !banned.has(artistKey(t.artist))&&!seen.has(songKey(t))&&!ids.has(t.id)));
  const trending=new Map(hits.map(hit=>[songKey(hit.row),hit]));
  const additions=hits.map(({row,parent})=>{
    const {points,markets,bestRank,...track}=row;
    return parent?{...track,relatedTo:parent}:track;
  });
  const fromChart=new Set(additions);
  const playable=[...data.tracks,...external,...(data.recentTracks??[]),...additions];
  const hiddenSources=new Set(data.settings?.hiddenSources??[]);
  const pool=dedupeTracks(playable.filter(t=>!hiddenSources.has(t.source))).flatMap(track=>{
    const key=songKey(track),artist=artistKey(track.artist),shade=classify(track);
    const level=levels[shade]??1;
    if(!level||hidden[key]||ids.has(track.id)||seen.has(key)||banned.has(artist)||!matchesLanguage(track,tags.language)
      ||unwantedVersion(track)
      ||(data.waveCooldown?.[artist]??0)>data.stats.totalPlays)return [];
    const direct=selected&&styleOf(track)===selected.id;
    if(selected&&!direct&&(styleOf(track)||!(representatives.has(artist)||
      track.relatedTo&&representatives.has(artistKey(track.relatedTo)))))return [];
    const words=[track.genre,track.title,track.album].join(' ');
    const energy=/metal|hardcore|energy|drum.?bass|drive|dance|techno/i.test(words)?2:/relax|chill|ambient|piano|sleep|lofi|sad|acoustic/i.test(words)?0:1;
    const age=(now-(data.waveLast?.[key]??0))/86400000;
    const affinity=weights.get(artist)??0;
    const related=track.relatedTo?(weights.get(artistKey(track.relatedTo))??0):0;
    const response=data.waveScores?.['song:'+key]??data.waveScores?.['track:'+track.id]??feedback.get(key)??0;
    if(response<=-6)return [];
    const trackWeight=Math.max(-8,Math.min(6,response));
    const groups=styles(track);
    const familyFit=groups.reduce((n,k)=>n+(families.get(k)??0),0);
    const continuity=Math.min(6,groups.reduce((n,k)=>n+(session.get(k)??0),0));
    const seeded=seedArtists.has(artist)||!!track.relatedTo&&seedArtists.has(artistKey(track.relatedTo))||groups.some(k=>seedStyles.has(k));
    const matched=!!selected||seeded||affinity>=1||related>=1||familyFit>0||continuity>=2;
    const styleFit=Math.sign(familyFit)*Math.min(7,Math.log2(1+Math.abs(familyFit))*2);
    const genre=trackTags(track).reduce((n,k)=>n+(genres.get(k)??0),0);
    const context=[artist,...trackTags(track)].reduce((n,k)=>n+(data.waveScores?.[time+k]??0),0);
    const hit=trending.get(key);
    const bucket=liked.has(track.id)?'anchor':familiar.has(key)||data.stats.trackPlays[track.id]?'archive':
      fromChart.has(track)?'chart':affinity>=2?'catalog':remote.has(key)?'similar':'local';
    const score=(direct?8:0)+Math.min(8,(hit?.score??0)*.35)+styleFit+continuity+(seeded?15:0)+trackWeight+Math.min(10,affinity)+Math.min(7,related*.6)+(tags.vibe==='favorite'&&liked.has(track.id)?10:0)+Math.max(-8,Math.min(8,genre))+Math.max(-6,Math.min(6,context))
      +Math.log2(level)*8+(shade===focus?35:0)-(shade===avoid?60:0)
      -Math.abs(energy-target)*4 + random()*4
      +(bucket==='anchor'? 4*(1-(likeOrder.get(track.id)??0)/liked.size):0)
      -(age<7?60:age<14?25:0);
    return [{track,artist,bucket,novel:!familiar.has(key),score,shade,age,chartScore:hit?.score??0,recent:recentKeys.has(key),matched,response,markets:hit?.row.markets}];
  }).sort((a,b)=>b.score-a.score);
  const result:Track[]=[];
  while(result.length<limit){
    const pos=(queued.length+result.length)%10;
    const chartSlot=pos===3||pos===7;
    const want=tags.vibe==='favorite'||pos===6?'anchor':pos===2||pos===8?'catalog':chartSlot?'chart':'similar';
    // Prefer five intervening artists. A small library can still supply distinct recordings.
    const available=pool.filter(x=>x.bucket!=='chart'||chartSlot&&x.age>=14);
    if(!available.length)break;
    // A discovery quota should never force an unrelated song or a recent skip.
    const positive=available.filter(x=>x.response>=0);
    const candidates=positive.length?positive:available;
    const unseen=candidates.filter(x=>!x.recent);
    // When offline or out of new songs, rotate oldest first across sessions.
    const eligible=unseen.length ? unseen : candidates.slice().sort((a,b)=>b.age-a.age).slice(0,1);
    const relevant=eligible.filter(x=>x.matched);
    const shortlist=relevant.length && tags.familiarity!=='discover' && !focus && !avoid ? relevant : eligible;
    let allowed=shortlist;
    for(let gap=5;gap>0;gap--){
      const blocked=new Set(last.slice(-gap).map(t=>artistKey(t.artist)));
      const spaced=shortlist.filter(x=>!blocked.has(x.artist));
      if(spaced.length){allowed=spaced;break}
      // A one-artist shortlist should not monopolize an offline library.
      // Keep unrelated remote suggestions out of the fallback.
      if(shortlist!==eligible){
        const local=eligible.filter(x=>!blocked.has(x.artist)&&!remote.has(songKey(x.track))&&x.bucket!=='chart');
        if(local.length){allowed=local;break}
      }
    }
    const preferred=allowed.filter(x=>x.shade!==avoid&&(!focus||x.shade===focus));
    const valid=preferred.length?preferred:allowed;
    const mix=valid;
    // Use a rolling discovery budget. Keep chart and artist spacing constraints.
    const target=waveTarget(tags);
    const needNew=!novelty.length&&target===.4?random()<target:
      Math.round(target*(novelty.length+1))>novelty.filter(Boolean).length;
    const relevantMix=mix.filter(x=>x.matched);
    const base=relevantMix.length?relevantMix:mix;
    const preferredMix=base.filter(x=>x.novel===needNew);
    const compatible=preferredMix.length?preferredMix:base;
    const fresh=compatible.filter(x=>x.age>=14);
    const picks=fresh.length?fresh:compatible;
    const bestHit=want==='chart'?picks.filter(x=>x.bucket==='chart')
      .sort((a,b)=>b.chartScore-a.chartScore)[0]:undefined;
    const slot=picks.filter(x=>x.bucket===want);
    const discoveries=needNew&&target>=.4&&!focus&&!seeds.length&&want!=='chart'
      ?picks.filter(x=>x.novel&&x.matched&&!knownArtists.has(x.artist)&&x.score>=picks[0]!.score-16):[];
    const options=discoveries.length&&random()<target?discoveries:slot.length?slot:picks;
    // Vary close contenders, leaving a clear winner and oldest-first rotation intact.
    const top=options[0]!;
    const close=options.slice(0,5).filter(x=>top.score-x.score<=6);
    const chosen=bestHit??close[Math.floor(random()*close.length)]!;
    knownArtists.add(chosen.artist);
    novelty.push(chosen.novel);
    if(novelty.length>29)novelty.shift();
    const selected=chosen.markets?{...chosen.track}:chosen.track;
    if(chosen.markets)chartNote.set(selected,chosen.markets);
    result.push(selected); last.push(selected);
    pool.splice(pool.indexOf(chosen),1);
  }
  return result;
}

export async function buildWave(data:AppData,tags:WaveTags,excludeIds:string[],boosts:Record<string,number>={},seed=newWaveSeed(),history:Track[]=[],direction:Direction={},limit=3,seeds:Track[]=[]){
  chartPool(data,tags);
  const effective={...boosts};
  if(direction.avoid){
    const {classify}=tasteClusters(data);
    const shade=classify(direction.avoid);
    for(const t of archive(data).values())if(classify(t)===shade)effective[t.artist]=-10000;
  }
  if(direction.focus&&(boosts[direction.focus.artist]??0)>-8)effective[direction.focus.artist]=(effective[direction.focus.artist]??0)+25;
  const searchTags=seeds.length?{...tags,style:undefined}:tags;
  const external=await candidates(data,searchTags,effective,seed);
  const rank=(pool:Track[])=>rankWave(data,tags,excludeIds,boosts,seed,history,pool,direction,limit,seeds,chartPool(data,tags));
  const initial=rank(external);
  // A pool can be exhausted by hidden songs or duplicate recordings with different IDs.
  if(history.length<5||initial.length>=Math.min(4,limit))return initial;
  const blocked=new Set([...excludeIds,...history.map(t=>t.id),...(direction.reserved??[]).map(t=>t.id)]);
  const more=await candidates(data,searchTags,effective,seed^0x73a5,blocked);
  return rank([...external,...more]);
}

/** Подборки «Для вас» и «Свежие релизы» на главной — та же логика 70/20. */
export async function discoverShelves(
  data: AppData,
  tags: WaveTags,
  seed: number = newWaveSeed(),
): Promise<{ similar: Track[]; releases: Track[] }> {
  const profile = tasteProfile(data, data.settings?.tasteBoosts ?? {});
  if (!profile.artists.length){
    // Prepare a mood-based starting set for an empty library. No inferred taste yet.
    if(typeof window!=='undefined'&&('__TAURI_INTERNALS__' in window||!!window.lotusNative)){
      const starters=await candidates(data,tags,data.settings.tasteBoosts??{},seed);
      return {similar:rankWave(data,tags,[],{},seed,[],starters,{},8),releases:[]};
    }
    return {similar:[],releases:[]};
  }

  chartPool(data,tags);
  const exclude = new Set(data.recentIds ?? []);
  const known = knownPool(data, tags, exclude, data.settings?.tasteBoosts ?? {}, seed);
  const external = (await candidates(data,tags,data.settings?.tasteBoosts??{},seed)).filter(t=>!exclude.has(t.id));

  const similar = typeof window!=='undefined'&&('__TAURI_INTERNALS__' in window||!!window.lotusNative)
    ?rankWave(data,tags,[...exclude],data.settings.tasteBoosts??{},seed,[],external,{},8,[],chartPool(data,tags))
    :avoidConsecutiveArtists(external.slice(0,8));

  // Настоящие свежие релизы всех топовых артистов (iTunes), а не старые треки из медиатеки.
  let releases: Track[] = [];
  try {
    releases = await window.api.getFreshReleases(profile.artists.slice(0, 6).map((artist) => artist.name));
  } catch {
    /* нет сети — ниже показываем честный запасной вариант */
  }
  // Убираем то, что уже есть в медиатеке, чтобы блок не выглядел дублем.
  const fresh = releases.filter((track) => !isKnownRelease(track, data.tracks));
  if (fresh.length >= 4) releases = fresh;
  if (!releases.length) releases = known.unheard;
  return { similar, releases: interleaveByArtist(releases).slice(0, 10) };
}
