import {Infinity as Infinite,X} from './lucide';
import { useMediaMenu } from './MediaMenu';
import { useReducedMotion } from './beta-ui/useReducedMotion'
import { MagneticContent } from './beta-ui/MagneticContent'
import { PlayerTools } from './beta-ui/PlayerTools'
import { Seek } from './beta-ui/Seek'
import {RubberSegment} from './beta-ui/RubberSegment'
import { VolumeSlider } from './VolumeSlider';
import {press,Matrix,Jewel} from '../press/Press';
import {createPortal} from 'react-dom';
import { motion } from 'motion/react';
import { travel } from './beta-ui/sharedLayout';
import {TonePanel} from './TonePanel';
import {DislikeIcon} from './icons';
import type { Settings } from '../types';

import { useState, useRef, useEffect, useId } from 'react';
import type { EqPreset, ProgressStyle } from '../types';
import type { PlayerApi } from '../hooks/usePlayer';
import { useT } from '../i18n';
import { cn, formatTime } from '../utils';
import { TrackCover } from './TrackCover';
import { ArtistAvatar } from './ArtistAvatar';
import {
  ExpandIcon,
  HeartIcon,
  MicIcon,
  MoonIcon,
  NextIcon,
  PauseIcon,
  PlayIcon,
  PrevIcon,
  QueueIcon,
  RepeatIcon,
  ShuffleIcon,
  SlidersIcon,
  SourceIcon,
  VolumeIcon,
  VolumeMuteIcon,
} from './icons';

export function MiniPlayer({
  animate = true, onSource,
  shellRef,
  settings,
  player,
  liked,
  onToggleLike,
  onOpenFull,
  onLyrics,
  progressStyle = 'wave',
  customCover = '',
  disliked, onDislike,
  onEq,
}: {
  animate?: boolean;
  onSource?: () => void;
  shellRef?: React.Ref<HTMLDivElement>;
  settings: Settings;
  player: PlayerApi;
  liked: boolean;
  onToggleLike: () => void;
  onOpenFull: () => void;
  onLyrics: () => void;
  progressStyle?: ProgressStyle;
  customCover?: string;
  disliked?:boolean;onDislike:()=>void;
  onEq:(patch:Partial<Settings>)=>void;
}) {
  const volumeId = useId();
  const volumeBox = useRef<HTMLDivElement>(null);
  const speaker = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const button = speaker.current;
    const box = volumeBox.current;
    if (!button || !box) return;
    const position = () => {
      const r = button.getBoundingClientRect();
      box.style.left = Math.max(6, Math.min(innerWidth - 60, r.left + r.width / 2 - 27)) + 'px';
      box.style.bottom = Math.max(6, innerHeight - r.top + 9) + 'px';
    };
    const wheel = (event: WheelEvent) => {
      if (!event.deltaY || event.ctrlKey) return;
      event.preventDefault();
      player.setVolume((player.muted ? 0 : player.volume) - Math.sign(event.deltaY)*0.03);
    };
    const opened = () => {
      if (box.matches(':popover-open')) {
        position();
        box.querySelector<HTMLElement>('[role=slider]')?.focus({preventScroll:true});
      }
    };
    box.addEventListener('beforetoggle',position);
    box.addEventListener('toggle', opened);
    button.addEventListener('wheel', wheel, {passive:false});
    box.addEventListener('wheel', wheel, {passive:false});
    window.addEventListener('resize',position);
    return () => {
      box.removeEventListener('beforetoggle',position);
      box.removeEventListener('toggle',opened);
      button.removeEventListener('wheel',wheel);
      box.removeEventListener('wheel',wheel);
      window.removeEventListener('resize',position);
    };
  },[player.volume,player.muted,player.setVolume,settings.miniButtons]);
  const openMenu = useMediaMenu();
  const { t } = useT();
  const visible=(id:import('../miniButtons').MiniButton)=>settings.miniButtons?.[id]!==false;
  const width=settings.miniWidth??(!settings.miniLayout||settings.miniLayout==='classic'||settings.miniLayout==='studio'?100:94);
  const reduced = useReducedMotion();
  const moving = animate && !reduced;
  const [panel, setPanel] = useState<'sleep' | 'eq' | null>(null);
  const track = player.current;
  if (!track) return null;

  const modes:readonly string[]=settings.miniModes??['fill'];
  const layout=settings.miniLayout==='studio'?'classic':settings.miniLayout??'classic';
  const artwork = customCover || track.artwork;
  const total = player.duration || track.duration || 0;
  const seek = (kind: 'line' | 'fill' | 'ring') =>
    <Seek key={track.id} kind={kind} progress={player.progress} duration={total} seek={player.seek}/>;
  const blur = Math.max(0, Math.min(settings.surfaceBlur ?? 14, 18));
  return (
    <div className="dock-bounds">
      <div data-bits ref={shellRef} data-blur={settings.miniBlur!==false} data-fill={settings.miniFill??'theme'} data-round={settings.miniRound} className="mini-shell fixed bottom-0 z-40" data-layout={layout} data-ring={modes.includes('ring')} data-playing={player.isPlaying}
        style={{
          width:width+'%',
          '--bits-progress': player.progress,
          '--elapsed': (player.progress*360)+'deg',
          '--mini-h': (settings.miniHeight ?? 96)+'px',
          '--mini-r': (settings.miniRadius ?? (settings.miniLayout==='classic'||!settings.miniLayout?0:36))+'px',
          '--mini-alpha': (settings.miniOpacity??86)/100,
        } as React.CSSProperties}>
        {settings.miniFill==='blur'&&<div className="dock-art"><TrackCover tilt="none" src={artwork} title={track.title} artist={track.artist} className="h-full w-full"/></div>}
        <motion.div aria-hidden="true" className="bits-plate" {...travel("plate",moving)}/>
        {settings.miniBlur!==false && settings.miniFill!=='empty' &&
          <div className="mini-backdrop" aria-hidden="true" style={{
            backdropFilter:`blur(${blur}px) saturate(160%)`, transform:'translateZ(0)', willChange:'transform'
          }}/>}
        {modes.includes('fill')&&<div className="dock-fill"/>}
        {modes.includes('line') ? seek('line') : modes.includes('fill') && seek('fill')}
        <div className="mini-inner relative flex items-center gap-5 px-5">
          {/* Левая колонка: обложка, трек, артист, лайк */}
          <div onContextMenu={event => openMenu?.(event, track)} className="flex w-[30%] min-w-0 max-w-[360px] items-center gap-3">
            <span className="dock-cover shrink-0"><button data-tilt-host data-spin={(settings.miniLayout==='vinyl'||!!settings.miniRound)&&settings.discSpeed!==0&&settings.animations!=='none'} data-active={player.isPlaying} style={{'--turn':60/Math.max(1,settings.discSpeed??4)+'s'} as React.CSSProperties} onClick={onOpenFull} className="cover-glow h-[58px] w-[58px] shrink-0 overflow-hidden rounded-xl" aria-label={t('common.expand')}>
              <TrackCover key={track.id} src={artwork} artist={track.artist} title={track.title} className="h-full w-full" />
            </button>{modes.includes('ring') && seek('ring')}</span>
            <div className="min-w-0 flex-1">
              <button key={track.id} onClick={onOpenFull} className="mini-title block w-full truncate text-left text-[14px] font-extrabold text-white">{track.title}</button>
              <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-[12px] text-dim">
                <ArtistAvatar name={track.artist} size={15} />
                <span data-artist={track.artist} className="truncate">{track.artist}</span>
              </span>
            </div>
            {visible("dislike") && <button
              onClick={onDislike} aria-pressed={disliked} className="mini-dislike" aria-label={disliked?'Вернуть в рекомендации':'Не нравится'}><DislikeIcon size={18}/></button>}
            {visible("like") && <button onClick={onToggleLike}
              className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition', liked ? 'text-accent' : 'text-dim hover:text-white')}
              aria-label={t('common.like')}
            >
              <HeartIcon size={19} filled={liked} className={liked ? 'heart-pop' : undefined} />
            </button>}
          </div>

          {/* Центральная колонка: управление + волнистый прогресс */}
          <div className="flex min-w-0 flex-1 flex-col items-center gap-0.5">
            <RubberSegment actions className="flex items-center gap-4">
              {visible("shuffle") && <button
                onClick={player.toggleShuffle}
                className={cn('relative flex h-9 w-9 items-center justify-center rounded-full transition', player.shuffle ? 'text-accent' : 'text-dim hover:text-white')}
                aria-label={t('common.shuffle')}
              >
                <ShuffleIcon size={18} />
                {player.shuffle && <span className="absolute bottom-0.5 h-1 w-1 rounded-full bg-lime" />}
              </button>}
              {visible("previous") && <button onClick={() => void player.previous()} className="flex h-9 w-9 items-center justify-center rounded-full text-white transition hover:text-accent" aria-label={t('common.previous')}>
                <PrevIcon size={22} />
              </button>}
              {visible("play") && <motion.button
                onClick={() => void player.toggle()}
                className="btn-glow flex h-11 w-11 items-center justify-center rounded-full bg-lime text-ink shadow-glow transition hover:scale-105"
                aria-label={player.isPlaying ? t('common.pause') : t('common.play')}
              >
                <MagneticContent enabled motion={moving}>{player.loading
                  ? <span className="spin-slow h-5 w-5 rounded-full border-[2.5px] border-ink/20 border-t-ink" />
                  : player.isPlaying ? <PauseIcon size={21} /> : <PlayIcon size={21} />}</MagneticContent>
              </motion.button>}
              {visible("next") && <button onClick={() => void player.next()} className="flex h-9 w-9 items-center justify-center rounded-full text-white transition hover:text-accent" aria-label={t('common.next')}>
                <NextIcon size={22} />
              </button>}
              {visible("repeat") && <button
                onClick={player.cycleRepeat}
                className={cn('relative flex h-9 w-9 items-center justify-center rounded-full transition', player.repeat !== 'off' ? 'text-accent' : 'text-dim hover:text-white')}
                aria-label={t('common.repeat')}
              >
                <RepeatIcon one={player.repeat === 'one'} size={18} />
              </button>}
            </RubberSegment>


          </div>

          {/* Правая колонка: текст, очередь, источник, громкость, полный плеер */}
          <div className="flex w-[30%] min-w-0 max-w-[400px] items-center justify-end gap-1">
            <PlayerTools track={track}>
            {visible("lyrics") && <button onClick={onLyrics} className="flex h-9 w-9 items-center justify-center rounded-full text-dim transition hover:text-white" aria-label={t('common.lyrics')}>
              <MicIcon size={18} />
            </button>}
            {visible("queue") && <button onClick={onOpenFull} className="flex h-9 w-9 items-center justify-center rounded-full text-dim transition hover:text-white" aria-label={t('player.nowPlaying')}>
              <QueueIcon size={18} />
            </button>}
            {visible("source") && <button
              onClick={onSource ?? (() => track.sourceUrl && void window.api.openExternal(track.sourceUrl))}
              className="flex h-9 w-9 items-center justify-center rounded-full text-dim transition hover:text-white"
              aria-label={t('common.source')}

            >
              <SourceIcon size={18} />

            </button>}
            {/* Таймер сна */}
            {visible("sleep") && <div className="relative">
              <button
                onClick={() => setPanel(panel === 'sleep' ? null : 'sleep')}
                className={cn('relative flex h-9 w-9 items-center justify-center rounded-full transition hover:text-white', player.sleepMode !== 'off' ? 'text-accent' : 'text-dim')}
                aria-label="Таймер сна"

              >
                <MoonIcon size={18} />
                {player.sleepMode !== 'off' && (
                  <span className="absolute right-0 top-0 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-lime px-1 font-pixel text-[7px] text-ink">
                    {player.sleepMode === 'track' ? <Infinite size={11}/> : player.sleepMode}
                  </span>
                )}
              </button>
              {panel === 'sleep' && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setPanel(null)} />
                  <div className="absolute bottom-[calc(100%+10px)] right-0 z-50 w-[210px] rounded-2xl border border-white/10 bg-panel p-2 shadow-card">
                    <p className="px-2 pb-1.5 text-[10px] font-extrabold uppercase tracking-[0.16em] text-dim">Таймер сна</p>
                    {([
                      { key: 'off', label: 'Выключен' },
                      { key: '15', label: '15 минут' },
                      { key: '30', label: '30 минут' },
                      { key: '60', label: '60 минут' },
                      { key: 'track', label: 'До конца трека' },
                    ] as const).map((option) => (
                      <button
                        key={option.key}
                        onClick={() => { player.setSleepMode(option.key); setPanel(null); }}
                        className={cn('flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-[12px] font-bold transition', player.sleepMode === option.key ? 'bg-lime/15 text-accent' : 'text-dim hover:bg-white/[0.06] hover:text-white')}
                      >
                        {option.label}
                        {player.sleepMode === option.key && <span className="h-1.5 w-1.5 rounded-full bg-lime" />}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>}

            {/* Эквалайзер */}
            {visible("tone") && <div className="relative">
              <button
                onClick={() => setPanel(panel === 'eq' ? null : 'eq')}
                className={cn('flex h-9 w-9 items-center justify-center rounded-full transition hover:text-white', (settings.tempo??1)!==1 || settings.eqEnabled!==false&&(settings.eqBands?.some(Boolean) || settings.eqBass || settings.eqVocal || settings.eqTreble) ? 'text-accent' : 'text-dim')}
                aria-label="Эквалайзер и темп"

              >
                <SlidersIcon size={18} />
              </button>
              {panel==='eq'&&createPortal(<div className="tone-layer" onClick={()=>setPanel(null)} onKeyDown={e=>{if(e.key==='Escape')setPanel(null)}}>
                <section role="dialog" aria-label="Эквалайзер и темп" onClick={e=>e.stopPropagation()}>
                  <button autoFocus className="tone-close" aria-label="Закрыть" onClick={()=>setPanel(null)}><X size={16} className="inline-block align-middle shrink-0"/></button>
                  <TonePanel analyser={player.getAnalyser} settings={settings} onChange={onEq}/>
                </section>
              </div>,document.body)}
            </div>}

            {visible("expand") && <button onClick={onOpenFull} className="ml-1 flex h-9 w-9 items-center justify-center rounded-full text-dim transition hover:text-white" aria-label={t('common.expand')}>
              <ExpandIcon size={18} />
            </button>}
            </PlayerTools>
            {(visible("mute") || visible("volume")) && <button ref={speaker} className="dock-speaker"
              popoverTarget={visible("volume") ? volumeId : undefined}
              onClick={visible("volume") ? undefined : player.toggleMute}
              aria-label={visible("volume") ? t('common.volume') : player.muted ? t('common.unmute') : t('common.mute')}
             >
              {player.muted || !player.volume ? <VolumeMuteIcon size={19}/> : <VolumeIcon size={19}/>}
            </button>}
            {visible("volume") && <div popover="auto" ref={volumeBox} id={volumeId} className="volume-pop">
              <output>{Math.round((player.muted ? 0 : player.volume)*100)}%</output>
              <div className="volume-axis"><VolumeSlider vertical settings={settings} value={player.muted ? 0 : player.volume} onChange={player.setVolume}/></div>
              {visible("mute") && <button onClick={player.toggleMute} aria-label={player.muted?t('common.unmute'):t('common.mute')}>
                {player.muted?<VolumeMuteIcon size={17}/>:<VolumeIcon size={17}/>}
              </button>}
            </div>}
          </div>
        </div>
      </div>


    </div>
  );
}
