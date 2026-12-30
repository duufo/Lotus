import {animate,motion,useMotionValue,useTransform,type MotionValue} from 'motion/react';
import {useLayoutEffect,useRef,type ReactNode,type PointerEvent} from 'react';
import {useReducedMotion} from '../components/beta-ui/useReducedMotion';

// Distance in cards, taking the shorter route across the end of the carousel.
function distance(delta:number,count:number){
 return delta-count*Math.round(delta/count);
}

function Slide({i,count,position,active,children}:{i:number;count:number;position:MotionValue<number>;active:boolean;children:ReactNode}){
 const offset=useTransform(position,p=>distance(i-p,count));
 const transform=useTransform(offset,x=>{
  const scale=1-.085*Math.min(1,Math.abs(x));
  return 'translate3d(calc('+x*100+'% + '+x*12+'px),0,0) scale('+scale+')';
 });
 const opacity=useTransform(offset,[-2.8,-1,0,1,2.8],[0,.4,1,.4,0]);
 return <motion.div data-active={active} style={{transform,opacity}}>{children}</motion.div>;
}

type Props={index:number;labels:string[];pick:(i:number)=>void;still:boolean;render:(i:number)=>ReactNode};
export function StyleReel({index,labels,pick,still,render}:Props){
 const count=labels.length;
 const reduced=useReducedMotion();
 const position=useMotionValue(index);
 const drag=useRef<{id:number;x:number;y:number;step:number;origin:number;time:number;moved:boolean}|null>(null);
 const swallow=useRef(false);
 function settle(i:number){
  const current=position.get();
  const target=current+distance(i-current,count);
  position.stop();
  if(reduced||still)position.jump(target);
  else void animate(position,target,{type:'spring',stiffness:300,damping:31,mass:.94,restDelta:.001,restSpeed:.01});
 }
 useLayoutEffect(()=>{
  settle(index);
  return ()=>position.stop();
 },[index,still,reduced]);
 function down(e:PointerEvent<HTMLDivElement>){
  swallow.current=false;
  if(!e.isPrimary||e.button!==0||(e.target as Element).closest('[role=slider]'))return;
  const step=e.currentTarget.firstElementChild!.clientWidth+12;
  drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,origin:position.get(),step,time:e.timeStamp,moved:false};
 }
 function move(e:PointerEvent<HTMLDivElement>){
  const d=drag.current;
  if(!d||d.id!==e.pointerId)return;
  const dx=e.clientX-d.x,dy=e.clientY-d.y;
  if(!d.moved){
   if(Math.max(Math.abs(dx),Math.abs(dy))<5)return;
   if(Math.abs(dy)>Math.abs(dx)){drag.current=null;return}
   e.currentTarget.setPointerCapture(e.pointerId);
   position.stop();
   d.origin=position.get();
   d.moved=true;
   swallow.current=true;
  }
  position.set(d.origin-Math.max(-1.15,Math.min(1.15,dx/d.step)));
 }
 function finish(e:PointerEvent<HTMLDivElement>,cancel=false){
  const d=drag.current;
  if(!d||d.id!==e.pointerId)return;
  drag.current=null;
  if(!d.moved)return;
  const dx=d.x-e.clientX;
  const flick=Math.abs(dx)>14&&Math.abs(dx)/Math.max(1,e.timeStamp-d.time)>.38;
  if(!cancel&&(Math.abs(dx)>d.step*.22||flick))pick(index+Math.sign(dx));
  else settle(index);
 }
 return <div className="design-reel" onPointerDown={down} onPointerMove={move}
   onPointerUp={e=>finish(e)} onPointerCancel={e=>finish(e,true)} onLostPointerCapture={e=>{if(e.target===e.currentTarget)finish(e,true)}}
   onClickCapture={e=>{if(swallow.current&&e.detail){e.preventDefault();e.stopPropagation();swallow.current=false}}}>
  {labels.map((label,i)=><Slide key={label} i={i} position={position} count={count} active={i===index}>
   {render(i)}
   {i!==index&&<button tabIndex={-1} aria-label={label} onClick={()=>pick(i)}/>}
  </Slide>)}
 </div>
}
