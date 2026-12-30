import {TrackStatus} from '../components/TrackStatus';
import {Volume1,Volume2} from '../components/lucide';
import {RubberSegment} from '../components/beta-ui/RubberSegment'
import { VolumeSlider } from '../components/VolumeSlider';
import {WindowRows} from './WindowRows';
import {usePosition} from './usePosition';
import {ArtistAvatar} from '../components/ArtistAvatar';
import {PhoneSpectrum} from './PhoneSpectrum';
import {playerSurface,trackMenu,trackPress} from './trackPress';
import {WaveProgress} from '../components/WaveProgress';
import {Snowfall} from '../components/Snowfall';
import {useLayoutEffect,useEffect,useRef,useState} from 'react';
import {PhoneMini} from './PhoneMini';
import {PhoneLyrics} from './PhoneLyrics';
import {PlayerScene} from './PlayerScene';
import {TrackCover} from '../components/TrackCover';
import {PlatformIcon} from '../components/PlatformIcon';
import {PlusIcon,DownloadIcon,SettingsIcon,ChevronDownIcon,PlayIcon,PauseIcon,RepeatIcon,PrevIcon,NextIcon,ShuffleIcon,HeartIcon,MoreIcon,MicIcon,QueueIcon} from '../components/icons';
import type {PlayerApi} from '../hooks/usePlayer';
import type {PlayerAction} from '../components/FullPlayer';
import type {Track,Settings} from '../types';
import {formatTime} from '../utils';

type Props={onExpanded?:(value:boolean)=>void;origin:string;onSettings:()=>void;player:PlayerApi;settings:Settings;liked:boolean;action:(id:PlayerAction,t:Track)=>void};
export function PhonePlayer({onExpanded,origin,onSettings,player:p,liked,settings:s,action}:Props){
 const [mode,setMode]=useState<'mini'|'art'|'lyrics'|'queue'>('mini');
 const [idle,setIdle]=useState(false);
 const controls=useRef<HTMLElement>(null);
 useEffect(()=>{
   setIdle(false);
   const screen=controls.current;
   if(!screen||mode!=='lyrics'||s.karaokeHideRails===false)return;
   let timer:number;
   function wake(){
     setIdle(false);
     clearTimeout(timer);
     timer=window.setTimeout(()=>setIdle(true),4000);
   }
   wake();
   screen.addEventListener('pointerdown',wake);
   screen.addEventListener('keydown',wake);
   return ()=>{clearTimeout(timer);screen.removeEventListener('pointerdown',wake);screen.removeEventListener('keydown',wake)};
 },[mode,s.karaokeHideRails]);
 const core=useRef<HTMLButtonElement>(null);
 const previous=useRef<DOMRect|null>(null);
 useEffect(()=>{const collapse=()=>{setMode('mini')};window.addEventListener('lotus-collapse',collapse);return ()=>window.removeEventListener('lotus-collapse',collapse)},[]);
 const compact=mode==='mini';
 useEffect(()=>{
   if(compact||!onExpanded)return;
   onExpanded(true);
   return ()=>onExpanded(false);
 },[compact,onExpanded]);
 function set(next:typeof mode){
   if(compact!==(next==='mini'))previous.current=core.current?.getBoundingClientRect()??null;
   setMode(next);
 }
 useLayoutEffect(()=>{
   const el=core.current;
   if(!el)return;
   const start=previous.current;
   previous.current=null;
   if(!start)return;
   const end=el.getBoundingClientRect();
   const parent=el.parentElement!;
   const motion=s.animations==='slide'&&!matchMedia('(prefers-reduced-motion: reduce)').matches
     ? el.animate([{transform:'translate('+(start.left-end.left)+'px,'+(start.top-end.top)+'px)'},{transform:'none'}],{duration:480,easing:'cubic-bezier(.2,.8,.2,1)'}) : null;
   if(motion){
     parent.classList.add('core-moving');
     motion.onfinish=()=>parent.classList.remove('core-moving');
   }
   return ()=>{parent.classList.remove('core-moving');motion?.cancel()};
 },[compact]);
 const gesture=useRef<{x:number;y:number}|null>(null);
 const swipe={
   onTouchStart:(e:React.TouchEvent)=>{
     const t=e.touches[0];
     gesture.current=(compact||s.phoneSwipe!==false)&&e.touches.length===1&&!(e.target as Element).closest('input,select,[role=slider],.ph-lyrics,.ph-queue')?{x:t.clientX,y:t.clientY}:null;
   },
   onTouchEnd:(e:React.TouchEvent)=>{
     const from=gesture.current;gesture.current=null;
     if(!from||e.touches.length)return;
     const t=e.changedTouches[0],x=t.clientX-from.x,y=t.clientY-from.y;
     if(Math.abs(x)>62&&Math.abs(x)>Math.abs(y)*1.6){if(x<0)void p.next();else void p.previous()}
     else if(Math.abs(y)>64&&Math.abs(y)>Math.abs(x)*1.6)set(y>0?'mini':'art');
   }
 };
 const t=p.current;
 const [last,remember]=useState(t);
 const [leaving,leave]=useState<typeof t>(null);
 useLayoutEffect(()=>{
   if(last?.id===t?.id)return;
   remember(t);
   if(mode==='art'&&s.animations!=='none'&&!matchMedia('(prefers-reduced-motion: reduce)').matches)leave(last);
 },[t,last,mode,s.animations]);
 useEffect(()=>{
   if(!leaving)return;
   const timer=setTimeout(()=>leave(null),395);
   return ()=>clearTimeout(timer);
 },[leaving]);

 useEffect(()=>{
   if(!p.nextTrack?.artwork||s.customCoverEnabled||document.hidden)return;
   const photo=new Image();
   photo.decoding='async';photo.fetchPriority='low';photo.src=p.nextTrack.artwork;
   return ()=>photo.removeAttribute('src');
 },[p.nextTrack?.artwork,s.customCoverEnabled]);
 if(!t)return null;
 const cover=s.customCoverEnabled&&s.customCover?s.customCover:t.artwork;
 const vinyl=(s.phoneStyle?s.phoneStyle==='vinyl':s.deck==='record');
 const artwork=(track:Track)=>{
   const image=s.customCoverEnabled&&s.customCover?s.customCover:track.artwork;
   return <TrackCover src={image} className={vinyl&&s.phoneCover!=="edge"?"turntable":"sample-photo"}/>;
 };
 const more=<button aria-label="Меню трека" onClick={()=>trackMenu(t)}><MoreIcon size={24}/></button>;
 const play=<button aria-label={p.loading?'Отменить загрузку':p.isPlaying?'Пауза':'Играть'} className="ph-play" aria-busy={p.loading} onClick={()=>void p.toggle()}>{p.isPlaying?<PauseIcon size={32}/>:<PlayIcon size={32}/>}</button>;

 const heart=<button aria-label="Любимые" aria-pressed={liked} onClick={()=>action('like',t)}><HeartIcon filled={liked} size={22}/></button>;
 return <>
 {compact?<PhoneMini p={p} s={s} liked={liked} action={action} swipe={swipe} open={()=>set('art')} queue={()=>set('queue')} more={()=>trackMenu(t)} core={core}/>:
 <section {...swipe} {...playerSurface} ref={controls} data-hidden={mode==="lyrics"&&idle} className="ph-full" data-cover={s.phoneCover} data-shape={s.phoneShape} data-effect={s.phoneEffect} data-icons={s.phoneIcons} data-plates={s.phonePlates} style={{"--fog":(s.phoneBlur??42)+"px","--shade":(100-(s.phoneShade??38))/100,"--art-radius":(s.karaokeRadius??14)+"px"} as React.CSSProperties} data-mode={mode} data-running={p.isPlaying} data-style={s.phoneStyle??(s.deck==='record'?'vinyl':s.deck==='big'?'large':'standard')} data-background={s.phoneBackground||'tint'} data-title={s.phoneTitle??s.titleAlign??'center'} data-motion={s.animations} data-play={s.phonePlay}>
 {s.particleEffect!=='off'&&s.animations!=='none'&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches&&<Snowfall effect={s.particleEffect} density={s.particleDensity} speed={s.particleSpeed}/>}
 <PlayerScene s={s} image={cover}/>
 <header><button aria-label="Свернуть" onClick={()=>set('mini')}><ChevronDownIcon size={24}/></button>
 <button ref={core} className="ph-origin" aria-label={mode==='art'?'Открыть очередь · '+origin:'Вернуться к обложке'} onClick={()=>set(mode==='art'?'queue':'art')}>
 {mode==='lyrics'&&s.showSmallCover!==false&&<TrackCover key={t.id} src={cover} className="dock-target h-9 w-9"/>}
 <span><b>{mode==='lyrics'?t.title:mode==='queue'?'Сейчас играет':origin}</b>{mode==='lyrics'&&<small>{t.artist}</small>}</span>
 {mode==='art'&&p.queue.length>0&&<span className="queue-count">{p.queue.length}</span>}
 </button>{more}</header>
 {mode==='queue'?<div className="ph-queue" data-size={s.phoneQueue}><WindowRows length={p.queue.length} render={i=>{const track=p.queue[i];return (
 <button {...trackPress(track)} className="ph-item" aria-current={p.index===i?'true':undefined} key={i} onClick={()=>void p.playAt(i)}><TrackCover thumbnail src={track.artwork} className="h-10 w-10 rounded-xl"/><span><b>{track.title}</b><small>{track.artist}</small></span><TrackStatus track={track} live={p.index===i&&p.isPlaying}/></button>)}}/></div>:
 mode==='lyrics'?<PhoneLyrics key={t.id} track={t} player={p} settings={s} idle={idle}/>:
 <div className="ph-art" data-direction={p.direction}>
  <div className="ph-stage">
   <button {...trackPress(t,false)} className="lotus-art-button" aria-label="Открыть текст песни" onClick={()=>set('lyrics')}>
    {leaving&&leaving.id!==t.id&&<span key={leaving.id} className="record-frame departing">{artwork(leaving)}</span>}
    <span key={t.id} className="record-frame">{artwork(t)}</span>
   </button>
  </div>
  <div key={t.id} className="ph-caption">{s.phoneStyle==="compact"&&heart}
   <b title={t.title}>{t.title}</b>
   <button className="ph-artist" data-artist={t.artist}>
    {t.artistPhoto&&<ArtistAvatar name={t.artist} src={t.artistPhoto} size={21}/>}
    {s.showPlatforms&&<PlatformIcon source={t.source} size={14}/>}
    <span>{p.via==='Фрагмент Apple Music'?'Фрагмент · ':''}{t.artist}</span>
   </button>
  </div>
 </div>}
 <footer>{mode==='lyrics'&&<PhoneSpectrum playing={p.isPlaying&&!idle} style={mode==='lyrics'?s.karaokeSpectrum:s.spectrum}/>}
 <Timeline p={p} s={s} mode={mode} queue={()=>set('queue')} hidden={mode==='lyrics'&&idle}/>
 <RubberSegment actions className="ph-controls">
 <button aria-pressed={p.repeat!=='off'} aria-label="Повтор" onClick={p.cycleRepeat}><RepeatIcon one={p.repeat==='one'}/></button>
 <button aria-label="Назад" onClick={()=>void p.previous()}><PrevIcon/></button>{play}
 <button aria-label="Далее" onClick={()=>void p.next()}><NextIcon/></button>
 <button aria-label="Перемешать" aria-pressed={p.shuffle} onClick={p.toggleShuffle}><ShuffleIcon/></button></RubberSegment>
 {mode==='art'&&<div className="ph-tools">
  <div>{s.phoneStyle!=="compact"&&heart}<button aria-label="В плейлист" onClick={()=>{set('mini');action('playlist',t)}}><PlusIcon/></button>
  <button aria-label="Скачать" onClick={()=>action('download',t)}><DownloadIcon/></button></div>
  <div><button aria-label="Караоке" onClick={()=>set('lyrics')}><MicIcon/></button>
  <button aria-label="Очередь" onClick={()=>set('queue')}><QueueIcon/></button>
  <button aria-label="Настройки" onClick={()=>{set('mini');onSettings()}}><SettingsIcon/></button></div>
 </div>}
 {(mode==='lyrics'&&!(s.karaokeHideVolume??(s.karaokeVolume===false)))&&<div className="mobile-volume"><Volume1 size={16} className="inline-block align-middle shrink-0"/><VolumeSlider settings={s} value={p.muted ? 0 : p.volume} onChange={p.setVolume} /><Volume2 size={16} className="inline-block align-middle shrink-0"/></div>}</footer>
 </section>}
 </>;
}


function Timeline({p,s,mode,queue,hidden}:{p:PlayerApi;s:Settings;mode:string;queue:()=>void;hidden:boolean}){
 const duration=p.duration||p.current?.duration||0,next=p.nextTrack;
 const {progress,currentTime}=usePosition(p,hidden);
 return <> {!s.customSliderThumbEnabled?<WaveProgress progress={progress} playing={p.isPlaying&&!hidden} onSeek={p.seek} variant={mode==='lyrics'?s.karaokeProgress??'line':s.progressStyle}/>:<input data-progress={s.progressStyle} style={{backgroundSize:(progress*100)+'% 100%'}} type="range" min="0" max="1" step=".001" value={progress} aria-label="Перемотка" onChange={e=>p.seek(+e.target.value)}/>}
 <div className="ph-times"><time>{formatTime(currentTime)}</time>{next&&mode==='art'&&<button className="ph-upcoming" aria-label={'Очередь · Далее: '+next.title} onClick={queue}><TrackCover key={next.id} src={next.artwork} className="h-6 w-6 rounded-md"/><span>Далее: {next.title}</span></button>}<time>{formatTime(duration)}</time></div>
 </>
}
