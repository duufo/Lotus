import { useRef, useEffect, useState } from 'react';
import { cn } from '../utils';

// Кэш на уровне модуля: один запрос на артиста за сессию, повторные рендеры бесплатны.
const photoCache = new Map<string, Promise<string>>();

function loadPhoto(name: string): Promise<string> {
  const key = name.trim().toLowerCase();
  if (!photoCache.has(key)) {
    if(photoCache.size>=64)photoCache.delete(photoCache.keys().next().value!);
    photoCache.set(key, window.api.getArtistPhoto(name).catch(() => ''));
  }
  return photoCache.get(key)!;
}

/** Маленький круглый аватар исполнителя (Deezer), с фолбэком-инициалом. */
export function ArtistAvatar({ name, size = 18, className, src }: { src?:string; name: string; size?: number; className?: string }) {
  const ref=useRef<HTMLSpanElement>(null);
  const [photo, setPhoto] = useState(src||'');

  useEffect(() => {
    let cancelled = false;
    setPhoto(src||'');
    if(src)return;
    if (!name.trim()) return undefined;
    const observer=new IntersectionObserver(([entry])=>{
      if(!entry.isIntersecting||cancelled)return;
      observer.disconnect();
      void loadPhoto(name).then((url) => { if (!cancelled) setPhoto(url); });
    },{rootMargin:'140px'});
    const node=ref.current;
    if(node)observer.observe(node);
    return () => { cancelled = true;observer.disconnect() };
  }, [name,src]);

  const style = { width: size, height: size, fontSize: Math.max(8, Math.round(size * 0.5)) };

  if (photo) {
    return (
      <img ref={ref as React.RefObject<HTMLImageElement>}
        src={photo}
        alt=""
        data-artist={name} style={style}
        loading="lazy"
        draggable={false}
        onError={() => setPhoto('')}
        className={cn('shrink-0 rounded-full bg-white/10 object-cover', className)}
      />
    );
  }
  return (
    <span ref={ref}
      data-artist={name} style={style}
      aria-hidden="true"
      className={cn('flex shrink-0 items-center justify-center rounded-full bg-white/[0.1] font-extrabold uppercase text-accent', className)}
    >
      {name.trim().slice(0, 1) || '?'}
    </span>
  );
}
