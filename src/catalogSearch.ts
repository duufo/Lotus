import type {SearchResponse, SourceFilter, Track, VibeApi} from './types';

type Provider = Exclude<SourceFilter,'all'>;
const providers:Provider[] = ['soundcloud','youtube','yandex','itunes','spotify'];
const clean = (s:string) => s.normalize('NFKC').toLowerCase().replace(/ё/g,'е')
  .replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const compact = (s:string) => s.replaceAll(' ','');
const versions = /(?:^| )(remix|ремикс|cover|кавер|karaoke|караоке|live|slowed|sped up|nightcore|instrumental|mashup|bootleg|reverb)(?= |$)/g;
const tags = (s:string) => [...s.matchAll(versions)].map(m=>m[1]);

// One edit or a swapped pair. Avoid fuzzy hits for short artist names.
function close(a:string,b:string) {
  if(a===b)return true;
  if(Math.min(a.length,b.length)<4||Math.abs(a.length-b.length)>1)return false;
  let i=0;
  while(a[i]===b[i])i++;
  if(a.length!==b.length)return a.length>b.length ? a.slice(i+1)===b.slice(i) : a.slice(i)===b.slice(i+1);
  return a.slice(i+1)===b.slice(i+1)||
    (a[i]===b[i+1]&&a[i+1]===b[i]&&a.slice(i+2)===b.slice(i+2));
}

const ru='йцукенгшщзхъфывапролджэячсмитьбю';
const en="qwertyuiop[]asdfghjkl;'zxcvbnm,.";
export function otherLayout(query:string){
  const q=query.toLowerCase();
  if(q.length<4||/[а-я]/.test(q)&&/[a-z]/.test(q)||!/[а-яa-z]/.test(q))return '';
  const [from,to]=/[а-я]/.test(q)?[ru,en]:[en,ru];
  return [...q].map(c=>to[from.indexOf(c)]??c).join('');
}

function scorer(query:string){
  const q=clean(query), words=q.split(' '), wanted=tags(q), joined=compact(q);
  return (track:Track)=>{
    const artist=clean(track.artist).replace(/ topic$/,'');
    let title=clean(track.title).replace(/ (official (music )?(video|audio)|lyrics?|visualizer)$/,'');
    if(artist&&title.startsWith(artist+' '))title=title.slice(artist.length+1);
    const all=artist+' '+title, tokens=all.split(' ');
    const edition=tags(title);
    const matches=words.map(w=>{
      if(tokens.includes(w))return 1;
      if(tokens.some(t=>t.startsWith(w)))return .82;
      return tokens.some(t=>close(w,t)) ? .75 : 0;
    });
    const coverage=matches.reduce<number>((a,b)=>a+b,0)/words.length;
    const exact=[title,artist,all,title+' '+artist].some(s=>s===q||compact(s)===joined);
    const score=coverage*100+(exact?95:all.includes(q)||title.includes(q)?36:0)
      + (title===q?12:0) + (track.source==='soundcloud'||track.source==='youtube'?5:0)
      - (edition.some(t=>!wanted.includes(t))?66:0) - (wanted.some(t=>!edition.includes(t))?58:0);
    return {score, strong:exact||coverage>=.8, key:artist+'|'+title};
  };
}

export function libraryMatches(query:string,tracks:Track[],source:SourceFilter,hidden:Track['source'][]=[]){
  const q=clean(query);
  if(!q)return [];
  const score=scorer(q);
  const words=q.split(' ');
  return tracks.filter(t=>{
    if((source!=='all'&&source!==t.source)||hidden.includes(t.source))return false;
    const value=clean(t.artist+' '+t.title);
    return words.every(w=>value.includes(w))||compact(value).includes(compact(q));
  }).map(track=>({track,score:score(track).score}))
    .sort((a,b)=>b.score-a.score).slice(0,20).map(row=>row.track);
}

export function rankCatalog(query:string,lists:Track[][],alternate='',preferred:Track[]=[]){
  const primary=scorer(query), fallback=alternate?scorer(alternate):undefined;
  const saved=new Set(preferred.map(t=>t.id));
  const rows=[preferred].concat(lists).flatMap(list=>list.map((track,index)=>{
    const original=primary(track), alt=fallback?.(track);
    const best=alt&&alt.score>original.score?alt:original;
    return {track,key:best.key,score:best.score+(saved.has(track.id)?18:0)-Math.min(index,25)*.65};
  })).sort((a,b)=>b.score-a.score);
  const ids=new Set<string>(),groups=new Map<string,Track[]>(),output:Track[]=[];
  for(const {track,key} of rows){
    if(ids.has(track.id))continue;
    ids.add(track.id);
    const group=groups.get(key)??[];
    const same=group.find(t=>t.duration>0&&track.duration>0&&Math.abs(t.duration-track.duration)<=4);
    if(same){
      const {versions,...item}=track;
      const variants=new Map([...(same.versions??[]),item,...(versions??[])].map(v=>[v.id,v]));
      variants.delete(same.id);
      same.versions=[...variants.values()].slice(0,12);
      same.album??=track.album;
      same.albumId??=track.albumId;
      same.releaseDate??=track.releaseDate;
      if(!same.artists?.length&&track.artists?.length)same.artists=track.artists;
      continue;
    }
    const card={...track};
    group.push(card);
    groups.set(key,group);
    output.push(card);
  }
  return output;
}

type Invoke = <T>(name:string,args?:Record<string,unknown>)=>Promise<T>;
export function createCatalogSearch(invoke:Invoke){
  let sequence=0, generation=0;
  // Metadata only. Share successful Spotify matches across queries and restarts.
  const spotifyKey='lotus.spotify.metadata.v1';
  let spotifyRows:Track[]=[];
  try{
    const rows:Track[]=JSON.parse(localStorage.getItem(spotifyKey)??'[]');
    spotifyRows=rows.filter(t=>t?.source==='spotify'&&typeof t.title==='string'&&
      typeof t.artist==='string'&&typeof t.id==='string').slice(0,400);
  }catch{ /* Storage may be disabled. */ }
  function rememberSpotify(list:Track[]){
    const updated=new Map<string,Track>();
    for(const t of [...list,...spotifyRows]){
      if(t.source==='spotify'&&!updated.has(t.id))updated.set(t.id,t);
    }
    spotifyRows=[...updated.values()].slice(0,400);
    try{localStorage.setItem(spotifyKey,JSON.stringify(spotifyRows))}catch{ /* keep session cache */ }
  }
  const cache=new Map<string,{until:number;list:Track[]}>();
  async function lookup(query:string,source:Provider,signal?:AbortSignal,services?:Provider[]):Promise<SearchResponse>{
    signal?.throwIfAborted();
    const key=source+'|'+query.toLowerCase();
    const cached=cache.get(key);
    if(cached&&cached.until>Date.now())return {results:cached.list,errors:{}};
    const requestId=++sequence, route=generation;
    const cancel=()=>{void invoke('cancel_search',{requestId}).catch(()=>{})};
    signal?.addEventListener('abort',cancel,{once:true});
    try{
      const {results,errors={}}=await invoke<SearchResponse>('search',{query,source,requestId,services});
      signal?.throwIfAborted();
      if(route===generation&&results.length&&!Object.keys(errors).length){
        cache.delete(key);
        if(cache.size>=160)cache.delete(cache.keys().next().value!);
        if(source==='spotify')rememberSpotify(results);
        cache.set(key,{until:Date.now()+(source==='spotify'?3600000:300000),list:results});
      }
      return {results,errors};
    }finally{signal?.removeEventListener('abort',cancel)}
  }
  const search:VibeApi['search']=async (raw,source,services,signal,partial,preferred=[])=>{
    const query=raw.trim().replace(/\s+/g,' ');
    const enabled=providers.filter(p=>(source==='all'||p===source)&&(!services||services.includes(p)));
    const batches:Track[][]=[],errors:SearchResponse['errors']={};
    if(!query||!enabled.length)return {results:preferred,errors};
    const savedSpotify=enabled.includes('spotify')?libraryMatches(query,spotifyRows,'spotify'):[];
    if(savedSpotify.length&&partial)partial({results:rankCatalog(query,[savedSpotify],'',preferred),errors:{}});
    let alternate='';
    const snapshot=()=>({results:rankCatalog(query,batches,alternate,preferred),errors:{...errors}});
    async function run(q:string,p:Provider,i:number){
      try{
        // Let local matches and faster catalogs appear while the user is still typing.
        if(p==='spotify'&&source==='all'&&partial&&signal){
          await new Promise<void>(resolve=>{
            const done=()=>{clearTimeout(timer);signal.removeEventListener('abort',done);resolve()};
            const timer=setTimeout(done,450);
            signal.addEventListener('abort',done,{once:true});
          });
          signal.throwIfAborted();
        }
        const response=await lookup(q,p,signal,source==='all'?[p]:services??providers);
        signal?.throwIfAborted();
        if(q===query)Object.assign(errors,response.errors);
        batches[i]=response.results;
      }catch(error){
        signal?.throwIfAborted();
        if(q===query)errors[p]=String(error);
        return;
      }
      if(batches[i].length&&partial)partial(snapshot());
    }
    await Promise.all(enabled.map((p,i)=>run(query,p,i)));
    if(errors.spotify&&savedSpotify.length)batches.unshift(savedSpotify);
    // Only try a second layout for an interactive miss, never for background radio queries.
    const relevance=scorer(query);
    if(partial&&!preferred.length&&!savedSpotify.length&&!batches.flat().some(t=>relevance(t).strong)){
      alternate=otherLayout(query);
      if(alternate)await Promise.all(enabled.filter(p=>!errors[p]).slice(0,2)
        .map((p,i)=>run(alternate,p,enabled.length+1+i)));
    }
    signal?.throwIfAborted();
    return snapshot();
  };
  return {search,clear(){generation++;cache.clear();spotifyRows=[];
    try{localStorage.removeItem(spotifyKey)}catch{ /* storage disabled */ }}};
}
