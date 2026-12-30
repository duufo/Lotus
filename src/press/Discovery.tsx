import {Shuffle} from '../components/lucide';
import {trackPress} from '../mobile/trackPress';
import {TrackStatus} from '../components/TrackStatus';
import {ArtistActions,artistTracks,playsLabel} from '../components/ArtistActions';

import {PlayIcon,HeartIcon,ArrowIcon} from '../components/icons';
import {playIntent} from '../hooks/playIntent';
import { useMediaMenu } from '../components/MediaMenu';
import { Metric } from '../components/Metric';
import { FeaturePanel } from '../components/beta-ui/Presentation'
import {RubberSegment} from '../components/beta-ui/RubberSegment'
import {memo,useMemo,useEffect,useRef,useState} from 'react';
import {TrackCover} from '../components/TrackCover';
import {ArtistAvatar} from '../components/ArtistAvatar';
import type {Track,Settings,AppData} from '../types';
type Play=(tracks:Track[],index:number)=>void;
const platforms={spotify:'Spotify · Мир',soundcloud:'SoundCloud · Мир',yandex:'Яндекс Музыка · Россия',itunes:'Apple Music · США'};
const cache=new Map<string,{time:number,list:Promise<Track[]>}>();
function load(source:string){
 const last=cache.get(source);
 if(last&&Date.now()-last.time<1800000)return last.list;
 const list=(window.api.trends?.(source)||Promise.resolve([])).catch(()=>[]).then(a=>{if(!a.length)cache.delete(source);return a});
 cache.set(source,{time:Date.now(),list});
 return list;
}
export function Billboard({play}:{play:Play}){
  const openMenu = useMediaMenu();
 const ref=useRef<HTMLElement>(null);
 const [visible,show]=useState(false),[lists,set]=useState<Record<string,Track[]>>({}),[n,step]=useState(0),[paused,pause]=useState(false),[refresh,retry]=useState(0);
 useEffect(()=>{const obs=new IntersectionObserver(([entry])=>show(entry.isIntersecting),{rootMargin:'150px'});obs.observe(ref.current!);return ()=>obs.disconnect()},[]);
 useEffect(()=>{if(!visible)return;let active=true;
 for(const id of Object.keys(platforms))load(id).then(list=>{if(active)set(prev=>({...prev,[id]:list}))});
 return ()=>{active=false}},[visible,refresh]);
 const keys=Object.keys(platforms) as (keyof typeof platforms)[];
 const items=Array.from({length:50},(_,i)=>keys.flatMap(id=>lists[id]?.[i]?[{id,i,t:lists[id][i]}]:[])).flat();
 useEffect(()=>{if(!visible||paused||!items.length||ref.current?.closest('[data-motion=none]')||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const timer=setInterval(()=>{if(!document.hidden&&document.hasFocus())step(v=>v+1)},5200);return ()=>clearInterval(timer)},[visible,paused,items.length]);
 return <section ref={ref} className="charts" onMouseEnter={()=>pause(true)} onMouseLeave={()=>pause(false)}>
 <header><h2>В чартах</h2>{items.length>0&&<><button aria-label="Назад" onClick={()=>step(n+items.length-1)}><ArrowIcon size={16} className="rotate-180"/></button><button aria-label="Вперёд" onClick={()=>step(n+1)}><ArrowIcon size={16}/></button></>}</header>
 {items.length?<div className="boards">{[0,1,2].slice(0,items.length).map(k=>{
 const {id,i,t}=items[(n+k)%items.length];
 return <button {...trackPress(t)} onContextMenu={event => openMenu?.(event, t)} data-tilt-host key={n+'-'+id+i} onClick={()=>play(lists[id],i)}>
 <TrackCover tilt="large" src={t.artwork} className="board-art"/><small>{platforms[id]}</small><strong>#{String(i+1).padStart(2,'0')}</strong>
 <b>{t.title}</b><span data-artist={t.artist}>{t.artist}</span></button>})}</div>:Object.keys(lists).length===keys.length?<button onClick={()=>{set({});retry(refresh+1)}}>Чарты недоступны · Повторить</button>:'Загрузка…'}
 </section>
}
export const Artists=memo(function Artists({name,back,data,change,play,like}:{name:string;back:()=>void;data:AppData;change:(p:Partial<Settings>)=>void;play:Play;like:(t:Track)=>void}){
 const openMenu = useMediaMenu();
 const [tab,select]=useState(0);
 const [matches,set]=useState<Track[]|null>(null),[related,suggest]=useState<string[]>([]),[info,bio]=useState<{text:string,url:string,image?:string,description?:string}|null>(null);
 const [expanded,expand]=useState(false),[badImage,failImage]=useState('');

 useEffect(()=>{
  const escape=(e:KeyboardEvent)=>{if(e.key==='Escape'&&!e.defaultPrevented&&!e.repeat&&!document.querySelector('dialog[open],.lotus-search.is-open,.media-menu,.song-stage'))back()};
  window.addEventListener('keydown',escape);
  return ()=>window.removeEventListener('keydown',escape);
 },[back]);
 useEffect(()=>{
  let active=true;
  const controller=new AbortController();
  set(null);
  bio(null);expand(false);failImage('');select(0);
  suggest([]);
  const receive=({results}:{results:Track[]})=>{if(active)set(results)};
  const enabled=(['soundcloud','youtube','yandex','itunes','spotify'] as const)
    .filter(p=>!data.settings.hiddenSources?.includes(p));
  void window.api.search(name,'all',enabled,controller.signal,receive)
    .then(receive).catch(()=>{if(active)set(old=>old||[])});
  window.api.bio?.(name).then(x=>{if(active)bio(x)}).catch(()=>{});
  window.api.getSimilarArtists([name]).then(x=>{if(active)suggest(x.artists)}).catch(()=>{});
  return ()=>{active=false;controller.abort()};
 },[name,data.settings.hiddenSources]);
 const tracks=useMemo(()=>artistTracks([...(matches||[]),...data.tracks],name),[matches,data.tracks,name]);
 const albums=[...new Set(tracks.map(t=>t.album).filter(Boolean))];
 const first=tracks[0];
 const account=matches?.flatMap(t=>[t,...(t.versions??[])]).find(t=>t.source==='soundcloud'&&t.artist.trim().toLowerCase()===name.trim().toLowerCase()&&t.verifiedProfile?.startsWith('https://soundcloud.com/'));
 const banner=[info?.image,account?.artistPhoto?.replace('-large.','-t500x500.'),tracks.find(t=>t.artwork)?.artwork].find(src=>src&&src!==badImage);
 const genres=[...new Set(tracks.map(t=>t.genre).filter(Boolean))].slice(0,3);
 const intro=info?.text||[genres.join(' · '),albums.length?'Релизы — '+albums.slice(0,3).join(', '):''].filter(Boolean).join('. ');
 function shuffleArtist(){
   const list=tracks.slice();
   for(let i=list.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[list[i],list[j]]=[list[j],list[i]]}
   if(list.length)play(list,0);
 }
 const tabs=['Обзор','Треки','Альбомы','Похожие'];
 const albumList=<section className="artist-albums">{albums.length?albums.map(album=>{
  const list=tracks.filter(t=>t.album===album);
  return <button onContextMenu={event => openMenu?.(event, {kind:'album', title:album!, artist:name, tracks:list})} key={album} onClick={()=>play(list,0)}><TrackCover tilt="large" src={list[0].artwork} className="aspect-square w-full rounded-lg"/><b>{album}</b><small>{list.length} в подборке</small></button>
 }):<p>Альбомы не найдены</p>}</section>;
 const suggestions=<section className="related">{related.length?related.map(n=><button key={n} data-artist={n}><ArtistAvatar name={n} size={40}/>{n}</button>):<p>Пока нет рекомендаций</p>}</section>;
 return <div className="artist-page">
 <div className="artist-banner artist-hero">
 {banner&&<img className="artist-wall" alt="" referrerPolicy="no-referrer" src={banner} onError={()=>failImage(banner)}/>}
 <button className="return" onClick={back}><ArrowIcon size={16} className="inline rotate-180"/> Назад</button>
 <div className="artist-copy">
 <h1>{name}{account&&<a href={account.verifiedProfile} target="_blank" rel="noreferrer" aria-label="Подтверждённый профиль SoundCloud" title="Профиль подтверждён SoundCloud">
 <svg viewBox="0 0 24 24" width="28" height="28"><path fill="#239bff" d="M12 0l3 2 4 .5 1.5 3.6L23 9l-.8 3 .8 3-2.5 2.9-1.5 3.6-4 .5-3 2-3-2-4-.5-1.5-3.6L1 15l.8-3L1 9l2.5-2.9L5 2.5 9 2z"/><path d="m7 12 3 3 7-7" stroke="white" fill="none" strokeWidth="2.4" strokeLinecap="round"/></svg></a>}</h1>
 {account?.followers!=null&&<div className="artist-followers">Подписчики в SoundCloud · {account.followers.toLocaleString('ru-RU')}</div>}
 {intro&&<p className={expanded?'':'brief'}>{intro}</p>}
 {info?.text&&<div className="artist-links"><button onClick={()=>expand(!expanded)} aria-expanded={expanded}>{expanded?'Свернуть':'Показать всё'}</button>
 <a href={info.url} target="_blank" rel="noreferrer">Википедия ↗</a></div>}
 <div className="artist-toolbar">
  <button className="artist-listen" disabled={!first} {...playIntent(first)} onClick={()=>play(tracks,0)}><PlayIcon size={15}/>Играть</button>
  <button className="artist-random" aria-label="Перемешать" disabled={!first} onClick={shuffleArtist}><Shuffle size={17}/></button>
  <ArtistActions name={name} compact settings={data.settings} change={change}/>
 </div></div></div>
 <RubberSegment as="nav" className="relative">{tabs.map((t,i)=><button key={t} aria-pressed={tab===i} onClick={()=>select(i)}>{t}</button>)}</RubberSegment>
 <div className="artist-columns"><section key={tab}>
 {tab===0&&first&&window.lotusNative&&<><h2>В центре внимания</h2><div className="spot"><TrackCover src={first.artwork} className="w-32 h-32 rounded-lg"/><div><small>01 / {first.album||name}</small><h3>{first.title}</h3>
 <button {...playIntent(tracks[0])} onClick={()=>play(tracks,0)}><PlayIcon size={16}/> Слушать</button><button onClick={()=>like(first)} aria-label="Нравится"><HeartIcon size={17} filled={data.likedIds.includes(first.id)}/></button></div></div></>}
 {tab<2&&<><h2>{tab?'Все треки':'Популярные треки'}</h2>{!matches?'Поиск…':!tracks.length?'Треки не найдены':null}
 {tracks.slice(0,tab?undefined:8).map((t,i)=><div {...trackPress(t)} onContextMenu={event => openMenu?.(event, t)} key={t.id} className="artist-track"><button {...playIntent(t)} onClick={()=>play(tracks,i)}><span className="track-rank">{i+1}</span><TrackCover src={t.artwork} className="h-10 w-10 rounded-lg"/><span className="artist-song"><b>{t.title}</b><small>{playsLabel(t.plays)||playsLabel(t.views,true)||t.artist}</small></span></button><button aria-label="Нравится" aria-pressed={data.likedIds.includes(t.id)} onClick={()=>like(t)}><HeartIcon size={17} filled={data.likedIds.includes(t.id)}/></button><TrackStatus track={t}/></div>)}
 {!tab&&tracks.length>8&&<button className="more-tracks" onClick={()=>select(1)}>Все треки <ArrowIcon size={15}/></button>}</>}
 {(tab===2||!tab)&&<><h2>Альбомы</h2>{albumList}</>}{tab===3&&<><h2>Похожие исполнители</h2>{suggestions}</>}
 </section><div className="artist-side"><div className="counts"><strong><Metric value={tracks.length}/><small>Треки</small></strong><strong><Metric value={albums.length}/><small>Альбомы</small></strong></div>
 {tab!==3&&<><h2>Похожие</h2>{suggestions}</>}</div></div>
 </div>
})
