import {trackPress} from '../mobile/trackPress';
import {artistKey,artistTracks} from '../components/ArtistActions';
import {ChevronRight,ListMusic} from '../components/lucide';
import {playIntent} from '../hooks/playIntent';
import { useMediaMenu } from '../components/MediaMenu';
import { SectionTitle, FeaturePanel } from '../components/beta-ui/Presentation'
import {RubberSegment} from '../components/beta-ui/RubberSegment'
import {WindowRows} from '../mobile/WindowRows';
import {Jewel,press} from '../press/Press';

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { AppData, Track } from '../types';
import { TrackRow, type RowAction } from '../components/TrackRow';
import { TrackCover } from '../components/TrackCover';
import { ArtistAvatar } from '../components/ArtistAvatar';
import { PhoneIcon, GridIcon, ListIcon, DownloadIcon, HeartIcon, ImportIcon, PlayIcon, PlusIcon, ShuffleIcon, TrashIcon, EditIcon, QueueIcon, ChevronLeftIcon, SearchIcon } from '../components/icons';

type Props = {
  phone?:boolean;
  data: AppData;
  onPlayList: (tracks:Track[],index:number,origin?:string)=>void;
  onShufflePlay: (tracks:Track[])=>void;
  onQueue: (tracks:Track[])=>void;
  onRowAction: (action:RowAction,track:Track)=>void;
  onImport: ()=>void;
  onLocal?: (track:Track)=>void;
  onCreatePlaylist: ()=>void;
  onDeletePlaylist: (id:string)=>void;
  onRename: (id:string,name:string)=>void;
  currentId:string|null;
  isPlaying:boolean;
};
type Shelf = { id:string; name:string; hint:string; tracks:Track[]; cover?:string; custom?:boolean; artist?:boolean };
const tabs=['Все','Плейлисты','Альбомы','Исполнители'];
function count(n:number) {
  return n+' '+(n%100>=11 && n%100<=14?'треков':n%10===1?'трек':n%10>=2 && n%10<=4?'трека':'треков');
}
function Cover({item}:{item:Shelf}) {
  const first=item.tracks[0];
  if(press&&!item.artist)return <Jewel art={item.cover||first?.artwork} index={item.id==='likes'?0:item.id==='downloads'?1:item.name.length%6}>
    {item.id==='likes'?<HeartIcon size={21} filled/>:item.id==='downloads'?<DownloadIcon size={20}/>:null}
  </Jewel>;
  return <div className="collection-cover" data-kind={item.id==='likes'?'likes':undefined}>
    {item.id==='likes'?<HeartIcon size={56} filled/>:item.id==='downloads'?<DownloadIcon size={52}/>:
      item.artist?<ArtistAvatar name={item.name} size={136}/>:
      item.cover || first ? <TrackCover tilt="large" src={item.cover || first?.artwork || ''} alt={item.name} className="h-full w-full"/>:
      <span className="text-5xl font-black">{item.name.slice(0,1)}</span>}
  </div>;
}

export function LibraryView({phone:phoneRoot=false,data,onLocal,onImport,onPlayList,onShufflePlay,onQueue,onCreatePlaylist,onRename,onDeletePlaylist,onRowAction,currentId,isPlaying}:Props) {
  const openMenu = useMediaMenu();
  const screenRef=useRef<HTMLDivElement>(null);
  const shelfMenu = (event: React.MouseEvent<HTMLElement>, item: Shelf) => {
    if (item.artist) return;
    const album = item.id.startsWith('album:');
    openMenu?.(event, { kind: album ? 'album' : 'playlist', title: item.name, tracks: item.tracks,
      artwork: item.cover, artist: album ? item.hint : undefined });
  };
  const positions=useRef(new Map<string,number>());
  const [search,showSearch]=useState(false);
  const [grid,setGrid]=useState(()=>phoneRoot&&typeof localStorage!=='undefined'&&localStorage.getItem('lotus.library.layout')==='grid');
  const [tab,setTab]=useState(0);
  const [selected,select]=useState('');
  const [query,filter]=useState('');
  const [sort,order]=useState('');
  const [cached,setCached]=useState<string[]>([]);
  const [editing,edit]=useState(false);
  const [status,setStatus]=useState('');
  const [starting,startArtist]=useState('');
  const pending=useRef<AbortController|null>(null);
  useEffect(()=>()=>pending.current?.abort(),[]);
  async function listenArtist(name:string){
    pending.current?.abort();
    const controller=pending.current=new AbortController();
    startArtist(name);
    setStatus('');
    const enabled=(['soundcloud','youtube','yandex','itunes','spotify'] as const).filter(p=>!data.settings.hiddenSources?.includes(p));
    const local=artistTracks([...data.tracks,...(data.recentTracks??[])],name);
    try{
      const response=await window.api.search(name,'all',enabled,controller.signal);
      if(controller.signal.aborted)return;
      const tracks=artistTracks([...response.results,...local],name);
      if(tracks.length)onPlayList(tracks,0,name);
      else setStatus('Треки исполнителя не найдены');
    }catch{
      if(controller.signal.aborted)return;
      if(local.length)onPlayList(local,0,name);
      else setStatus('Не удалось загрузить треки исполнителя');
    }finally{if(!controller.signal.aborted)startArtist('')}
  }
  const likes=useMemo(()=>new Set(data.likedIds),[data.likedIds]);
  const [busy,setBusy]=useState(false);
  const all=useMemo(()=>[...new Map([...(data.recentTracks??[]),...data.tracks].map(t=>[t.id,t])).values()],[data.tracks,data.recentTracks]);
  useEffect(()=>{
    let live=true;
    const update = () => window.api.getCachedIds(all.map(t=>t.id)).then(ids=>{if(live)setCached(ids)}).catch(()=>{});
    void update();
    window.addEventListener('lotus-cache-updated', update);
    return ()=>{live=false; window.removeEventListener('lotus-cache-updated', update)};
  },[all]);
  const collections=useMemo(()=>{
  const byId=new Map(all.map(t=>[t.id,t]));
  const resolve=(ids:string[])=>ids.map(id=>{
    const meta=data.stats.trackMeta?.[id];
    return byId.get(id) ?? (meta ? {...meta,id,source:id.startsWith('ya:')?'yandex' as const:id.startsWith('sp:')?'spotify' as const:'soundcloud' as const,duration:0,addedAt:0}:null);
  }).filter((t):t is Track=>!!t);
  const offline=new Set([...cached,...(data.downloadedIds??[])]);
  const shelves:Shelf[]=[
    {id:'likes',name:'Любимые',hint:'Лайкнутые треки',tracks:resolve(data.likedIds)},
    {id:'downloads',name:'Скачанные',hint:'Кэш и локальное',tracks:all.filter(t=>offline.has(t.id))},
    ...data.playlists.map(p=>({id:p.id,name:p.name,cover:p.artwork,hint:p.source??'Мой плейлист',tracks:resolve(p.trackIds),custom:true})),
  ];
  const grouped=(artist:boolean)=>{
    const groups=new Map<string,Shelf>();
    for(const t of data.tracks){
      const name=artist?t.artist:t.album;
      if(!name)continue;
      const id=(artist?'artist:':'album:'+t.artist+':')+name;
      if(!groups.has(id))groups.set(id,{name,id,tracks:[],hint:artist?'Исполнитель':t.artist,artist});
      groups.get(id)!.tracks.push(t);
    }
    if(press&&artist){
      const liked=data.settings.likedArtists??[];
      const saved=data.settings.savedArtists??[];
      const unique=new Map([...groups.values()].map(item=>[artistKey(item.name),item]));
      for(const name of [...liked,...saved]){
        const key=artistKey(name);
        unique.set(key,{name,id:'artist:'+key,tracks:unique.get(key)?.tracks??[],
          hint:saved.includes(name)?'В медиатеке':'Любимый исполнитель',artist:true});
      }
      const rank=(item:Shelf)=>saved.includes(item.name)?0:liked.includes(item.name)?1:2;
      return [...unique.values()].sort((a,b)=>rank(a)-rank(b));
    }
    return [...groups.values()];
  };
  return tab===2?grouped(false):tab===3?grouped(true):shelves;
  },[all,tab,cached,data.tracks,data.stats.trackMeta,data.downloadedIds,data.likedIds,data.playlists,data.settings.likedArtists,data.settings.savedArtists]);
  const route=selected?'shelf:'+selected:'tab:'+tab;
  useLayoutEffect(()=>{
    const el=screenRef.current;
    if(!phoneRoot||!el)return;
    el.scrollTop=positions.current.get(route)??0;
    const save=()=>positions.current.set(route,el.scrollTop);
    el.addEventListener('scroll',save,{passive:true});
    const selectedTab=el.querySelector<HTMLElement>('.lotus-lib-switch [aria-pressed=true]');
    if(selectedTab)selectedTab.parentElement!.scrollLeft=Math.max(0,selectedTab.offsetLeft-el.clientWidth/2+selectedTab.offsetWidth/2);
    return ()=>el.removeEventListener('scroll',save);
  },[route,phoneRoot]);
  const active=collections.find(c=>c.id===selected);
  const open=(id:string)=>{select(id);showSearch(false);filter('');order('');edit(false);if(!busy)setStatus('')};
  const source=active?.tracks??data.tracks;
  const list=useMemo(()=>{
    const term=query.trim().toLowerCase();
    const rows=term?source.filter(t=>(t.title+' '+t.artist).toLowerCase().includes(term)):source;
    if(sort==='title'||sort==='artist')return [...rows].sort((a,b)=>a[sort].localeCompare(b[sort]));
    if(sort==='new')return [...rows].sort((a,b)=>b.addedAt-a.addedAt);
    return rows;
  },[source,query,sort]);

  // Keep the full playback order but mount only a viewport plus overscan.
  const rowsRef=useRef<HTMLDivElement>(null);
  const [windowRows,setWindowRows]=useState({start:0,count:60,stride:74});
  useLayoutEffect(()=>{
    const rows=rowsRef.current, screen=rows?.parentElement;
    if(!rows||!screen)return;
    let frame=0, lastStart=-1, lastCount=0, lastStride=0;
    const measure=()=>{
      frame=0;
      const row=rows.querySelector<HTMLElement>('.track-enter');
      if(!row)return;
      const stride=row.offsetHeight+parseFloat(getComputedStyle(row).marginBottom||'0');
      if(!stride)return;
      const count=Math.ceil(screen.clientHeight/stride)+20;
      const top=screen.getBoundingClientRect().top-rows.getBoundingClientRect().top;
      // Reuse the overscan until the viewport approaches either edge.
      const firstVisible=Math.floor(top/stride);
      const start=Math.max(0,Math.min(list.length-count,Math.floor((firstVisible-8)/5)*5));
      if(start===lastStart&&count===lastCount&&stride===lastStride)return;
      lastStart=start;lastCount=count;lastStride=stride;
      setWindowRows(old=>old.start===start&&old.count===count&&old.stride===stride?old:{start,count,stride});
    };
    measure();
    const observer=new ResizeObserver(measure);
    observer.observe(screen);observer.observe(rows);
    const first=rows.querySelector('.track-enter');
    if(first)observer.observe(first);
    const schedule=()=>{if(!frame)frame=requestAnimationFrame(measure)};
    screen.addEventListener('scroll',schedule,{passive:true});
    return ()=>{observer.disconnect();cancelAnimationFrame(frame);screen.removeEventListener('scroll',schedule)};
  },[tab,selected,list.length,query,sort,data.settings.density,data.settings.coverSize,grid,search]);
  const {count:visibleCount,stride}=windowRows;
  const start=Math.min(windowRows.start,Math.max(0,list.length-visibleCount));
  async function download(){
    setBusy(true);
    let ok=0;
    for (const [i,t] of list.entries()){
      setStatus('Загрузка '+(i+1)+' / '+list.length);
      try { if(await window.api.cacheTrack(t)){ok++;setCached(ids=>[...new Set([...ids,t.id])])} } catch { /* report failures in total */ }
    }
    setStatus('В кэше '+ok+' из '+list.length);setBusy(false);
  }
  const filters=<div className="ml-auto flex items-center gap-3 text-xs text-dim">
    <select value={sort} aria-label="Сортировка" onChange={e=>order(e.target.value)} className="rounded-full bg-panel px-3 py-2">
      <option value="">По порядку</option><option value="title">Название</option><option value="artist">Исполнитель</option><option value="new">Новые</option>
    </select>
    {(!phoneRoot||active)&&<label className="flex items-center gap-2 rounded-full bg-panel px-3 py-2"><SearchIcon size={15}/><input type="search" value={query} onChange={e=>filter(e.target.value)} placeholder="Найти" className="w-28 bg-transparent text-white outline-none"/></label>}
  </div>;
  const term=query.trim().toLowerCase();
  const visible=useMemo(()=>phoneRoot?collections.filter(c=>c.id!=='likes'&&c.id!=='downloads'&&(c.name+' '+c.hint).toLowerCase().includes(term)):collections,[collections,phoneRoot,term]);
  const recent=data.recentTracks?.slice(0,10)??[];
  const choices=(phoneRoot?[...tabs,'Треки']:tabs).map((name,i)=><button key={name} aria-pressed={i===tab} onClick={()=>{setTab(i);open('')}} className={'text-2xl font-extrabold tracking-tight '+(i===tab?'text-white':'text-dim hover:text-white')}>{name}</button>);
  return <div ref={screenRef} key={selected || 'tabs'} className="library-screen anim-fade h-full overflow-y-auto px-6 pb-44">
    {!active ? <>
      <RubberSegment as="nav" className="relative flex flex-wrap items-center gap-5">{press&&<strong className="press-lib-title"><SectionTitle text="Медиатека"/></strong>}
        {phoneRoot?<><strong className="lotus-lib-title">Медиатека</strong>
        <button data-independent className="lib-tool" aria-label="Поиск по медиатеке" aria-pressed={search} onClick={()=>{showSearch(!search);filter('')}}><SearchIcon size={20}/></button></>:choices}
        <button className="lib-tool" aria-label="Создать плейлист" onClick={onCreatePlaylist}><PlusIcon size={21}/></button>
        <button className="lib-tool" aria-label="Импорт по ссылке" onClick={onImport}>{phoneRoot?<DownloadIcon size={21}/>:<ImportIcon size={19}/>}</button>
        {onLocal&&<label className="lib-tool" aria-label="С телефона">{phoneRoot?<PhoneIcon size={19}/>:"С телефона"}<input type="file" hidden accept="audio/*" multiple onChange={async event=>{
          const input=event.currentTarget, files=Array.from(input.files??[]);input.value='';
          for(const [index,file] of files.entries()){
            setStatus('Импорт '+(index+1)+' / '+files.length);
            try{onLocal(await window.api.importAudio!(file))}
            catch{setStatus('Не удалось добавить '+file.name);return}
          }
          setStatus('Добавлено: '+files.length);
        }}/></label>}
      </RubberSegment>
      {phoneRoot&&<RubberSegment as="nav" className="lotus-lib-switch" aria-label="Разделы медиатеки">{choices}</RubberSegment>}
      {phoneRoot&&search&&<label className="library-find"><SearchIcon size={18}/><input autoFocus type="search" placeholder="Поиск по медиатеке" value={query} onChange={e=>filter(e.target.value)}/></label>}
      {phoneRoot&&tab<2&&!term&&<div className="library-fast">
        {collections.slice(0,2).map((item,i)=><button key={item.id} onClick={()=>open(item.id)}>
         {i?<DownloadIcon size={23}/>:<HeartIcon filled size={23}/>}<b>{item.name}</b><small>{count(item.tracks.length)}</small>
        </button>)}
      </div>}
      {phoneRoot&&!tab&&!term&&recent.length>0&&<>
        <h2 className="library-heading">Недавно слушали</h2>
        <div className="library-recent">{recent.map((track,i)=><button {...trackPress(track)} key={track.id+i} onClick={()=>onPlayList(recent,i,'Недавно слушали')}>
         <TrackCover thumbnail src={track.artwork} className="w-full aspect-square"/><b>{track.title}</b><small>{track.artist}</small>
        </button>)}</div>
      </>}
      {!tab&&status&&<p role="status">{status}</p>}
      {phoneRoot?tab!==4&&(visible.length>0||tab>0)&&<div className="library-heading">
        <h2>{tab<2?'Мои плейлисты':tabs[tab]}</h2>
        <button aria-label={grid?'Показать списком':'Показать сеткой'} onClick={()=>{setGrid(!grid);localStorage.setItem('lotus.library.layout',grid?'list':'grid')}}>
          {grid?<ListIcon size={19}/>:<GridIcon size={19}/>}
        </button>
      </div>:<button className="mb-4 mt-9 text-xl font-extrabold" onClick={()=>setTab(tab||1)}>{tabs[tab||1]} {tab===0&&<ChevronRight size={16} className="inline-block align-middle shrink-0"/>}</button>}
      {tab!==4&&visible.length>0&&<WindowRows layout={phoneRoot?(grid?'grid':'list'):'desktop'}
       length={phoneRoot&&!tab&&!term?Math.min(6,visible.length):visible.length}
       render={i=>{const item=visible[i];
        if(item.artist)return <div key={item.id} className="saved-artist">
          <button data-artist={item.name} title={item.name}><ArtistAvatar name={item.name} size={120}/><b>{item.name}</b><small>{item.hint}</small></button>
          <button disabled={starting===item.name} aria-label={'Слушать '+item.name} onClick={()=>void listenArtist(item.name)}>
            {starting===item.name?<i className="spin-slow"/>:<PlayIcon size={16}/>}Слушать
          </button>
        </div>;
        return <button onContextMenu={event => shelfMenu(event, item)} data-artist={press&&item.artist?item.name:undefined} key={item.id} className="min-w-0 text-left" onClick={()=>open(item.id)}>
          {phoneRoot?<ShelfArt item={item}/>:<Cover item={item}/>}<b className="mt-3 block truncate text-sm">{item.name}</b>
          <span className="block truncate text-xs text-dim">{item.hint}</span><span className="text-xs text-dim">{count(item.tracks.length)}</span>
        </button>}}/>}
      {phoneRoot&&!tab&&!term&&visible.length>6&&<button className="library-more" onClick={()=>setTab(1)}>Все плейлисты <ChevronRight size={16} className="inline-block align-middle shrink-0"/></button>}
      {phoneRoot&&tab===1&&!visible.length&&<p className="text-sm text-dim">{term?'Ничего не найдено':'Создайте первый плейлист с помощью кнопки «+».'}</p>}
      {tab!==4&&!visible.length&&tab!==1&&tab!==0 && <p className="text-sm text-dim">Здесь появятся данные из тегов добавленных треков.</p>}
      {(!tab||tab===4) && <div className="lib-sort mb-3 mt-9 flex items-center"><h2 className="text-xl font-bold">Все треки</h2>{filters}</div>}
    </> : <>
      <button className="mb-3 flex items-center gap-1 text-xs text-dim" onClick={()=>open('')}><ChevronLeftIcon size={15}/>Медиатека</button>
      <FeaturePanel onContextMenu={event => { if (!(event.target as Element).closest('input')) shelfMenu(event, active); }} className="collection-intro flex items-center gap-7">
        <div className="w-40 shrink-0"><Cover item={active}/></div>
        <div className="min-w-0">{editing?<form onSubmit={e=>{e.preventDefault();const name=String(new FormData(e.currentTarget).get('name')).trim();if(name){onRename(active.id,name);edit(false)}}}>
          <input autoFocus className="rounded-xl bg-panel p-3" name="name" defaultValue={active.name} required/><button className="p-3 text-accent">Сохранить</button></form>:
          <h1 className="truncate text-[44px] font-black tracking-tight">{active.name}</h1>}
          <p className="text-sm text-dim">{active.hint}</p><p className="mt-1 text-sm text-dim">{count(active.tracks.length)}</p>
        </div>
      </FeaturePanel>
      <div className="my-5 flex flex-wrap items-center gap-2">
        <button {...playIntent(list[0])} disabled={!list.length} onClick={()=>onPlayList(list,0,active.name)} className="flex items-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-bold text-black disabled:opacity-40"><PlayIcon size={15}/>Слушать</button>
        <button disabled={!list.length} className="lib-tool" aria-label="Перемешать" onClick={()=>onShufflePlay(list)}><ShuffleIcon size={16}/></button>
        <button disabled={!list.length} className="lib-tool" onClick={()=>onQueue(list)}><QueueIcon size={16}/>В очередь</button>
        <button className="lib-tool" disabled={busy||!list.length} aria-label="Скачать в кэш" onClick={()=>void download()}><DownloadIcon size={16}/></button>
        {active.custom && <><button className="lib-tool" aria-label="Переименовать" onClick={()=>edit(!editing)}><EditIcon size={15}/></button>
          <button className="lib-tool" aria-label="Удалить плейлист" onClick={()=>{if(confirm('Удалить плейлист «'+active.name+'»?')){onDeletePlaylist(active.id);open('')}}}><TrashIcon size={15}/></button></>}
        {filters}
      </div>
    </>}
    {(!!tab||active) && status && <p className="mb-2 text-xs text-accent">{status}</p>}
    {(active||tab===0||tab===4) && <div ref={rowsRef} className="lib-rows" style={{paddingTop:8+start*stride,paddingBottom:Math.max(0,list.length-start-visibleCount)*stride}}>
      {list.slice(start,start+visibleCount).map((track,index)=><TrackRow key={track.id+':'+(start+index)} track={track} active={currentId===track.id} playing={isPlaying} liked={likes.has(track.id)} onPlay={()=>onPlayList(list,start+index,active?.name)} onAction={onRowAction}/>)}
      {!list.length && <p className="py-8 text-sm text-dim">{query?'Ничего не найдено':phoneRoot&&!active?'Добавьте музыку с телефона или импортируйте плейлист по ссылке.':'Здесь пока нет треков'}</p>}
    </div>}
  </div>;
}

function ShelfArt({item}:{item:Shelf}){
 if(item.artist)return <ArtistAvatar name={item.name} size={64}/>;
 const covers=item.cover?[item.cover]:item.tracks.slice(0,8).map(t=>t.artwork).filter(Boolean).slice(0,4);
 return <span className="library-art" data-collage={covers.length===4}>
  {covers.length?covers.slice(0,covers.length===4?4:1).map((src,i)=><TrackCover thumbnail key={i} src={src}/>):<ListMusic size={26}/>}
 </span>;
}
