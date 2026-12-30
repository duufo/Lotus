import {trackPress} from '../mobile/trackPress';
import {useReducedMotion} from '../components/beta-ui/useReducedMotion';
import {playIntent} from '../hooks/playIntent';
import { useMediaMenu } from '../components/MediaMenu';
import {createContext,useContext,useRef,useState,useEffect,type ReactNode} from 'react';
import {CoverTilt} from '../components/CoverTilt';
import {TrackCover,FALLBACK_COVER} from '../components/TrackCover';
import {LotusIcon,SearchIcon, SettingsIcon, PlayIcon, RefreshIcon, ChevronLeftIcon, MinusIcon, SquareIcon, CloseIcon} from '../components/icons';
import type {Settings,Track} from '../types';
import type {WaveVibe} from '../wave';
import {useT} from '../i18n';

export const press=!!import.meta.env?.LOTUS_DESKTOP;
export function Mark(){
 return <LotusIcon size={36}/>
}
export const Design=createContext<Partial<Settings>>({});
const tapeVisibility = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(entries => {
 for (const entry of entries) entry.target.setAttribute('data-visible', String(entry.isIntersecting));
});
export function LotusTape({art,artist,title,active=true,children}:{
 art?:string; artist?:string; title?:string; active?:boolean; children?:ReactNode;
}){
 const settings=useContext(Design);
 const ref=useRef<HTMLSpanElement>(null);
 useEffect(()=>{
  const node=ref.current;
  if(!node)return;
  tapeVisibility?.observe(node);
  return ()=>tapeVisibility?.unobserve(node);
 },[]);
 const speed=settings.tapeSpeed??100;
 return <CoverTilt radius="5%"><span ref={ref} className="lotus-tape" aria-hidden="true"
  data-tape={settings.tapeStyle==='classic'?'classic':'smoke'}
  data-run={active && speed>0 && settings.animations!=='none'}
  style={{'--tape-time':100/Math.max(1,speed)} as React.CSSProperties}>
  {['left','right','rollerL','rollerR','strip','glass'].map(name=><span key={name} className={'lt-'+name}/>)}
  <span className="lt-print" style={art?.startsWith('linear-gradient(') ? {backgroundImage:art} : undefined} onLoad={e=>{
   const image=e.target;
   if(image instanceof HTMLImageElement && image.currentSrc)
    e.currentTarget.style.setProperty('--lt-src','url('+JSON.stringify(image.currentSrc)+')');
  }}><TrackCover tilt="none" src={art} artist={artist} title={title} className="lt-image"/></span>
  <span className="lt-front"/>{children&&<span className="lt-icon">{children}</span>}
 </span></CoverTilt>
}
export function Jewel({art,index=0,children,priority=false}:{priority?:boolean;art?:string;index?:number;children?:ReactNode}){
 const prefs=useContext(Design);
 const type=prefs.coverStyle||'square';
 if(type==='cassette')return <LotusTape art={art}>{children}</LotusTape>;
 const face=art||type==='square'?<TrackCover tilt="none" priority={priority} src={art||FALLBACK_COVER} className="press-face"/>:<span className="press-face blank-face"/>;
 if(type==='square')return <CoverTilt radius={prefs.coverRadius??16}><span className="flat-face" data-flat={prefs.flatStyle||"clean"} style={{borderRadius:prefs.coverRadius??16,border:(prefs.flatBorder||0)+"px solid currentColor",boxShadow:prefs.flatDepth?"0 "+prefs.flatDepth/2+"px "+prefs.flatDepth+"px #000b":"none","--sat":(prefs.flatSaturation??100)+"%"} as React.CSSProperties}>{face}{children}</span></CoverTilt>;
 return <CoverTilt radius={type==='case'?'3%':'50%'}><span data-shell={type} data-stop={prefs.discSpeed===0} className="jewel" style={{'--turn':(60/Math.max(1,prefs.discSpeed??4))+'s','--shine-level':(prefs.caseLight??70)/100} as React.CSSProperties} data-pressing={index%6} aria-hidden="true">
  <span className="spindle"><span className="wax">
   {face}
   {children}
   <i className="wax-label">LOTUS® <em>STEREO</em></i>
   <i className="wax-code">LC—0{index+1}</i>
  </span><i className="hub"/></span>
  <i className="hinge"/><i className="latch"/><i className="sleeve"/>
  {type==='case'&&prefs.decals?.map((d,i)=><img key={i} alt="" draggable={false} src={d.src} className="decal" style={{left:d.x+'%',top:d.y+'%',width:d.size+'%',transform:'translate(-50%,-50%) rotate('+d.angle+'deg)'}}/>)}
 </span></CoverTilt>
}

type CrateProps={
 cards:{title:string;list:Track[]}[];play:(tracks:Track[],n:number)=>void;
 wave:(vibe:WaveVibe)=>void;refresh:()=>void;loading:boolean;starting:boolean;
}
import TiltedCard from '../components/TiltedCard';
import { DesktopMotion } from '../components/CoverTilt';
// Keep the last painted cover mounted until the new artwork has loaded and faded in.
function MixArtwork({art,index}:{art?:string;index:number}) {
 const [shown,show]=useState(art);
 const reduced=useReducedMotion();
 const animated=useContext(Design).animations!=='none' && !reduced;
 const layers=animated && art && shown && shown!==art ? [shown,art] : [art];
 useEffect(()=>{if(!animated||!art||!shown)show(art)},[animated,art,shown]);
 return <>{layers.map((src,i)=>
   <span key={src||'fallback'} className="mix-layer" data-enter={i===1 || undefined}
     ref={node=>{
       if(node && i===1 && (src?.startsWith('linear-gradient(')||node.querySelector('img')?.naturalWidth))
         node.dataset.ready='true';
     }}
     onLoadCapture={e=>{
       if(i===1 && e.target===e.currentTarget.querySelector('img'))e.currentTarget.dataset.ready='true';
     }}
     onAnimationEnd={e=>{if(e.target===e.currentTarget && i===1)show(src)}}>
     <Jewel art={src} index={index}/>
     {src&&<span className="mix-haze" aria-hidden="true"><TrackCover tilt="none" src={src} className="h-full w-full object-cover"/></span>}
   </span>
 )}</>;
}

export function Crate({cards,play,wave,refresh,loading,starting}:CrateProps){
  const openMenu = useMediaMenu();
 const {t,lang}=useT(),ru=lang==='ru';
 const tilt=useContext(DesktopMotion);
 const [expanded,expand]=useState(-1);
 const [offset,move]=useState(0);
 const grooves:WaveVibe[]=['flow','drive','relax','night','focus','melancholy','energy','underground'];
 const prefs=useContext(Design);
 const [frame,tick]=useState(0);
 useEffect(()=>{if(prefs.coverSource==='first'||prefs.animations==='none')return;
 const timer=setInterval(()=>{if(!document.hidden&&document.hasFocus()&&!document.querySelector('.case-play:hover'))tick(i=>i+1)},9000);
 return ()=>clearInterval(timer)},[prefs.coverSource,prefs.animations]);
 const picked=cards[expanded]?.list;
 return <section className="press-crate">
  <div className="crate-header">
   {!globalThis.window?.lotusNative&&<h2>{ru?'Твои миксы':'Your mixes'}</h2>}
   <button className="press-reload" disabled={loading} onClick={refresh} aria-label={t('home.rec.refresh')}><RefreshIcon size={16} className={loading?'spin-slow':''}/></button>
   <div className="crate-arrows">{[-1,1].map(n=><button key={n} aria-label={ru?n<0?'Предыдущие миксы':'Следующие миксы':n<0?'Previous mixes':'Next mixes'} onClick={()=>{move(x=>(x+n+grooves.length)%grooves.length);expand(-1)}}><ChevronLeftIcon size={17}/></button>)}</div>
  </div>
  <div className="crate-row">
   {Array.from({length:5},(_,i)=>{
    const id=(offset+i)%grooves.length,vibe=grooves[id]!;
    const list=cards[id]?.list||[];
    const title=list.length?cards[id].title:t(('home.wave.vibe.'+vibe) as 'home.wave.vibe.flow');
    const names=[...new Set(list.map(track=>track.artist))].slice(0,3).join(', ');
    const pool=(list.some(t=>t.artwork)?list:cards.flatMap(c=>c.list)).filter(t=>t.artwork);
    const covers=prefs.coverSource==='album'?Array.from(new Map(pool.map(t=>[t.album||t.artwork,t])).values()):pool;
    const cover=covers[(frame+(list.length?0:id))%covers.length];
    const listen=()=>list.length?play(list,Math.max(0,list.indexOf(cover))):wave(vibe);
    return <article onContextMenu={event => openMenu?.(event, !list.length && cover ? cover : {
       kind: 'playlist', title, tracks: list, artwork: cover?.artwork
     })} key={id} className="press-album" style={{"--mix-radius":(prefs.coverRadius??16)+"px"} as React.CSSProperties}>
     <TiltedCard className="mix-tilt" enabled={!!tilt} radius={prefs.coverRadius??16} rotateAmplitude={12} scaleOnHover={1.03} glare={0}>
     <DesktopMotion.Provider value={null}>
     <button {...playIntent(list[Math.max(0,list.indexOf(cover))])} className="case-play" aria-label={title} disabled={!list.length&&starting} onClick={event=>{if(list.length||!starting)launch(event.currentTarget,listen,prefs)}}>
      <MixArtwork art={cover?.artwork} index={id}/><span><PlayIcon size={18}/></span>
     </button>
     <button className="case-desc" aria-expanded={list.length?expanded===id:undefined} disabled={!list.length&&starting} onClick={()=>list.length?expand(expanded===id?-1:id):listen()}>
      <b>{title}{!!list.length&&<ChevronLeftIcon size={14}/>}</b>
      <small>{names||t(('home.wave.sub.'+vibe) as 'home.wave.sub.flow')}</small>
     </button>
     </DesktopMotion.Provider></TiltedCard>
    </article>
   })}
  </div>
  {!!picked?.length&&<div className="mix-details">{picked.map((track,n)=><button {...playIntent(track)} {...trackPress(track)} onContextMenu={event => openMenu?.(event, track)} onClick={()=>play(picked,n)} key={track.id+n}>
   <TrackCover src={track.artwork} className="h-10 w-10 rounded"/><span className="truncate"><b className="block truncate">{track.title}</b><small data-artist={track.artist}>{track.artist}</small></span>
  </button>)}</div>}
 </section>
}

const matrix:Record<string,string>={
 '0':'0e11111111110e','1':'0c1c0c0c0c0c1e','2':'1e01010e10101f','3':'1e01010e01011e','4':'02060a121f0202','5':'1f10101e01011e','6':'0e10101e11110e','7':'1f010204080808','8':'0e11110e11110e','9':'0e11110f01010e',':':'00040000040000'
};

export function Matrix({time}:{time:string}){
 const w=time.length*6-1;
 return <svg className="matrix" aria-label={time} viewBox={'0 0 '+w+' 7'}>
 {Array.from(time,(digit,n)=>Array.from({length:35},(_,i)=>{
  const y=Math.floor(i/5),x=i%5;
  const on=parseInt(matrix[digit]?.slice(2*y,2*y+2)||'0',16)&(16>>x);
  return <circle key={i+n*35} cx={n*6+x+.5} cy={y+.5} r=".41" fill="currentColor" opacity={on?1:.1}/>
 }))}
 </svg>
}

let cancelFlight:(()=>void)|undefined;
export function launch(button:HTMLElement,play:()=>void,prefs:Partial<Settings>){
 cancelFlight?.();
 const disc=button.querySelector<HTMLElement>('.spindle');
 if(!disc||prefs.coverStyle!=='case'||prefs.animations==='none'||matchMedia('(prefers-reduced-motion: reduce)').matches){play();return}
 const box=disc.getBoundingClientRect();
 const flying=disc.cloneNode(true) as HTMLElement;
 const wax=flying.querySelector<HTMLElement>('.wax')!;
 wax.style.transform=getComputedStyle(disc.querySelector('.wax')!).transform;
 flying.querySelectorAll('img').forEach(img=>img.loading='eager');
 Object.assign(flying.style,{position:'fixed',inset:'auto',left:box.left+'px',top:box.top+'px',width:box.width+'px',height:box.height+'px',pointerEvents:'none',zIndex:401,containerType:'inline-size',willChange:'transform'});
 document.body.append(flying);
 disc.style.visibility='hidden';
 let raf=0,target:HTMLElement|null=null,end:DOMRect|undefined;
 const invalidate=()=>{end=undefined};
 const visibility=()=>{if(document.hidden)finish()};
 const finish=()=>{
  document.removeEventListener('visibilitychange',visibility);
  window.removeEventListener('resize',invalidate);
  cancelAnimationFrame(raf);flying.remove();
  if(target)target.style.opacity='';
  disc.style.visibility='';
  if(!document.hidden&&disc.isConnected)disc.animate([{opacity:0},{opacity:1}],{duration:380});
  cancelFlight=undefined;
 };
 cancelFlight=finish;
 document.addEventListener('visibilitychange',visibility);
 window.addEventListener('resize',invalidate);
 play();
 const start=performance.now();
 const dir=box.right+box.width*.3>innerWidth?-1:1;
 const travel=(now:number)=>{
  const t=Math.min(1,Math.max(0,(now-start)/680));
  const ease=t*t*(3-2*t);
  const dest=target?.isConnected ? target : document.querySelector<HTMLElement>('.mini-shell .cover-glow,.ph-mini .dock-target');
  if(dest!==target){if(target)target.style.opacity='';target=dest;invalidate()}
  if(target)target.style.opacity=String(Math.min(1,Math.max(0,(t-.82)/.18)));
  if(!end||t<.45)end=target?.getBoundingClientRect();
  const x=end?end.left+end.width/2-box.left-box.width/2:0;
  const y=end?end.top+end.height/2-box.top-box.height/2:0;
  const arc=Math.sin(t*Math.PI)*(1-ease);
  const scale=1+arc*.12+ease*((end?.width||box.width)/box.width-1);
  flying.style.transform='translate3d('+(x*ease+dir*box.width*.68*arc)+'px,'+(y*ease-Math.min(box.top,box.height)*.82*arc)+'px,0) perspective(950px) rotateY('+(-23*dir*arc)+'deg) rotate('+(prefs.discSpeed===0?0:65*ease)+'deg) scale('+scale+')';
  flying.style.opacity=String(Math.min(1,(1-t)/.16));
  if(t<1)raf=requestAnimationFrame(travel);else finish();
 };
 raf=requestAnimationFrame(travel);
}

