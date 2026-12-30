import {watchForeground} from '../foreground';
import { useEffect, useRef } from 'react';
import { useT } from '../i18n';
import type { ProgressStyle } from '../types';
import { cn, formatTime } from '../utils';

/**
 * Прогресс-бар мини-плеера: «Волна» (медленная Material You синусоида),
 * «Обычный» (классическая линия) и «Точечный» (компактный матричный эквалайзер).
 * Клик и перетаскивание перематывают трек.
 */
export function WaveProgress({
  interactive = false, duration = 0,
  progress,
  playing,
  onSeek,
  variant = 'wave',
  className,
}: {
  interactive?: boolean; duration?: number;
  progress: number;
  playing: boolean;
  onSeek: (ratio: number) => void;
  variant?: ProgressStyle;
  className?: string;
}) {
  const { t } = useT();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const progressRef = useRef(progress);
  progressRef.current = progress;
  const playingRef = useRef(playing);
  playingRef.current = playing;
  const variantRef = useRef(variant);
  variantRef.current = variant;
  const wake=useRef(()=>{});
  useEffect(()=>wake.current(),[progress,variant,playing]);
  const dragRef = useRef<number | null>(null);
  const cursor = useRef<number | null>(null);
  const marker = useRef<HTMLOutputElement>(null);
  const hover = (ratio: number | null) => {
    if (!interactive || !marker.current) return;
    cursor.current = ratio;
    marker.current.hidden = ratio === null;
    if (ratio !== null) {
      marker.current.style.left = Math.max(6, Math.min(94, ratio * 100)) + '%';
      marker.current.value = duration ? formatTime(duration * ratio) : Math.round(100 * ratio) + '%';
    }
    wake.current();
  };
  const cancel = () => {
    dragRef.current = null;
    displayRef.current = progressRef.current;
    hover(null);
    wake.current();
  };
  const displayRef = useRef(progress);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext('2d');
    if (!context) return;

    let dpr = 1;
    let width = 0;
    let height = 0;
    let frame = 0;
    let active=false;
    const schedule=()=>{if(active&&!frame)frame=requestAnimationFrame(draw)};
    let phase = 0, amplitude = 0, last = performance.now();

    const phoneDeck=!!canvas.closest('.ph-full,.design-reel');
    const accent=getComputedStyle(canvas).getPropertyValue('--c-white').trim() || '250 250 250';
    const trackColor='rgb('+accent+' / .35)';
    const played='rgb('+accent+')';

    const resize = () => {
      const density = Math.min(2, window.devicePixelRatio || 1);
      if(width===canvas.clientWidth&&height===canvas.clientHeight&&density===dpr)return;
      dpr = density;
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const redraw = ()=>{resize();schedule()};
    const observer = new ResizeObserver(redraw);
    window.addEventListener("resize",redraw);
    observer.observe(canvas);

    const lens = (px:number) => cursor.current === null ? 0 : Math.exp(-(((px - cursor.current * width) / 23) ** 2));
    const drawDots=(ratio:number)=>{
      const count=Math.max(2,Math.floor(width/8));
      const head=Math.round((count-1)*ratio);
      for(let i=0;i<count;i++){
        context.beginPath();
        context.arc(4+i*(width-8)/(count-1),height/2,(i<=head?2.45:1.75)+1.4*lens(i*8),0,Math.PI*2);
        context.fillStyle=i<=head?played:trackColor;
        context.fill();
      }
    };
    let previous='';
    const draw = () => {
      frame=0;
      const now = performance.now();
      const dt = Math.min(.1, (now - last) / 1000);
      last = now;
      amplitude += ((playingRef.current ? 3.8 : 0) - amplitude) * (1 - Math.exp(-16 * dt));
      if (playingRef.current) phase += dt * 3.3;


      const target = dragRef.current ?? progressRef.current;
      if (dragRef.current !== null || Math.abs(target - displayRef.current) > .05) displayRef.current = target;
      else displayRef.current += (target - displayRef.current) * (1 - Math.exp(-17 * dt));
      const ratio = Math.max(0, Math.min(1, displayRef.current));
      const moving=variantRef.current==='wave'&&(playingRef.current||amplitude>.01);
      if(moving||Math.abs(target-ratio)*width>.15)schedule();
      const key=Math.round(ratio*width*4)+':'+width+':'+height+variantRef.current+':'+cursor.current+':'+dpr;
      if(key===previous&&!moving)return;
      previous=key;
      const x = ratio * width;
      const middle = height / 2;

      context.clearRect(0, 0, width, height);
      const mode = variantRef.current;
      context.shadowBlur=0;
      if(cursor.current !== null){
        const at = cursor.current * width;
        context.fillStyle = played;
        context.fillRect(at-1, middle-9, 2, 18);
      }

      if(mode==='segments'){
        context.shadowBlur=0;
        const stride=phoneDeck?Math.max(4,Math.round(width/48)):12;
        for(let i=0;i<width;i+=stride){
          context.fillStyle=i<x?played:trackColor;
          const h=phoneDeck?3+Math.abs(Math.sin(i*.27)*3+Math.cos(i*.05)*2):2+5*lens(i);
          context.beginPath();context.roundRect(i,middle-h,Math.min(phoneDeck?stride*.52:9,width-i),2*h,2);context.fill();
        }
        return;
      }
      if (mode === 'dots') {
        drawDots(ratio);
        
        return;
      }

      context.shadowBlur = 0;
      // оставшаяся часть
      context.strokeStyle = trackColor;
      context.lineWidth = mode==='slim'?1.5:phoneDeck&&mode==='line'?6:3;
      context.lineCap = 'round';
      context.beginPath();
      context.moveTo(x, middle);
      context.lineTo(width, middle);
      context.stroke();

      if (mode === 'neon') { context.shadowColor = played; context.shadowBlur = 9; }
      // пройденная часть
      context.strokeStyle = played;
      context.lineWidth = mode==='slim'?1.5:phoneDeck&&mode==='line'?6:3.2;
      context.beginPath();
      if (mode === 'wave') {
        for (let px = 0; px <= x; px += 1.5) {
          const envelope = Math.min(1, px / 12, (x - px) / 12);
          const py = middle + Math.sin(px / 11 + phase) * (amplitude + 4*lens(px)) * envelope;
          if (px === 0) context.moveTo(px, py);
          else context.lineTo(px, py);
        }
      } else {
        context.moveTo(0, middle);
        context.lineTo(x, middle);
      }
      context.stroke();
      if(phoneDeck&&mode==='slim'){
        context.fillStyle=played;
        context.beginPath();context.arc(Math.min(width-5,Math.max(5,x)),middle,4.5,0,Math.PI*2);context.fill();
      }
    };
    wake.current=schedule;
    const stop=watchForeground(visible=>{
      active=visible;
      cancelAnimationFrame(frame);
      frame=0;
      if(active){displayRef.current=progressRef.current;schedule()}
    });

    return () => {
      stop();
      wake.current=()=>{};
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("resize",redraw);
    };
  }, []);

  const ratioFromEvent = (event: React.PointerEvent<HTMLDivElement>): number => {
    const rect = wrapRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return 0;
    return Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
  };

  return (
    <div
      ref={wrapRef}
      role="slider" tabIndex={0} aria-label={t('player.progress')}
      aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}
      onKeyDown={event => {
        if (event.key === 'Escape' && dragRef.current!==null) {
          event.preventDefault();
          event.stopPropagation();
          return cancel();
        }
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        onSeek(event.key === 'Home' ? 0 : event.key === 'End' ? 1 : Math.max(0, Math.min(1, progress + (event.key === 'ArrowRight' ? .01 : -.01))));
      }}
      className={cn('cursor-pointer touch-none select-none py-1.5', interactive && 'relative', className)}
      onPointerDown={(event) => {
        if (!event.isPrimary || event.button!==0) return;
        hover(ratioFromEvent(event));
        event.currentTarget.focus({preventScroll:true});
        event.currentTarget.setPointerCapture(event.pointerId);
        dragRef.current = ratioFromEvent(event);
        displayRef.current = dragRef.current;wake.current();
      }}
      onPointerMove={(event) => {
        if(!event.isPrimary || (!interactive && dragRef.current===null))return;
        const ratio=ratioFromEvent(event);
        hover(ratio);
        if (dragRef.current === null) return;
        dragRef.current = ratio;
        displayRef.current = dragRef.current;wake.current();
      }}
      onPointerUp={(event) => {
        if(!event.isPrimary)return;
        if(event.pointerType!=="mouse")hover(null);
        if (dragRef.current !== null) onSeek(ratioFromEvent(event));
        dragRef.current = null;wake.current();
        event.currentTarget.releasePointerCapture(event.pointerId);
      }}
      onPointerLeave={()=>{if(dragRef.current===null)hover(null)}}
      onLostPointerCapture={()=>{if(dragRef.current!==null)cancel()}}
      onPointerCancel={cancel}
    >
      {interactive && <output aria-hidden="true" hidden className="bits-time" ref={marker}/>}
      <canvas ref={canvasRef} className="h-[22px] w-full" />
    </div>
  );
}
