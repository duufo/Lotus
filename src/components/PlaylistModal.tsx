import { useContext } from 'react'
import { Presentation } from './beta-ui/Presentation'
import { DesktopMotion } from './CoverTilt'
import { TrackCover } from './TrackCover'
import AnimatedList from './AnimatedList'
import { useState } from 'react';
import type { Playlist } from '../types';
import { cn } from '../utils';
import { CloseIcon, PlusIcon } from './icons';

const COVERS = [
  'linear-gradient(135deg,#5B4BE0,#1D2B6B)',
  'linear-gradient(135deg,#D4FF33,#4C7A12)',
  'linear-gradient(135deg,#F857A6,#4A2C82)',
  'linear-gradient(135deg,#1FA2FF,#12D8FA)',
  'linear-gradient(135deg,#8E2B7A,#1C6F8C)',
];

export function PlaylistModal({
  mode,
  playlists,
  onClose,
  onCreate,
  onAdd,
  onNew,
}: {
  mode: 'create' | 'add';
  playlists: Playlist[];
  onClose: () => void;
  onCreate?: (name: string, cover: string) => void;
  onAdd?: (playlistId: string) => void;
  onNew?: () => void;
}) {
  const [name, setName] = useState('');
  const [cover, setCover] = useState(COVERS[0]!);

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 isolate" onMouseDown={onClose}>

      <div
        className="w-[420px] max-w-[92vw] rounded-card border border-white/10 bg-panel p-6 shadow-card fade-up"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="mb-5 flex items-center justify-between">
          <h3 className="text-lg font-extrabold">{mode === 'create' ? 'Новый плейлист' : 'Добавить в плейлист'}</h3>
          <button onClick={onClose} className="text-dim hover:text-white" aria-label="Закрыть"><CloseIcon size={18} /></button>
        </div>

        {mode === 'create' ? (
          <>
            <div className="mb-4 h-28 rounded-2xl" style={{ background: cover }} />
            <div className="mb-3 flex gap-2">
              {COVERS.map((item) => (
                <button
                  key={item}
                  onClick={() => setCover(item)}
                  className={cn('h-9 w-9 rounded-lg transition', cover === item ? 'ring-2 ring-lime ring-offset-2 ring-offset-panel' : 'opacity-70 hover:opacity-100')}
                  style={{ background: item }}
                  aria-label="Выбрать обложку"
                />
              ))}
            </div>
            <input
              autoFocus
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Название плейлиста"
              className="w-full rounded-xl border border-white/10 bg-panel2 px-4 py-3 text-sm text-white outline-none placeholder:text-dim focus:border-lime/50"
              onKeyDown={(event) => {
                if (event.key === 'Enter' && name.trim()) onCreate?.(name.trim(), cover);
              }}
            />
            <button
              disabled={!name.trim()}
              onClick={() => onCreate?.(name.trim(), cover)}
              className="mt-4 w-full rounded-xl bg-lime py-3 text-sm font-extrabold text-ink transition disabled:opacity-40"
            >
              Создать плейлист
            </button>
          </>
        ) : (
          <div className="max-h-[340px] space-y-2 overflow-y-auto">
            {playlists.length === 0 && <p className="py-6 text-center text-sm text-dim">Сначала создайте плейлист</p>}
            <PlaylistChoices playlists={playlists} onAdd={onAdd}/>
            <button
              onClick={onNew ?? onClose}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-white/15 py-3 text-sm text-dim hover:text-white"
            >
              <PlusIcon size={16} /> Новый плейлист
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export function PlaylistChoices({ playlists, onAdd, compact = false }: {
  playlists: Playlist[];
  onAdd?: (id: string) => void;
  compact?: boolean;
}) {
  const mode = useContext(Presentation)
  const animated = useContext(DesktopMotion) ?? mode !== 'off'
  if (!playlists.length) return null
  return <AnimatedList width="100%" maxHeight={compact ? 'min(265px, 46vh)' : 275} className="playlist-choices"
    frame={false} selectOnHover={compact} showGradients={false} animateOnce stagger={0.018}
    gap={compact ? 2 : 8} radius={compact ? 9 : 14} initialSelectedIndex={compact ? 0 : -1}
    theme={!compact && mode === 'light' ? 'light' : 'dark'} animation={animated ? 'slide' : 'none'}
    items={playlists.map(p => ({id:p.id, title:p.name, meta:p.trackIds.length+' тр.',
      icon:<TrackCover src={p.artwork || COVERS[0]} className={compact ? 'h-7 w-7 rounded-md shrink-0' : 'h-9 w-9 rounded-lg'}/>}))}
    renderItem={compact ? (entry, i) => <>{typeof entry !== 'string' && entry.icon}
      <span className="min-w-0 flex-1 truncate">{playlists[i].name}</span>
      <small className="opacity-60">{playlists[i].trackIds.length}</small></> : undefined}
    onItemSelect={(_, i) => onAdd?.(playlists[i].id)}/>
}
