import {TrackStatus} from '../components/TrackStatus';
import { useMediaMenu } from './MediaMenu';
import { Metric } from './Metric';
import {RubberSegment} from './beta-ui/RubberSegment'
import { useState } from 'react';
import { motion } from 'motion/react';
import { TonePanel } from './TonePanel';
import { SlidersIcon } from './icons';
import { DesktopMotion } from './CoverTilt';
import { ClipFullscreen, LocalClip, useClip } from './LocalClip';
import { useReducedMotion } from './beta-ui/useReducedMotion';
import { MagneticContent } from './beta-ui/MagneticContent';
import { VolumeSlider } from './VolumeSlider';
import {LotusTape} from '../press/Press';
import {press,Matrix,Jewel} from '../press/Press';
import {WaveVisualizer} from './WaveVisualizer';
import { useEffect, useRef } from 'react';

import { VolumeIcon, VolumeMuteIcon, PlusIcon, QueueIcon } from './icons';
import { WaveProgress } from './WaveProgress';
import type { Track } from '../types';
import type { PlayerApi } from '../hooks/usePlayer';
import { useT } from '../i18n';
import { cn, formatTime, SOURCE_META } from '../utils';
import {
  DislikeIcon, ChevronDownIcon,
  DownloadIcon,
  HeartIcon,
  MicIcon,

  NextIcon,
  PauseIcon,
  PlayIcon,

  PrevIcon,
  RepeatIcon,
  ShareIcon,
  ShuffleIcon,
  SourceIcon,
  SparklesIcon,
} from './icons';

import { SourceBadge } from './SourceBadge';
import { TrackCover } from './TrackCover';
import { ArtistAvatar } from './ArtistAvatar';

export type PlayerAction = 'hide' | 'download' | 'playlist' | 'share' | 'source' | 'like' | 'lyrics' | 'wave';



export function FullPlayer({
  studio,
  settings,
  player,
  liked,
  likedIds,
  onCollapse,
  onAction,
  customCover = '',
}: {
  studio?: { active: boolean; light: boolean; color: string; change: (patch: Partial<import('../types').Settings>) => void };
  settings: import('../types').Settings;
  player: PlayerApi;
  liked: boolean;
  likedIds: string[];
  onCollapse: () => void;
  onAction: (action: PlayerAction, track: Track) => void;
  customCover?: string;
}) {
  const openMenu = useMediaMenu();
  const { t, lang } = useT();
  const [mix,setMix]=useState(false);
  const clip=useClip(player.current?.id);
  const reduced = useReducedMotion();
  const moving = !!studio?.active && !reduced;
  const enter = useRef(moving).current;
  const Transport = studio ? motion.button : 'button';
  const mixing = !!studio && mix;
  useEffect(()=>{
    const back=(event:KeyboardEvent)=>{
      if(event.key!=='Escape'||event.defaultPrevented||document.fullscreenElement||
          document.querySelector('dialog[open],.media-menu,.tone-layer,.lotus-search.is-open,.song-stage,[aria-modal=true]'))return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if(!event.repeat)mixing?setMix(false):onCollapse();
    };
    window.addEventListener('keydown',back,true);
    return ()=>window.removeEventListener('keydown',back,true);
  },[mixing,onCollapse]);
  const track = player.current;

  const focused=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    focused.current?.scrollIntoView({block:'nearest',behavior:moving?'smooth':'instant'});
  },[player.index,track?.id,mix]);
  const queue = mixing && track ? null : (
    <div className="now-queue">
      <div className="queue-heading">
        <h2>{t('common.queue')} <b><Metric value={player.queue.length}/></b></h2>
        {studio&&track&&<button onClick={()=>setMix(true)}><SlidersIcon size={15}/>{lang==='ru'?'Звук':'Sound'}</button>}
      </div>
      {player.queue.map((item,index)=>{
        const active=index===player.index;
        const heart=likedIds.includes(item.id);
        return <div className="now-row" onContextMenu={event => openMenu?.(event, item)} key={item.id+':'+index} ref={active?focused:null} aria-current={active?'true':undefined}>
          <button className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={()=>active?void player.toggle():void player.playAt(index)}>
            <TrackCover src={item.artwork} title={item.title} artist={item.artist} className="h-12 w-12 shrink-0 rounded-xl"/>
            <span className="min-w-0"><b className="block truncate text-sm">{item.title}</b><span data-artist={item.artist} className="block truncate text-xs text-dim">{item.artist}</span></span>
          </button>
          <button className="p-3" aria-label={t('common.like')} aria-pressed={heart} onClick={()=>onAction('like',item)}><HeartIcon size={15} filled={heart}/></button>
          <TrackStatus track={item} live={active&&player.isPlaying}/>
        </div>;
      })}
    </div>
  );

  if (!track && player.queue.length) {
    return <div className="flex h-full flex-col px-8 py-5">{queue}</div>;
  }
  if (!track) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-4 text-center">
        <div className="flex h-24 w-24 items-center justify-center rounded-full bg-panel text-accent"><PlayIcon size={40} /></div>
        <h2 className="text-2xl font-extrabold">{t('player.nothing')}</h2>
        <p className="max-w-sm text-sm text-dim">{t('player.nothingHint')}</p>
        <button onClick={onCollapse} className="rounded-pill bg-lime px-6 py-3 text-sm font-bold text-ink">{t('player.toLibrary')}</button>
      </div>
    );
  }

  const sourceLabel = player.via || SOURCE_META[track.source].label;
  const total=player.duration || track.duration;
  const deck=clip||studio&&!settings.separateArtwork&&settings.deck!=='record'&&settings.coverStyle!=='cassette'?'big':settings.deck;
  return <div className={studio?"now-view bits-scene-host":"now-view"} data-enter={enter||undefined} data-mix={mixing || undefined} data-side={settings.playerSide??'left'} data-deck={deck} data-playing={player.isPlaying} data-align={settings.titleAlign}>

    <div className="now-top">
      <div key={track.id} className="now-art" data-tilt-host onContextMenu={event => openMenu?.(event, track)}
        style={studio && settings.deck==='record' ? {'--record-turn':60/Math.max(1,settings.discSpeed??4)+'s'} as React.CSSProperties : undefined}
        data-stop={studio && (settings.discSpeed===0 || !moving) || undefined}>
        <button className="open-song" aria-label={t("common.lyrics")} onClick={()=>onAction("lyrics",track)} />
        <DesktopMotion.Provider value={null}>{!clip&&settings.coverStyle==='cassette'?<LotusTape art={customCover||track.artwork} artist={track.artist} title={track.title} active={player.isPlaying}/>:press&&(!deck||deck==="normal")?<Jewel priority art={customCover||track.artwork}/>:(        <TrackCover priority tilt="none" src={customCover||track.artwork} artist={track.artist} title={track.title} className="h-full w-full"/>)}</DesktopMotion.Provider>
        {clip&&<LocalClip clip={clip} player={player} tempo={settings.tempo}/>} 
        <div className="visualizer-overlay pointer-events-none absolute inset-0"/>
        {deck==='big'&&<button className="now-collapse" aria-label={t('player.collapse')} title={t('player.collapse')} onClick={onCollapse}><ChevronDownIcon size={21}/></button>}
        <button aria-label={t('common.playlist')} onClick={()=>onAction('playlist',track)}><PlusIcon size={22}/></button>
        <button aria-label={t('common.like')} aria-pressed={liked} onClick={()=>onAction('like',track)}><HeartIcon filled={liked} size={20}/></button>
      </div>
      {studio&&clip&&<ClipFullscreen/>}
      <div className="now-info">
        <div className="relative flex items-center justify-center">
          {deck!=='big'&&<button className="absolute left-0 p-2 text-dim" aria-label={t('player.collapse')} onClick={onCollapse}><ChevronDownIcon size={21}/></button>}
          {!studio&&<button className="now-count" onClick={()=>focused.current?.scrollIntoView({block:'nearest',behavior:reduced?'instant':'smooth'})}>
            <QueueIcon size={15}/>{t('common.queue')} <b><Metric value={player.queue.length}/></b>
          </button>}
        </div>
        <div className="min-w-0 text-center" onContextMenu={event => openMenu?.(event, track)}>
          <h1 className="truncate" title={track.title}>
            {track.title}
          </h1>
          <div className="mt-1 flex items-center justify-center gap-2 text-dim">
            <ArtistAvatar name={track.artist} size={22}/><span data-artist={track.artist} className="truncate">{track.artist}</span>
            <button aria-label={sourceLabel} onClick={()=>onAction('source',track)}><SourceBadge source={track.source} compact/></button>
          </div>
        </div>
        <div>
          <WaveVisualizer playing={player.isPlaying && (!studio || moving)} getAnalyser={player.getAnalyser} height={48} className="w-full"/>
          <WaveProgress interactive={!!studio} duration={total} variant={settings.progressStyle} key={track.id} playing={player.isPlaying && (!studio || moving)} progress={player.progress} onSeek={player.seek}/>
          <div className="flex justify-between font-pixel text-[9px] text-dim"><span>{press?<Matrix time={formatTime(player.currentTime)}/>:formatTime(player.currentTime)}</span><span>{press?<Matrix time={formatTime(total)}/>:formatTime(total)}</span></div>
        </div>
        <div className="deck-controls"><div className="deck-panel">
        <RubberSegment actions className="transport-v2">
          <button
            onClick={player.toggleShuffle}
            className={cn('flex h-10 w-10 items-center justify-center rounded-full transition', player.shuffle ? 'text-accent' : 'text-dim hover:text-white')}
            aria-label={t('common.shuffle')}
          >
            <ShuffleIcon size={22} />
          </button>
          <button onClick={() => void player.previous()} className="flex h-11 w-11 items-center justify-center rounded-full text-white hover:text-accent" aria-label={t('common.previous')}>
            <PrevIcon size={22} />
          </button>
          <Transport
            onClick={() => void player.toggle()}
            className="btn-glow flex h-12 w-12 items-center justify-center rounded-full bg-lime text-ink shadow-glow transition hover:scale-105"
            aria-label={player.isPlaying ? t('common.pause') : t('common.play')}
          >
            <MagneticContent enabled={!!studio} motion={moving}>{player.loading ? <span className="spin-slow h-7 w-7 rounded-full border-[3px] border-current/20 border-t-current" /> : player.isPlaying ? <PauseIcon size={23} /> : <PlayIcon size={23} />}</MagneticContent>
          </Transport>
          <button onClick={() => void player.next()} className="flex h-11 w-11 items-center justify-center rounded-full text-white hover:text-accent" aria-label={t('common.next')}>
            <NextIcon size={22} />
          </button>
          <button
            onClick={player.cycleRepeat}
            className={cn(
              'relative flex h-10 w-10 items-center justify-center rounded-full transition',
              player.repeat !== 'off' ? 'text-accent' : 'text-dim hover:text-white',
            )}
            aria-label={t('common.repeat')}
          >
            <RepeatIcon one={player.repeat === 'one'} size={22} />
          </button>

        </RubberSegment>
        <div className="volume-v2">
          <button aria-label={t('common.volume')} onClick={player.toggleMute}>{player.muted?<VolumeMuteIcon size={17}/>:<VolumeIcon size={17}/>}</button>
          {settings.karaokeVolume!==false && <VolumeSlider settings={settings} value={player.muted ? 0 : player.volume} onChange={player.setVolume} />}
          {([
            ['wave','Моя волна',SparklesIcon],['lyrics',t('common.lyrics'),MicIcon],['download',t('common.download'),DownloadIcon],
            ['hide','Не рекомендовать',DislikeIcon],['share',t('common.share'),ShareIcon],['source',t('common.source'),SourceIcon],
          ] as const).map(([action,label,Icon])=><button key={action} aria-label={label} onClick={()=>onAction(action,track)}><Icon size={17}/></button>)}
        </div>
      </div></div>
    </div></div>
    {studio && mixing ? <div className="now-queue bits-mix"><div className="queue-heading"><button onClick={()=>setMix(false)}><QueueIcon size={15}/>{t('common.queue')} <Metric value={player.queue.length}/></button></div><TonePanel analyser={player.getAnalyser} settings={settings} onChange={studio.change}/></div> : queue}
  </div>;
}
