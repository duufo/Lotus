import {memo,useEffect,useLayoutEffect,useRef,useState,type CSSProperties} from 'react';
import type {Settings} from '../types';

type Texture={key:string;canvas:HTMLCanvasElement};
const cache=new Map<string,Texture>();
let serial=0;
function surface(w:number,h:number){
 const canvas=document.createElement('canvas');
 canvas.width=w;canvas.height=h;
 const ctx=canvas.getContext('2d');
 if(!ctx)throw Error('Canvas unavailable');
 return ctx;
}

// Compose both halves before filtering. Reflected padding keeps the blur kernel
// away from transparent pixels, including at the four corners.
function prepare(photo:HTMLImageElement,width:number,height:number,mirror:boolean,blur:number){
 const scale=Math.min(2,(blur>=10?320:blur>0?640:1440)/Math.max(width,height));
 const w=Math.max(2,2*Math.round(width*scale/2)),h=Math.max(1,Math.round(height*scale));
 const part=mirror?w/2:w;
 const k=Math.max(part/photo.naturalWidth,h/photo.naturalHeight);
 const sw=part/k,sh=h/k;
 const raw=surface(w,h);
 raw.drawImage(photo,(photo.naturalWidth-sw)*(mirror ? .7 : .5),(photo.naturalHeight-sh)/2,sw,sh,0,0,part,h);
 if(mirror){
  raw.translate(w,0);raw.scale(-1,1);
  raw.drawImage(raw.canvas,0,0,part,h,0,0,part,h);
 }
 if(!blur)return raw.canvas;
 const radius=blur*scale,pad=Math.ceil(radius*3);
 const padded=surface(w+2*pad,h+2*pad);
 for(let y=-Math.ceil(pad/h);y<=Math.ceil(pad/h);y++){
  for(let x=-Math.ceil(pad/w);x<=Math.ceil(pad/w);x++){
   const flipX=Math.abs(x%2),flipY=Math.abs(y%2);
   padded.setTransform(1-2*flipX,0,0,1-2*flipY,pad+(x+flipX)*w,pad+(y+flipY)*h);
   padded.drawImage(raw.canvas,0,0);
  }
 }
 const result=surface(w,h);
 result.filter='blur('+radius+'px)';
 result.drawImage(padded.canvas,-pad,-pad);
 return result.canvas;
}

const Layer=memo(function Layer({texture,out}:{texture:Texture;out:boolean}){
 const ref=useRef<HTMLCanvasElement>(null);
 useLayoutEffect(()=>{
  ref.current?.getContext('2d')?.drawImage(texture.canvas,0,0);
 },[texture]);
 return <div className="scene-layer" data-out={out}>
  <canvas ref={ref} width={texture.canvas.width} height={texture.canvas.height}/>
 </div>
});

export const PlayerScene=memo(function PlayerScene({s,image,preview=false}:{s:Settings;image?:string;preview?:boolean}){
 const style=s.phoneBackground??'tint';
 const source=style==='none'||style==='color'?'':s.phoneImage||image;
 const mirror=style==='combined'||style==='aurora';
 const blur=s.phoneEffect==='blur'?32:style==='artwork'?0:style==='aurora'?55:24;
 const ref=useRef<HTMLDivElement>(null);
 const [layers,set]=useState<Texture[]>([]);
 const [failed,fail]=useState('');
 const enabled=style!=='none'&&style!=='color';
 useLayoutEffect(()=>{
  const box=ref.current;
  if(!box||!source){set([]);return}
  let epoch=0,timer=0,photo:HTMLImageElement|undefined;
  function size(){
   const w=box!.clientWidth,h=box!.clientHeight;
   if(!w||!h)return;
   // At ±12 degrees each axis needs cos(a) + aspect * sin(a).
   box!.style.setProperty('--orbit',String(1.02+.21*Math.max(w/h,h/w)));
   const key=[w,h,mirror,blur,source].join('|');
   const id=++epoch;
   photo?.removeAttribute('src');
   clearTimeout(timer);
   function commit(texture:Texture){
    fail('');
    set(old=>old[0]===texture?old:[texture,...old.slice(0,1)]);
   }
   const ready=cache.get(key);
   if(ready){commit(ready);return}
   timer=window.setTimeout(async()=>{
    const img=photo=new Image();
    img.src=source!;
    try{
     await img.decode();
     if(epoch!==id)return;
     const texture={key:String(++serial),canvas:prepare(img,w,h,mirror,blur)};
     if(cache.size>=3)cache.delete(cache.keys().next().value!);
     cache.set(key,texture);
     commit(texture);
    }catch{if(epoch===id)fail(source!)}
    finally{if(photo===img)photo=undefined}
   },preview?85:0);
  }
  const observer=new ResizeObserver(size);
  observer.observe(box);
  return ()=>{epoch++;observer.disconnect();clearTimeout(timer);if(photo)photo.removeAttribute('src')};
 },[source,mirror,blur,preview,enabled]);
 useEffect(()=>{
  if(layers.length<2)return;
  const timer=setTimeout(()=>set(old=>old===layers?old.slice(0,1):old),740);
  return ()=>clearTimeout(timer);
 },[layers]);
 if(!enabled)return null;
 return <div aria-hidden ref={ref} className="ph-scene" data-scene={s.animations==='none'||!s.phoneAnimated?'still':'float'} data-mirror={mirror}
 style={{'--cycle':(14/Math.max(.25,s.karaokeBackgroundSpeed??1))+'s','--shade':(100-(s.phoneShade??38))/100} as CSSProperties}>
 {layers.map((texture,i)=><Layer key={texture.key} texture={texture} out={!!i}/>)}
 {!layers.length&&source&&failed===source&&<img src={source} alt=""/>}
 </div>
})
