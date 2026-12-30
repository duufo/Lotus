import {useEffect,useRef,useState} from 'react';

// The muted studio simulations have no audio clock. Do not keep a timer alive
// beneath the full player, outside the settings viewport or in the background.
export function usePreviewClock(playing:boolean,duration:number){
 const ref=useRef<HTMLDivElement>(null);
 const [pos,seek]=useState(.36);
 useEffect(()=>{
  if(!playing||!ref.current)return;
  let visible=false,timer:number|undefined;
  const root=ref.current.closest('[data-phone]');
  function sync(){
   const active=visible&&!document.hidden&&root?.getAttribute('data-expanded')!=='true';
   if(!active){clearInterval(timer);timer=undefined}
   else if(timer===undefined)timer=window.setInterval(()=>seek(p=>(p+.25/duration)%1),250);
  }
  const viewport=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync()});
  viewport.observe(ref.current);
  const observer=new MutationObserver(sync);
  if(root)observer.observe(root,{attributes:true,attributeFilter:['data-expanded']});
  document.addEventListener('visibilitychange',sync);
  return ()=>{
   clearInterval(timer);observer.disconnect();viewport.disconnect();
   document.removeEventListener('visibilitychange',sync);
  };
 },[playing,duration]);
 return {ref,pos,seek};
}
