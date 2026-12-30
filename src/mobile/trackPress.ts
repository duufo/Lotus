import type {PointerEvent as ReactPointerEvent,MouseEvent} from 'react';
import type {Track} from '../types';

// Leave pointer events intact for seeking, swipes and our own track menu.
function preventNative(event:{preventDefault:()=>void}){event.preventDefault()}
export const playerSurface={onContextMenu:preventNative,onCopy:preventNative,onDragStart:preventNative};

export function trackMenu(track:Track){
 window.dispatchEvent(new CustomEvent('lotus-track-menu',{detail:track}));
}

export function trackPress(track?:Track,warm=true){
 if(!track)return {};
 return {
  onContextMenuCapture(e:MouseEvent){
   if(!e.currentTarget.closest('[data-phone]'))return;
   e.preventDefault();e.stopPropagation();trackMenu(track);
  },
  onPointerDownCapture(e:ReactPointerEvent){
   const el=e.currentTarget;
   if(e.button!==0||!e.isPrimary||!el.closest('[data-phone]'))return;
   const {clientX:x,clientY:y,pointerId}=e;
   const listeners=new AbortController();
   const opts={capture:true,signal:listeners.signal};
   const timer=window.setTimeout(()=>{
    if(!el.isConnected)return;
    const block=(event:Event)=>{
     if(el.contains(event.target as Node)){event.stopImmediatePropagation();event.preventDefault()}
    };
    window.addEventListener('click',block,opts);
    trackMenu(track);
    // Keep interception through pointer-up, including delayed WebView clicks.
    window.addEventListener('pointerup',()=>setTimeout(cancel,400),opts);
    window.removeEventListener('pointerup',cancel,true);
    window.removeEventListener('pointermove',move,true);
   },460);
   const prime=warm?window.setTimeout(()=>window.dispatchEvent(new CustomEvent('lotus-prime',{detail:track})),55):0;
   function cancel(){clearTimeout(timer);clearTimeout(prime);listeners.abort()}
   function move(event:PointerEvent){
    if(event.pointerId===pointerId&&Math.hypot(event.clientX-x,event.clientY-y)>10)cancel();
   }
   for(const name of ['pointerup','pointercancel','pointerdown'])window.addEventListener(name,cancel,opts);
   window.addEventListener('blur',cancel,{signal:listeners.signal});
   window.addEventListener('pointermove',move,opts);
  }
 };
}
