import {useEffect,useRef} from 'react';
import type {Settings} from '../types';

export function PhoneSpectrum({style='bars',playing}:{style:Settings['spectrum'];playing:boolean}){
 const ref=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
  const canvas=ref.current,ctx=canvas?.getContext('2d');
  if(!canvas||!ctx||style==='off')return;
  ctx.setTransform(2,0,0,2,0,0);
  const ink=getComputedStyle(canvas).color;
  const levels=new Float32Array(24),target=new Float32Array(24);
  let frame=0,last=0,previous=0,active=false;
  const receive=(event:Event)=>{
   const bins=(event as CustomEvent<number[]>).detail;
   for(let i=0;i<24;i++)target[i]=(bins[i]||0)/255;
   last=performance.now();
   if(active&&!frame)frame=requestAnimationFrame(paint);
  };
  function enabled(){
   const next=playing&&!document.hidden&&!!canvas?.clientWidth;
   if(active===next)return;
   active=next;
   window.lotusNative?.watchSpectrum?.(active);
   if(!active){cancelAnimationFrame(frame);frame=0;previous=0}
  }
  function paint(now:number){
   frame=0;
   if(previous&&now-previous<15){frame=requestAnimationFrame(paint);return}
   const dt=previous?Math.min(80,now-previous):16;
   previous=now;
   const attack=1-Math.exp(-dt/21),release=1-Math.exp(-dt/96);
   const c=ctx!;
   c.clearRect(0,0,240,36);
   c.strokeStyle=c.fillStyle=ink;c.globalAlpha=.85;
   c.lineWidth=style==='curve'?2:4;c.lineCap='round';c.lineJoin='round';
   c.beginPath();
   for(let i=0;i<24;i++){
    const value=playing&&now-last<240?target[i]:0;
    levels[i]+=(value-levels[i])*(value>levels[i]?attack:release);
    const x=5+i*10,h=levels[i]*15;
    if(style==='curve')c.lineTo(x,29-h*1.6);
    else if(style==='dots'){for(let j=0;j<=h;j+=5){c.fillRect(x-1.6,16-j,3.2,3.2);if(j)c.fillRect(x-1.6,16+j,3.2,3.2)}}
    else if(style==='mirror'){c.moveTo(x,18-h);c.lineTo(x,18+h+.1)}
    else{c.moveTo(x,32);c.lineTo(x,31-h*1.85)}
   }
   c.stroke();
   if(active&&last&&now-last<800)frame=requestAnimationFrame(paint);
  }
  window.addEventListener('lotus-spectrum',receive);
  document.addEventListener('visibilitychange',enabled);
  const observer=new ResizeObserver(enabled);observer.observe(canvas);
  enabled();paint(performance.now());
  return ()=>{
   observer.disconnect();cancelAnimationFrame(frame);
   window.removeEventListener('lotus-spectrum',receive);
   document.removeEventListener('visibilitychange',enabled);
   window.lotusNative?.watchSpectrum?.(false);
  };
 },[style,playing]);
 return style==='off'?null:<canvas ref={ref} width={480} height={72} className="ph-spectrum" aria-hidden="true"/>;
}
