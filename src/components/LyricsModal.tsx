import {SyncedLine,lineWindow} from './SyncedLine';
import {Minus,Square,X} from './lucide';
import {useRecordingLyrics} from '../recordingLyrics';
import {lyricRows,findActiveLine} from '../lyricRows';
import {LyricsOptions} from './LyricsOptions';
import { useMediaMenu } from './MediaMenu';
import {RubberSegment} from './beta-ui/RubberSegment'
import { VolumeSlider } from './VolumeSlider';
import { BlurText } from './LyricBlurText';

import {watchForeground} from '../foreground';
import {LotusTape} from '../press/Press';
import { WaveVisualizer } from './WaveVisualizer';
import { Rail } from './Rail';
import { useReducedMotion } from './beta-ui/useReducedMotion';
import { WaveProgress } from './WaveProgress';
import { useLayoutEffect, useEffect, useMemo, useRef, useState } from 'react';
import type { Track, Settings } from '../types';
import type { PlayerApi } from '../hooks/usePlayer';
import { SOURCE_META, cn, formatTime } from '../utils';
import { useT } from '../i18n';
import {
  ChevronDownIcon,
  HeartIcon,
  NextIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  PrevIcon,
  RepeatIcon,
  ShuffleIcon,

} from './icons';

import { LocalClip, useClip } from './LocalClip';
import { DesktopMotion } from './CoverTilt';
import { TrackCover, FALLBACK_COVER } from './TrackCover';
import { ArtistAvatar } from './ArtistAvatar';

export {parseLrc,findActiveLine,lyricRows} from '../lyricRows';

export function LyricsModal({
  settings,
  track,
  currentTime,
  duration,
  onSeek,
  onClose,
  player,
  liked,
  onToggleLike,
  onAddToPlaylist,
  customCover = '',
  visualizer = '',
}: {
  settings: Settings;
  track: Track;
  currentTime: number;
  duration: number;
  onSeek: (ratio: number) => void;
  onClose: () => void;
  player: PlayerApi;
  liked: boolean;
  onToggleLike: () => void;
  onAddToPlaylist: () => void;
  customCover?: string;
  visualizer?: string;
}) {
  const openMenu = useMediaMenu();
  const { t } = useT();
  const bits = !globalThis.window?.lotusNative;
  const reduced = useReducedMotion();
  const selectedClip=useClip(track.id);
  const clip=bits&&settings.clipKaraoke!==false?selectedClip:undefined;
  const deck=settings.karaokeDeck && settings.karaokeDeck!=='inherit'?settings.karaokeDeck:bits&&!settings.separateArtwork&&settings.deck!=='record'&&settings.coverStyle!=='cassette'?'big':settings.deck??'normal';
  const spectrum=settings.karaokeSpectrum??'bars';
  const variant=settings.karaokeProgress??'line';
  const motion=!reduced && settings.karaokeMotion !==false && settings.animations!=='none';
  const containerRef = useRef<HTMLDivElement | null>(null);
  const seconds=Number.isFinite(duration)&&duration>0?duration:track.duration;
  const library=useRecordingLyrics({...track,duration:seconds},player.candidateId,!player.loading);
  const delay=(settings.karaokeDelay??0)+library.offset/1000;
  const state=library.selected;
  const hideVolume=settings.karaokeHideVolume ?? (settings.karaokeVolume===false);
  const stage=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const node=stage.current;
    if(!node||settings.karaokeHideRails===false)return;
    let timer=0;
    const show=()=>{
      delete node.dataset.rest;
      clearTimeout(timer);
      timer=window.setTimeout(()=>{node.dataset.rest='true'},2600);
    };
    const activity=(event:Event)=>{
      if(event instanceof PointerEvent && event.type==='pointermove' && !event.movementX && !event.movementY) return;
      show();
      if(event instanceof PointerEvent && event.buttons) clearTimeout(timer);
    };
    const events=['pointermove','pointerdown','pointerup','pointercancel','keydown','wheel','blur'];
    events.forEach(event=>window.addEventListener(event,activity,{passive:true,capture:true}));
    show();
    return ()=>{
      delete node.dataset.rest;
      clearTimeout(timer);
      events.forEach(event=>window.removeEventListener(event,activity,true));
    };
  },[settings.karaokeHideRails]);
  const [manual,setManual] = useState(false);
  const wheelTimerRef=useRef<number|undefined>(undefined);
  const {lines,timed,level}=useMemo(()=>lyricRows(state?.synced??null,state?.plain??null,seconds,library.prefs.estimate),[state,seconds,library.prefs.estimate]);
  const [activeIndex,setActive] = useState(-1);
  useLayoutEffect(() => {
    if (!timed || !lines.length) {setActive(-1);return}
    let timer=0;
    let last=-2;
    const update=()=>{
      const position=(player.readPosition?.() ?? currentTime)-delay;
      const index=findActiveLine(lines,position);
      const next=lines[index]?.end!=null&&position>=lines[index].end! ? -1:index;
      if (next!==last) { last=next; setActive(next); }
      const untilNext=(Math.min(lines[index+1]?.time??Infinity,next>=0?lines[next].end??Infinity:Infinity)-position)*1000;
      if(player.isPlaying) timer=window.setTimeout(update,untilNext>0?Math.max(20,Math.min(250,untilNext)):250);
    };
    const stop=watchForeground(active=>{
      clearTimeout(timer);
      if(active)update();
    });
    return ()=>{stop();clearTimeout(timer)};
  },[lines,timed,delay,currentTime,player.isPlaying,player.readPosition]);

  useLayoutEffect(()=>{
    const box=containerRef.current;
    if (!box || manual || !timed || activeIndex<0) return;
    const row=box.querySelector<HTMLElement>('[data-line="'+Math.max(0,activeIndex)+'"]');
    if (!row) return;
    let scrollFrame=0;
    const center=(animate:boolean)=>{
      const top=row.offsetTop+(row.offsetHeight-box.clientHeight)/2;
      cancelAnimationFrame(scrollFrame);
      const start=box.scrollTop, distance=top-start;
      if(!animate || !motion || Math.abs(distance)>box.clientHeight || matchMedia('(prefers-reduced-motion: reduce)').matches){
        box.scrollTop=top; return;
      }
      const begin=performance.now();
      const move=(now:number)=>{
        const t=Math.min(1,Math.max(0,(now-begin)/520));
        box.scrollTop=start+distance*(1-Math.pow(1-t,4));
        if(t<1)scrollFrame=requestAnimationFrame(move);
      };
      scrollFrame=requestAnimationFrame(move);
    };
    center(true);
    let initial=true;
    const observer=new ResizeObserver(()=>{if(!initial) center(false);initial=false});
    observer.observe(box);
    observer.observe(row);
    return ()=>{observer.disconnect();cancelAnimationFrame(scrollFrame)};
  },[activeIndex,manual,lines,motion,timed]);
  useEffect(()=>{
    const escape=(e:KeyboardEvent)=>{
      if(e.key!=='Escape'||e.defaultPrevented||document.fullscreenElement||
          document.querySelector('[data-lyrics-options=true],dialog[open],.media-menu,.tone-layer,.lotus-search.is-open'))return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if(!e.repeat)onClose();
    };
    window.addEventListener('keydown',escape,true);
    return ()=>window.removeEventListener('keydown',escape,true);
  },[onClose]);
  useEffect(()=>()=>{if(wheelTimerRef.current!==null)clearTimeout(wheelTimerRef.current)},[]);
  function onWheel(){
    setManual(true);
    if(wheelTimerRef.current!==null)clearTimeout(wheelTimerRef.current);
    wheelTimerRef.current=window.setTimeout(()=>setManual(false),3200);
  }

  const artwork = customCover || track.artwork || FALLBACK_COVER;
  const total = duration || track.duration || 0;
  const progress = total > 0 ? Math.min(1, currentTime / total) : 0;
  const hasLyrics = lines.length > 0;
  const sourceLabel = SOURCE_META[track.source]?.label ?? track.source;

  const words=hasLyrics&&<div key={library.key+state?.id} ref={containerRef} className="karaoke-lyrics song-words" onWheel={onWheel} onTouchMove={onWheel} data-manual={manual} data-timed={timed}>
          {lines.map((line,index)=>{
            if(!timed)return <p key={index}><BlurText text={line.text} motion={motion} /></p>;
            const distance=activeIndex<0?1:Math.abs(index-activeIndex);
            return <button key={index} data-line={index} data-active={index===activeIndex}
              aria-current={index===activeIndex?'true':undefined}
              style={{opacity:manual?0.86:[1,.62,.42,.29][distance]??.19,filter:'blur('+(manual?0:(settings.karaokeBlur??4)*Math.min(1,distance*.25))+'px)'}}
              onClick={()=>{setManual(false);if(total>0)onSeek(Math.max(0,Math.min(1,(line.time+delay)/total)))}}>
              {index===activeIndex?<SyncedLine row={lineWindow(lines,index,total,library.marks)!} position={currentTime-delay}
                read={()=>(player.readPosition?.()??currentTime)-delay} playing={player.isPlaying} motion={motion}/>:line.text}
              {line.backing&&<small className="block text-[.62em] opacity-75">{line.backing.map((v,n)=><span key={n} style={{opacity:currentTime-delay>=v.time&&currentTime-delay<(v.end??Infinity)?1:.55}}>{v.text}</span>)}</small>}
            </button>
          })}
        </div>;

  const coverBlock = (
    <div onContextMenu={event => openMenu?.(event, track)} className="stage-cover relative aspect-square w-full overflow-hidden rounded-[28px] shadow-[0_30px_90px_rgba(0,0,0,0.55)]">
      <div className="song-art"><DesktopMotion.Provider value={null}>{settings.coverStyle==='cassette'?<LotusTape art={artwork} artist={track.artist} title={track.title} active={player.isPlaying}/>:<TrackCover priority tilt="none" src={artwork} artist={track.artist} title={track.title} alt={track.title} className="h-full w-full" />}</DesktopMotion.Provider></div>
      {visualizer && (
        <div className="visualizer-overlay pointer-events-none absolute inset-0 opacity-60" style={{ backgroundImage: `url("${visualizer}")` }} />
      )}
      
      <button
        data-karaoke-control
        onClick={onAddToPlaylist}
        className="absolute bottom-4 left-4 flex h-11 w-11 items-center justify-center rounded-full bg-black/40 text-white transition hover:bg-black/60"
        aria-label={t('common.playlist')}
      >
        <PlusIcon size={22} />
      </button>
      <button
        data-karaoke-control
        onClick={onToggleLike}
        className={cn('absolute bottom-4 right-4 flex h-11 w-11 items-center justify-center rounded-full bg-black/40 transition hover:bg-black/60', liked ? 'text-accent' : 'text-white')}
        aria-label={t('common.like')}
      >
        <HeartIcon size={22} filled={liked} className={liked ? 'heart-pop' : undefined} />
      </button>
    </div>
  );

  const progressBlock = (
    <div className="w-full">
              {!bits && (variant==='line'||variant==='slim')
                ? <Rail className="song-rail" aria-label={t('player.progress')} min={0} max={1} step={.0001} value={progress} onChange={e=>onSeek(+e.target.value)}/>
                : <WaveProgress interactive={bits} duration={total} variant={variant} key={track.id} playing={player.isPlaying && (!bits || (!reduced && settings.animations!=="none"))} progress={progress} onSeek={onSeek} />}
      <div className="mt-1 flex justify-between font-pixel text-[10px] text-white/60">
        <span>{formatTime(currentTime)}</span>
        <span>{formatTime(total)}</span>
      </div>
    </div>
  );

  const controlsBlock = (
    <RubberSegment actions className="flex items-center justify-center gap-7">
      <button onClick={player.toggleShuffle} className={cn('flex h-10 w-10 items-center justify-center rounded-full text-white/70 transition hover:text-white', player.shuffle && 'text-accent')} aria-label={t('common.shuffle')}>
        <ShuffleIcon size={20} />
      </button>
      <button onClick={() => void player.previous()} className="flex h-10 w-10 items-center justify-center rounded-full text-white transition hover:scale-110" aria-label={t('common.previous')}>
        <PrevIcon size={24} />
      </button>
      <button
        onClick={() => void player.toggle()}
        className="flex h-[64px] w-[64px] items-center justify-center rounded-full text-white transition hover:scale-105"
        aria-label={player.isPlaying ? t('common.pause') : t('common.play')}
      >
        {player.loading ? <span className="spin-slow h-6 w-6 rounded-full border-[3px] border-black/20 border-t-black" /> : player.isPlaying ? <PauseIcon size={26} /> : <PlayIcon size={26} />}
      </button>
      <button onClick={() => void player.next()} className="flex h-10 w-10 items-center justify-center rounded-full text-white transition hover:scale-110" aria-label={t('common.next')}>
        <NextIcon size={24} />
      </button>
      <button onClick={player.cycleRepeat} className={cn('flex h-10 w-10 items-center justify-center rounded-full text-white/70 transition hover:text-white', player.repeat !== 'off' && 'text-accent')} aria-label={t('common.repeat')}>
        <RepeatIcon one={player.repeat==='one'} size={20} />
      </button>
    </RubberSegment>
  );

  return (
    <div
      data-video={!!clip||undefined} data-text-side={settings.lyricsSide??'left'} ref={stage} data-scene={settings.animations==="none"?"still":settings.karaokeScene??"float"} data-playing={player.isPlaying}
      role="dialog" aria-modal="true" aria-label={track.title}
      className="karaoke-bg isolate fixed inset-0 z-[80] overflow-hidden"
      style={{ ['--video-blur' as string]:(settings.clipBlur??40)+'px',['--video-dim' as string]:(settings.clipDim??44)/100, ['--scene-speed' as string]:settings.karaokeBackgroundSpeed??1, ['--karaoke-blur' as string]:(settings.karaokeBackgroundBlur??22)+'px', ['--karaoke-cover' as string]: `url("${artwork}")` }}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
    >
      <svg width="0" height="0" className="absolute" aria-hidden="true">
        <filter id="lotus-warp" x="-20%" y="-20%" width="140%" height="140%" colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency=".006 .009" numOctaves="2" seed="12" result="flow">
            {settings.animations!=='none'&&<animate attributeName="baseFrequency" dur={28/(settings.karaokeBackgroundSpeed??1)+'s'} values=".006 .009;.011 .005;.006 .009" repeatCount="indefinite"/>}
          </feTurbulence>
          <feDisplacementMap in="SourceGraphic" in2="flow" scale="125" xChannelSelector="R" yChannelSelector="G"/>
        </filter>
      </svg>
      <div className="karaoke-artwork" style={{filter:'url(#lotus-warp)'}} aria-hidden="true"><div className="karaoke-reflection"/></div>
      <div className="karaoke-vignette" />
      {clip&&<><TrackCover tilt="none" src={artwork} className="film-loading"/><LocalClip clip={clip} background player={player} tempo={settings.tempo}/>
        {hasLyrics&&<div className="film-frost" aria-hidden="true"/>}</>}

      <button
        onClick={onClose}
        data-karaoke-control
        className="stage-close absolute left-6 top-5 z-20 flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20"
        aria-label={t('lyrics.close')}
      >
        <ChevronDownIcon size={20} />
      </button>


      {bits&&<LyricsOptions key={library.key} library={library} active={lines[activeIndex]&&{...lines[activeIndex],end:lines[activeIndex].end??lines[activeIndex+1]?.time??total}} position={currentTime-delay} delay={delay} track={track} player={player} level={level} ru={settings.language!=='en'}/>}
      {bits&&<div className="karaoke-tools no-drag" data-karaoke-control>
        <div className="traffic">{(['minimize','maximize','close'] as const).map((cmd,i)=><button key={cmd} aria-label={['Свернуть','Развернуть','Закрыть'][i]} onClick={()=>void window.api.windowControl(cmd)}>{[<Minus size={16}/>,<Square size={13}/>,<X size={16}/>][i]}</button>)}</div>
      </div>}
      <div className="song-stage" data-side={settings.lyricsSide??'left'} data-ready={hasLyrics} data-cover={clip?'big':deck} data-variant={variant} data-live={player.isPlaying} data-smooth={motion&&(!bits||settings.resourceSaving==='off'||!globalThis.document?.hidden)}
        style={{['--song-radius' as string]:(settings.karaokeRadius??26)+'px'}}>
        <section className="song-console" onContextMenu={e=>{if(clip)openMenu?.(e,track)}}>
          {!clip&&coverBlock}
          <h2 className="truncate" title={track.title}>{track.title}</h2>
          <div className="song-artist" title={sourceLabel+' · '+(state?.source??'')}>
            <ArtistAvatar name={track.artist} size={17}/><span data-artist={track.artist} className="truncate">{track.artist}</span>
          </div>
          <div className="song-time">{progressBlock}</div>
          {spectrum!=='off'&&<WaveVisualizer className="song-spectrum" styleMode={spectrum} playing={player.isPlaying} getAnalyser={player.getAnalyser} height={32}/>}
          <div data-karaoke-control className="song-buttons">{controlsBlock}</div>
          {!hasLyrics&&<small role="status">{library.loading?t('lyrics.searching'):state?.instrumental?(settings.language==='en'?'Instrumental':'Инструментал'):t('lyrics.notFound')}</small>}
        </section>
        {!hideVolume&&<div data-karaoke-control className="song-volume">
          <VolumeSlider settings={settings} value={player.muted ? 0 : player.volume} onChange={player.setVolume} />
        </div>}
        {words}
      </div>
    </div>
  );
}
