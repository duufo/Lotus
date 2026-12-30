import { Collectible } from './Collectible';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { byId, crop, type Media } from './catalog';
import type { Profile } from '../types';


const listeners = new Set<() => void>();
const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => {
    listeners.delete(f);
  };
};
const moving = () =>
  (localStorage.getItem('lotus.profile.motion') ??
    (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'off' : 'on')) === 'on';
export const useMotion = () => useSyncExternalStore(subscribe, moving, () => false);
export function motion(enabled: boolean) {
  localStorage.setItem('lotus.profile.motion', enabled ? 'on' : 'off');
  listeners.forEach((f) => f());
}
export function ArtCanvas({ id }: { id?: string }) {
  const move = useMotion();
  const item = id && byId.get(id);
  return item ? <Collectible key={item.id} item={item} move={move} /> : null;
}
export function Photo({ p, field }: { p: Profile; field: Media }) {
  const { x, y, zoom, opacity, shade } = crop(p, field);
  const move = useMotion();
  const [still, setStill] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const src = p[field];
  useEffect(() => setStill(false), [src, move]);
  if (!src) return null;
  const style = {
    objectPosition: x + '% ' + y + '%',
    transformOrigin: x + '% ' + y + '%',
    transform: 'scale(' + zoom / 100 + ')',
    opacity: opacity / 100,
    filter: 'brightness(' + (1 - shade / 100) + ')',
  };
  return (
    <span className="lp-photo">
      {!still && (
        <img
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          src={src}
          style={style}
          onLoad={(e) => {
            const el = canvas.current,
              img = e.currentTarget;
            if (!move && el) {
              el.width = img.naturalWidth;
              el.height = img.naturalHeight;
              el.getContext('2d')?.drawImage(img, 0, 0);
              setStill(true);
            }
          }}
        />
      )}{' '}
      {!move && <canvas ref={canvas} hidden={!still} style={style} />}
    </span>
  );
}
