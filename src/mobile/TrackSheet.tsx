import {playerSurface} from './trackPress';
import {useEffect,useState} from 'react';
import type {PlayerApi} from '../hooks/usePlayer';
import type {PlayerAction} from '../components/FullPlayer';
import type {Settings,Track} from '../types';
import {PlatformIcon} from '../components/PlatformIcon';
import {TrackCover} from '../components/TrackCover';
import {HeartIcon,PlusIcon,DownloadIcon,DislikeIcon,SourceIcon} from '../components/icons';
import {Share2,Moon,Sparkles,UserRound,Database} from '../components/lucide';

type Props={player:PlayerApi;settings:Settings;likedIds:string[];action:(id:PlayerAction,t:Track)=>void;artist:(name:string)=>void;cache:(tracks:Track[])=>void};
export function TrackSheet({player:p,likedIds,settings,action,artist,cache}:Props){
 const [track,set]=useState<Track>();
 useEffect(()=>{
  const open=(event:Event)=>set((event as CustomEvent<Track>).detail);
  const close=(e:KeyboardEvent)=>{if(e.key==='Escape')set(undefined)};
  window.addEventListener('lotus-track-menu',open);
  window.addEventListener('keydown',close);
  return ()=>{window.removeEventListener('lotus-track-menu',open);window.removeEventListener('keydown',close)};
 },[]);
 useEffect(()=>{
  function prime(event:Event){
   const t=(event as CustomEvent<Track>).detail;
   if(window.lotusNative&&settings.quickStart!==false&&navigator.onLine!==false&&t.id!==p.current?.id)
    void window.api.resolveStream(t,settings.sourcePriority,settings.audioQuality).catch(()=>{});
  }
  window.addEventListener('lotus-prime',prime);
  return ()=>window.removeEventListener('lotus-prime',prime);
 },[settings,p.current?.id]);
 if(!track)return null;
 const liked=likedIds.includes(track.id);
 const close=()=>set(undefined);
 function collapse(){close();window.dispatchEvent(new Event('lotus-collapse'))}
 const run=(id:PlayerAction)=>{
  if(id==='playlist'||id==='wave')collapse();
  else if(id!=='like')close();
  action(id,track);
 };
 return <div className="ph-shade track-shade" onClick={close}>
  <div className="track-sheet" {...playerSurface} role="dialog" aria-modal="true" aria-label="Меню трека" onClick={e=>e.stopPropagation()}>
   <header><TrackCover src={track.artwork}/><div><b>{track.title}</b><small>{track.artist}</small></div><PlatformIcon source={track.source} size={22}/></header>
   <div className="track-quick">
    <button aria-label="Любимые" aria-pressed={liked} onClick={()=>run('like')}><HeartIcon filled={liked}/></button>
    <button onClick={()=>run('playlist')}><PlusIcon/>В плейлист</button>
    <button aria-label="Поделиться" onClick={()=>run('share')}><Share2/></button>
   </div>
   <button onClick={()=>run('wave')}><Sparkles/>Волна по треку</button>
   <button onClick={()=>{collapse();artist(track.artist)}}><UserRound/>К артисту<small>{track.artist}</small></button>
   {track.source!=='local'&&<>
    <button onClick={()=>run('download')}><DownloadIcon/>Скачать</button>
    <button onClick={()=>{close();cache([track])}}><Database/>В кэш</button>
   </>}
   <label><Moon/>Таймер сна<select aria-label="Таймер сна" value={p.sleepMode} onChange={e=>p.setSleepMode(e.target.value as typeof p.sleepMode)}>{['off','15','30','60','track'].map((m,i)=><option key={m} value={m}>{['Выкл.','15 мин','30 мин','60 мин','До конца трека'][i]}</option>)}</select></label>
   <button onClick={()=>run('source')}><SourceIcon/>Открыть источник</button>
   <button onClick={()=>run('hide')}><DislikeIcon/>Не рекомендовать</button>
  </div>
 </div>
}
