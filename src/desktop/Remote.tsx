import type {LyricRow} from '../components/SyncedLine'
import {Compact} from './Compact'
import {useEffect,useRef,useState,type ReactNode} from 'react'
import {PlayIcon,PauseIcon,HeartIcon,RepeatIcon,PrevIcon,NextIcon,VolumeIcon,VolumeMuteIcon,ShuffleIcon,CloseIcon,LotusIcon} from '../components/icons'
import {FALLBACK_COVER} from '../components/TrackCover'
import {position,defaults,geometry,type Floating,type Action} from './options'
import {PictureInPicture2} from '../components/lucide'
import {formatTime} from '../utils'


export type State={row?:LyricRow;lyricTime?:number;rate?:number;o:Floating;title:string;artist:string;art:string;line:string;time:number;duration:number;playing:boolean;liked:boolean;muted:boolean;volume:number;shuffle:boolean;repeat:string;light:boolean}
export type Command=Action|'seek'|'volume'|'restore'|'exit'|'hide'|'ready'
export const sendWindow=(action:string,o=defaults,large=false)=>window.api.overlayWindow?.(action,...geometry(o,large),o.x,o.y)
export function Card({s,large,tray=false,send=()=>{},demo=false}:{s:State;large:boolean;tray?:boolean;demo?:boolean;send?:(a:Command,n?:number)=>void}){
 if(!tray)return <Compact s={s} demo={demo} send={send}/>
 const art=s.art||FALLBACK_COVER
 const pct=s.duration?Math.max(0,Math.min(1,s.time/s.duration)):0
 const volume=Math.round(s.volume*100)
 const btn=(a:Command,label:string,icon:ReactNode,on?:boolean)=>
  <button type="button" aria-label={label} title={label} data-action={a} aria-pressed={on} onClick={()=>send(a)}>{icon}</button>
 return <div className="tray-panel" data-light={s.light}>
  <section className="tray-player" aria-label="Плеер">
   <div className="tray-meta">
    <img alt="" src={art} onError={e=>{if(e.currentTarget.getAttribute('src')!==FALLBACK_COVER)e.currentTarget.src=FALLBACK_COVER}}/>
    <button onClick={()=>send('restore')} title={s.title+' — '+s.artist}><b>{s.title}</b><small>{s.artist}</small></button>
    {btn('like','Нравится',<HeartIcon size={16} filled={s.liked}/>,s.liked)}
   </div>
   <div className="tray-keys">
    {btn('shuffle','Перемешать',<ShuffleIcon size={15}/>,s.shuffle)}
    {btn('prev','Предыдущий',<PrevIcon size={17}/>)}
    {btn('play',s.playing?'Пауза':'Играть',s.playing?<PauseIcon size={20}/>:<PlayIcon size={20}/>)}
    {btn('next','Следующий',<NextIcon size={17}/>)}
    {btn('repeat','Повтор',<RepeatIcon one={s.repeat==='one'} size={15}/>,s.repeat!=='off')}
   </div>
   <div className="tray-sliders">
    <input type="range" aria-label="Перемотка" disabled={!s.duration} title={formatTime(s.time)+' / '+formatTime(s.duration)} min={0} max={1000} value={Math.round(pct*1000)} style={{backgroundSize:pct*100+'% 3px'}} onChange={e=>send('seek',+e.target.value/1000)}/>
    {btn('mute',s.muted?'Включить звук':'Выключить звук',s.muted?<VolumeMuteIcon size={15}/>:<VolumeIcon size={15}/>,s.muted)}
    <input type="range" aria-label="Громкость" title={volume+'%'} value={volume} style={{backgroundSize:volume+'% 3px'}} onChange={e=>send('volume',+e.target.value/100)}/>
   </div>
  </section>
  <nav aria-label="Lotus">
   {btn('restore','Открыть Lotus',<><LotusIcon size={17}/>Открыть Lotus</>)}
   {btn('overlay','Оверлей при сворачивании',<><PictureInPicture2 size={17}/>Оверлей<i/></>,s.o.enabled)}
   {btn('exit','Выйти из Lotus',<><CloseIcon size={17}/>Выйти из Lotus</>)}
  </nav>
 </div>
}
export function Remote({tray}:{tray:boolean}){
 const [visible,show]=useState(true)
 const [state,set]=useState<State>()
 const drag=useRef<{x:number;y:number}|null>(null)
 const channel=useRef<BroadcastChannel|undefined>(undefined)
 const send=(a:Command,n?:number)=>{channel.current?.postMessage({a,n,tray});if(tray&&['restore','exit'].includes(a))void sendWindow('dismiss')}
 useEffect(()=>{
 const c=new BroadcastChannel('lotus-mini-v1');channel.current=c;c.onmessage=e=>{if(typeof e.data.visible==="boolean"&&!tray)show(e.data.visible);else if(e.data.state)set(e.data.state);else if(e.data.tick)set(prev=>prev?{...prev,...e.data.tick}:prev)}
 const focus=()=>send('ready'),blur=()=>c.postMessage({a:'blur'})
 if(tray){window.addEventListener('focus',focus);window.addEventListener('blur',blur)}
 focus()
 const key=(e:KeyboardEvent)=>{if(e.code==='Escape')tray?void sendWindow('dismiss'):send('hide')}
 window.addEventListener('keydown',key)
 return ()=>{window.removeEventListener('focus',focus);window.removeEventListener('blur',blur);c.close();window.removeEventListener('keydown',key)}
 },[])
 const o=state?.o||defaults
 const [w,h]=geometry(o)
 useEffect(()=>{if(state&&!tray)void sendWindow('resize',o)},[o.x,o.y,w,h,!!state,tray])
 if(!state)return null
 return <div className="om-stage" data-visible={tray?undefined:visible} style={{zoom:tray?1:o.scale/100}} onContextMenu={e=>{e.preventDefault();if(!tray)send('hide')}}
 onPointerDown={e=>{
  if(tray||e.button!==0||(e.target as Element).closest('button'))return
  e.currentTarget.setPointerCapture(e.pointerId)
  drag.current={x:e.screenX,y:e.screenY}
 }}
 onPointerMove={e=>{
  if(!drag.current||!e.currentTarget.hasPointerCapture(e.pointerId))return
  if(Math.hypot(e.screenX-drag.current.x,e.screenY-drag.current.y)<4)return
  const screen=window.screen as Screen&{availLeft?:number;availTop?:number}
  channel.current?.postMessage({position:position(o,e.screenX-(screen.availLeft||0),e.screenY-(screen.availTop||0),screen.availWidth,screen.availHeight)})
 }}
 onLostPointerCapture={()=>drag.current=null}>
 <Card s={state} large={tray} tray={tray} send={send}/></div>
}
