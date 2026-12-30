import {trackPress} from '../mobile/trackPress';
import {TrackStatus} from '../components/TrackStatus';
import {playIntent} from '../hooks/playIntent';
import { useMediaMenu } from './MediaMenu';
import { useEffect, useRef, useState } from 'react';
import type { Track } from '../types';
import { cn, SOURCE_META } from '../utils';
import { DislikeIcon, DownloadIcon, HeartIcon, MoreIcon, PlaylistIcon, SourceIcon, SparklesIcon, TrashIcon } from './icons';
import { TrackCover } from './TrackCover';
import { ArtistAvatar } from './ArtistAvatar';

export type RowAction = 'hide' | 'like' | 'playlist' | 'remove' | 'open' | 'download' | 'wave';

export function TrackRow({
  track,
  active,
  playing,
  liked,
  onPlay,
  onAction,
  size = 'normal',
}: {
  track: Track;
  active: boolean;
  playing: boolean;
  liked: boolean;
  onPlay: (track: Track) => void;
  onAction: (action: RowAction, track: Track) => void;
  size?: 'normal' | 'large';
}) {
  const openMenu = useMediaMenu();
  const large = size === 'large';
  return (
    <div {...trackPress(track)}
      onContextMenu={event => openMenu?.(event, track)}
      data-current={active || undefined}
      onClick={e=>{if(window.lotusNative&&!(e.target as Element).closest('button,a,input,[role=menu]'))onPlay(track)}}
      className={cn(
        'track-enter lift group relative flex items-center rounded-row border transition-colors',
        large ? 'gap-4 px-4 py-3' : 'gap-3 px-3 py-2.5',
        active
          ? 'border-transparent bg-transparent'
          : 'border-white/[0.04] bg-panel/70 hover:border-white/10 hover:bg-panel2',
      )}
    >
      <button
        {...playIntent(track)} data-tilt-host className={cn('row-cover relative shrink-0 overflow-hidden bg-gradient-to-br from-indigo-500/60 to-fuchsia-600/40', large ? 'h-16 w-16 rounded-2xl' : 'h-12 w-12 rounded-xl')}
        onClick={() => onPlay(track)}
        aria-label={`Воспроизвести ${track.title}`}
      >
        <TrackCover thumbnail={typeof window!=='undefined'&&!!window.lotusNative} src={track.artwork} artist={track.artist} title={track.title} className="h-full w-full" />
      </button>

      <button {...playIntent(track)} className="min-w-0 flex-1 text-left" onClick={() => onPlay(track)}>
        <div className={cn('truncate font-bold text-white', large ? 'text-[16px]' : 'text-[14px]')}>{track.title}</div>
        <div className={cn('mt-0.5 flex min-w-0 items-center gap-1.5 text-dim', large ? 'text-[13px]' : 'text-[12px]')}>
          <ArtistAvatar name={track.artist} size={large ? 17 : 15} />
          <span data-artist={track.artist} className="truncate">
            {track.artist}
          </span>
          {!!track.versions?.length&&<span className="shrink-0 rounded-full bg-white/10 px-1.5 text-[10px]" title={[track,...track.versions].map(t=>SOURCE_META[t.source]?.label??t.source).join(' · ')}>+{track.versions.length}</span>}
        </div>
      </button>

      <button className="p-2 text-dim hover:text-accent" aria-label={liked?'Убрать из любимых':'В любимые'} onClick={()=>onAction('like',track)}>
        <HeartIcon size={16} filled={liked} className={liked?'text-white':''}/>
      </button>
      <TrackStatus track={track} live={active&&playing}/>

      {openMenu ? (
        <button
          className="flex h-8 w-8 items-center justify-center rounded-full text-dim transition hover:bg-white/10 hover:text-white"
          aria-haspopup="menu" aria-label="Действия с треком"
          onClick={event => openMenu(event, track)}
        >
          <MoreIcon size={19}/>
        </button>
      ) : <MobileRowActions track={track} liked={liked} onAction={onAction}/>}
    </div>
  );
}

function MobileRowActions({ track, liked, onAction }: {
  track: Track;
  liked: boolean;
  onAction: (action: RowAction, track: Track) => void;
}) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const actions: Array<{ key: RowAction; label: string; icon: React.ReactNode }> = !open ? [] : [
    { key: 'wave', label: 'Волна по этому треку', icon: <SparklesIcon size={15} /> },
    { key: 'like', label: liked ? 'Убрать лайк' : 'Лайк', icon: <HeartIcon size={15} filled={liked} className={liked ? 'heart-pop' : undefined} /> },
    { key: 'playlist', label: 'В плейлист', icon: <PlaylistIcon size={15} /> },
    { key: 'download', label: 'Скачать', icon: <DownloadIcon size={15} /> },
    { key: 'open', label: `Открыть на ${SOURCE_META[track.source].label}`, icon: <SourceIcon size={15} /> },
    { key: 'hide', label: 'Не рекомендовать', icon: <DislikeIcon size={15} /> },
    { key: 'remove', label: 'Удалить из медиатеки', icon: <TrashIcon size={15} /> },
  ];

  return (
    <div className="relative" ref={menuRef}>
      <button
        className="flex h-8 w-8 items-center justify-center rounded-full text-dim transition hover:bg-white/10 hover:text-white"
        onClick={() => setOpen(value => !value)}
        aria-label="Действия с треком"
      >
        <MoreIcon size={19} />
      </button>
      {open && (
        <div className="absolute right-0 top-9 z-30 w-60 overflow-hidden rounded-2xl border border-white/10 bg-panel2 py-1.5 shadow-card">
          {actions.map((action) => (
            <button
              key={action.key}
              className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[12px] text-white/80 hover:bg-white/[0.07] hover:text-white"
              onClick={() => {
                onAction(action.key, track);
                setOpen(false);
              }}
            >
              <span className={action.key === 'remove' ? 'text-red-400' : 'text-accent'}>{action.icon}</span>
              {action.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
