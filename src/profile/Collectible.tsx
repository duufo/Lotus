import { useEffect, useRef, useState } from 'react';
import { acquireMedia } from './mediaCache';
import type { Art } from './catalog';

type MediaLayer = NonNullable<Art['media']>[number];
function Layer({ layer, freeze }: { layer: MediaLayer; freeze: boolean }) {
  const { file, position, once } = layer;
  const video = file.endsWith('.webm');
  const [url, setUrl] = useState('');
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let active = true;
    let url = '';
    const request = acquireMedia(file);
    request.result.then(blob => {
      if (!active) return;
      url = URL.createObjectURL(blob);
      setUrl(url);
    }).catch(() => { /* Keep the base profile usable offline. */ });
    return () => {
      active = false;
      request.release();
      if (url) URL.revokeObjectURL(url);
    };
  }, [file]);
  const src = url;
  useEffect(() => {
    const el = canvas.current;
    if (!freeze || !src || !el) return;
    const image = new Image();
    image.onload = () => {
      el.width = image.naturalWidth;
      el.height = image.naturalHeight;
      el.getContext('2d')?.drawImage(image, 0, 0);
    };
    image.src = src;
    return () => { image.onload = null; };
  }, [freeze, src]);
  if (!src) return null;
  if (freeze) return <canvas ref={canvas} />;
  if (video) return <video src={src} autoPlay loop muted playsInline />;
  if (position === 'full') {
    return <span className="lp-rails"><img alt="" src={src} /></span>;
  }
  return <img alt="" data-position={position} data-intro={once} src={src} />;
}

export function Collectible({ item, move }: { item: Art; move: boolean }) {
  const host = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(host.current!);
    return () => observer.disconnect();
  }, []);
  const layers = !move && item.still ? [{file: item.still, position: ''}] : item.media!;
  return (
    <span ref={host} aria-hidden className={'lp-art lp-collectible lp-' + item.kind} data-motion={move}>
      {visible && layers.map(layer => (
        <Layer key={layer.file} layer={layer} freeze={!move && !item.still && item.kind !== 'frame'} />
      ))}
    </span>
  );
}
