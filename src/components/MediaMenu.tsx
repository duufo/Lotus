import {HardDriveDownload,FolderOpen,ListPlus} from './lucide';
import { createContext, useContext, useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useT } from '../i18n';
import type { Playlist, Track } from '../types';
import { SOURCE_META } from '../utils';
import { DesktopMotion } from './CoverTilt';
import { ChevronLeftIcon, DislikeIcon, DownloadIcon, HeartIcon, LibraryIcon, MicIcon,
  PlusIcon, QueueIcon, ShareIcon, SlidersIcon, SourceIcon, SparklesIcon, TrashIcon, UserIcon } from './icons';
import { PlaylistChoices } from './PlaylistModal';
import { ClipMenu } from './LocalClip';
import { TrackCover } from './TrackCover';

export type Collection = {
  kind: 'album' | 'playlist';
  title: string;
  artist?: string;
  artwork?: string;
  tracks: Track[];
};
export type MenuAction = 'like' | 'queue' | 'wave' | 'hide' | 'artist' | 'download' | 'cache'
  | 'share' | 'open' | 'remove' | 'lyrics' | 'create' | 'playlist';
export type MenuState = {
  x: number;
  y: number;
  trigger: HTMLElement;
  target: Track | Collection;
  tools?: () => void;
};
type OpenMenu = (event: MouseEvent<HTMLElement>, target: Track | Collection, tools?: () => void) => void;

export const MenuContext = createContext<OpenMenu | null>(null);
export const useMediaMenu = () => useContext(MenuContext);

export function menuAt(event: MouseEvent<HTMLElement>, target: Track | Collection, tools?: () => void): MenuState {
  event.preventDefault();
  event.stopPropagation();
  const trigger = (event.target as Element).closest<HTMLElement>('button,[tabindex]') ?? event.currentTarget;
  const rect = trigger.getBoundingClientRect();
  const atPointer = event.type === 'contextmenu' && (event.clientX || event.clientY);
  return {
    x: atPointer ? event.clientX : rect.left,
    y: atPointer ? event.clientY : rect.bottom + 5,
    trigger, target, tools
  };
}

export function MediaMenu({ menu, likedIds, playlists, current, onClose, onAction }: {
  menu: MenuState;
  likedIds: string[];
  playlists: Playlist[];
  current?: string;
  onClose: () => void;
  onAction: (action: MenuAction, playlistId?: string) => void;
}) {
  const { lang } = useT();
  const ru = lang === 'ru';
  const active = useContext(DesktopMotion);
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    const lock=(e:Event)=>{if(!ref.current?.contains(e.target as Node))e.preventDefault()};
    const keys=(e:KeyboardEvent)=>{if(['PageUp','PageDown','Home','End','ArrowDown','ArrowUp',' '].includes(e.key))lock(e)};
    window.addEventListener('wheel',lock,{passive:false,capture:true});
    window.addEventListener('touchmove',lock,{passive:false,capture:true});
    window.addEventListener('keydown',keys,true);
    return ()=>{
      window.removeEventListener('wheel',lock,true);
      window.removeEventListener('touchmove',lock,true);
      window.removeEventListener('keydown',keys,true);
    };
  },[]);
  const [choosing, choose] = useState(false);
  const { target, tools } = menu;
  const collection = 'tracks' in target ? target : null;
  const tracks = 'tracks' in target ? target.tracks : [target];
  const track = tracks[0];
  const artist = target.artist ?? [...new Set(tracks.map(item => item.artist))].slice(0, 3).join(', ');
  const artwork = target.artwork || track?.artwork;
  const liked = new Set(likedIds);
  const allLiked = !!track && tracks.every(item => liked.has(item.id));
  const album = collection?.kind === 'album';

  useLayoutEffect(() => {
    const node = ref.current!;
    const place = () => {
      const { offsetWidth: w, offsetHeight: h } = node;
      const left = Math.max(8, Math.min(menu.x, innerWidth - w - 8));
      const top = Math.max(8, Math.min(menu.y, innerHeight - h - 8));
      node.style.left = left + 'px';
      node.style.top = top + 'px';
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(node);
    const outside = (e: PointerEvent) => {
      if (!node.contains(e.target as Node)) onClose();
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      e.preventDefault();
      onClose();
      menu.trigger.focus({ preventScroll: true });
    };
    window.addEventListener('keydown', escape, true);
    document.addEventListener('pointerdown', outside, true);
    window.addEventListener('resize', place);
    window.addEventListener('blur', onClose);
    return () => {
      observer.disconnect();
      window.removeEventListener('keydown', escape, true);
      document.removeEventListener('pointerdown', outside, true);
      window.removeEventListener('resize', place);
      window.removeEventListener('blur', onClose);
    };
  }, [menu, onClose]);

  useLayoutEffect(() => {
    const node = ref.current!;
    node.scrollTop = 0;
    (node.querySelector<HTMLElement>(choosing ? '[role=listbox], [data-create]' : '[role=menuitem]') ?? node)
      .focus({ preventScroll: true });
  }, [choosing]);

  const row = (action: MenuAction, label: string, icon: ReactNode, extra?: string) =>
    <button type="button" role="menuitem" className={extra} onClick={() => onAction(action)}>{icon}{label}</button>;

  return createPortal(
    <><div aria-hidden="true" className="menu-frost" data-animate={active || undefined}/>
    <div className="media-menu" ref={ref} role={choosing ? 'group' : 'menu'} aria-label={target.title}
      data-animate={active || undefined} tabIndex={-1}
      onContextMenu={e => e.preventDefault()}
      onKeyDown={e => {
        if (e.key === 'ArrowLeft' && choosing) {
          e.preventDefault();
          choose(false);
          return;
        }
        if (e.key !== 'Tab' && (e.target as Element).closest('[role=listbox]')) return;
        const buttons = Array.from(e.currentTarget.querySelectorAll<HTMLElement>('button,[role=listbox]'));
        const i = buttons.indexOf(document.activeElement as HTMLElement);
        const dir = e.key === 'ArrowUp' || (e.key === 'Tab' && e.shiftKey) ? -1 : 1;
        if (['Tab','ArrowDown','ArrowUp','Home','End'].includes(e.key)) {
          e.preventDefault();
          const next = e.key === 'Home' ? 0 : e.key === 'End' ? buttons.length - 1 : (i + dir + buttons.length) % buttons.length;
          buttons[next]?.focus();
        }
      }}>
      <div className="media-menu-art">
        <TrackCover tilt="none" src={artwork} title={track?.title} artist={track?.artist} className="h-full w-full"/>
        <div><strong>{target.title}</strong><small>{artist || (ru ? 'Плейлист' : 'Playlist')}</small></div>
      </div>
      {choosing ? <div className="media-menu-items">
        <button onClick={() => choose(false)}><ChevronLeftIcon size={16}/>{ru ? 'В плейлист' : 'Add to playlist'}</button>
        <PlaylistChoices playlists={playlists} compact onAdd={id => onAction('playlist', id)}/>
        <button data-create onClick={() => onAction('create')}><PlusIcon size={16}/>{ru ? 'Новый плейлист' : 'New playlist'}</button>
      </div> : <div className="media-menu-items">
        {track && <>
          {row('like', allLiked ? (ru ? 'Убрать лайк' : 'Unlike') : (ru ? 'Нравится' : 'Like'), <HeartIcon filled={allLiked}/>)}
          <button role="menuitem" aria-haspopup="listbox" onClick={() => choose(true)}
            onKeyDown={e => { if (e.key === 'ArrowRight') { e.preventDefault(); choose(true); } }}>
            <ListPlus/>{ru ? 'В плейлист' : 'Add to playlist'}<ChevronLeftIcon className="menu-next"/>
          </button>
          {row('queue', ru ? 'В очередь' : 'Add to queue', <QueueIcon/>)}
          {row('wave', album ? (ru ? 'Волна по альбому' : 'Album radio') : collection
            ? (ru ? 'Волна по плейлисту' : 'Playlist radio') : (ru ? 'Волна по треку' : 'Track radio'), <SparklesIcon/>)}
          {row('hide', ru ? 'Не рекомендовать' : 'Don’t recommend', <DislikeIcon/>)}
          {(!collection || album || tracks.every(item => item.artist === track.artist)) && track.artist &&
            row('artist', ru ? 'К артисту' : 'Go to artist', <UserIcon/>)}
          {!collection && row('download', ru ? 'Скачать' : 'Download', <DownloadIcon/>)}
          {row('cache', ru ? 'Кэшировать' : 'Cache offline', <HardDriveDownload/>)}
        </>}
        {row('share', ru ? 'Поделиться' : 'Share', <ShareIcon/>)}
        {!collection && <>
          <div className="media-menu-rule"/>
          {current === track.id && row('lyrics', ru ? 'Текст песни' : 'Lyrics', <MicIcon/>)}
          {current===track.id&&<ClipMenu id={track.id} close={onClose} ru={ru}/>}
          {tools && <button role="menuitem" onClick={() => { onClose(); tools(); }}>
            <SlidersIcon/>{ru ? 'Управление плеером' : 'Player controls'}
          </button>}
          {row('open', track.source === 'local' ? (ru ? 'Показать в папке' : 'Show in folder')
            : (ru ? 'Открыть на ' : 'Open on ') + SOURCE_META[track.source].label, track.source==='local'?<FolderOpen/>:<SourceIcon/>)}
          {row('remove', ru ? 'Удалить из медиатеки' : 'Remove from library', <TrashIcon/>, 'media-remove')}
        </>}
      </div>}
    </div></>, menu.trigger.closest('dialog[open]') ?? document.body);
}
