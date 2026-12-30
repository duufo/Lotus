import {useLayoutEffect,useRef,useState,type ReactNode} from 'react';

type Props={length:number;render:(index:number)=>ReactNode;layout?:'grid'|'list'|'desktop'};

// Keep playback indices intact. Measure one uniform row per density/size
// change and render complete grid rows, including the final partial row.
export function WindowRows({length,render,layout}:Props){
 const ref=useRef<HTMLDivElement>(null);
 const [range,set]=useState({start:0,count:36,height:64,columns:1});
 const virtual=length>36&&layout!=='desktop';
 const {height,columns}=range;
 const total=Math.ceil(length/columns);
 const start=virtual?Math.min(range.start,Math.max(0,total-range.count)):0;
 const stop=virtual?Math.min(total,start+range.count):total;
 useLayoutEffect(()=>{
  const list=ref.current,screen=list?.closest<HTMLElement>('.ph-search,.ph-queue,.library-screen');
  if(!virtual||!list||!screen)return;
  let height=0,columns=1;
  function scroll(){
   if(!height)return;
   const count=Math.ceil(screen!.clientHeight/height)+16;
   const top=screen!.getBoundingClientRect().top-list!.getBoundingClientRect().top;
   const start=Math.max(0,Math.min(Math.ceil(length/columns)-count,Math.floor(top/height)-8));
   set(old=>old.start===start&&old.count===count&&old.height===height&&old.columns===columns
    ?old:{start,count,height,columns});
  }
  function measure(){
   const row=list!.firstElementChild as HTMLElement|null;
   if(!row)return;
   const style=getComputedStyle(list!);
   height=row.offsetHeight+(parseFloat(style.rowGap)||0);
   columns=layout==='grid'?style.gridTemplateColumns.split(' ').length:1;
   scroll();
  }
  measure();
  const observer=new ResizeObserver(measure);
  observer.observe(screen);
  observer.observe(list);
  screen.addEventListener('scroll',scroll,{passive:true});
  return ()=>{observer.disconnect();screen.removeEventListener('scroll',scroll)};
 },[length,layout,virtual]);
 const items=Array.from({length:Math.min(length,stop*columns)-start*columns},(_,i)=>render(start*columns+i));
 if(!virtual&&!layout)return <>{items}</>;
 return <div ref={ref} data-windowed={virtual||undefined} className={layout?'collection-grid':undefined} data-layout={layout==='desktop'?undefined:layout}
  style={virtual?{paddingTop:start*height,paddingBottom:(total-stop)*height,overflowAnchor:'none'}:undefined}>
  {items}
 </div>
}
