import {SyncedLine} from '../components/SyncedLine'
import {useEffect,useRef,type CSSProperties,type ReactNode} from 'react'
import {PlayIcon,PauseIcon,HeartIcon,RepeatIcon,PrevIcon,NextIcon,VolumeIcon,VolumeMuteIcon,ShuffleIcon,MicIcon} from '../components/icons'
import {FALLBACK_COVER} from '../components/TrackCover'
import {side,shortcuts,controls,type Action} from './options'
import type {State,Command} from './Remote'

function Meter({playing,demo}:{playing:boolean;demo:boolean}){
 const ref=useRef<HTMLSpanElement>(null)
 useEffect(()=>{
  if(!playing||typeof BroadcastChannel==='undefined')return
  const channel=new BroadcastChannel('lotus-mini-v1')
  channel.onmessage=({data})=>{
   if(!data.bands||!ref.current)return
   Array.from(ref.current.children).forEach((el,i)=>(el as HTMLElement).style.transform='scaleY('+(0.14+.86*data.bands[i])+')')
  }
  return ()=>channel.close()
 },[playing])
 return <span ref={ref} className="oc-meter" key={String(playing)} aria-hidden>{[.35,.67,1,.48,.75].map((n,i)=><i key={i} style={{transform:'scaleY('+(demo?n:.16)+')'}}/>)}</span>
}
export function Compact({s,demo,send}:{s:State;demo:boolean;send:(a:Command)=>void}){
 const {o}=s,vertical=side(o)
 const icons:Partial<Record<Action,ReactNode>>={
  like:<HeartIcon size={16} filled={s.liked}/>,prev:<PrevIcon size={16}/>,next:<NextIcon size={16}/>,
  play:s.playing?<PauseIcon size={16}/>:<PlayIcon size={16}/>,mute:s.muted?<VolumeMuteIcon size={16}/>:<VolumeIcon size={16}/>,
  shuffle:<ShuffleIcon size={16}/>,repeat:<RepeatIcon size={16} one={s.repeat==='one'}/>,lines:<MicIcon size={16}/>
 }
 const buttons=controls.filter(id=>o.buttons.includes(id)).slice(0,4)
 const line=s.artist
 const art=s.art||FALLBACK_COVER
 const style={'--oc':o.accent,'--ob':o.background,'--or':(o.style==='pill'?100:o.style==='square'?Math.min(12,o.radius):o.radius)+'px','--of':o.size+'px','--oblur':o.blur+'px','--oshade':o.dark/100,'--oalpha':o.opacity/100,'--opad':'0px','--delay':o.delay+'ms','--count':buttons.length} as CSSProperties
 const light=o.mode==='solid'&&[1,3,5].reduce((v,k,i)=>v+parseInt(o.background.slice(k,k+2),16)*[.299,.587,.114][i],0)>156
 return <div className="oc-shell" data-side={vertical} data-lyrics={o.lyrics} data-motion={o.animate} style={style}>
  <div key={String(vertical)} className="om oc" style={style} data-side={vertical} data-ink={light} data-style={o.style} data-motion={o.animate} data-mode={o.mode} data-buttons={buttons.length?(o.stay?'always':o.hover?'hover':'off'):'off'} onDoubleClick={e=>{if(!(e.target as Element).closest('button'))send('restore')}}>
  <div className="om-bg">{o.mode==='art'&&<img key={art} src={art} alt=""/>}</div>
  {o.progress&&<div className="oc-fill" style={{transform:(vertical?'scaleY(':'scaleX(')+(s.duration?Math.min(1,s.time/s.duration):0)+')'}}/>}
  {o.cover&&<img key={art} className="oc-cover" draggable={false} src={art} alt="" onError={e=>{if(e.currentTarget.getAttribute('src')!==FALLBACK_COVER)e.currentTarget.src=FALLBACK_COVER}}/>}
  <div className="oc-meta"><b title={s.title}>{s.title}</b><div title={line}><span key={line}>{line}</span></div></div>
  <div className="oc-end">{o.visualizer&&<Meter playing={s.playing} demo={demo}/>}
  {buttons.length>0&&(o.hover||o.stay)&&<div className="oc-actions">{buttons.map(id=><button type="button" key={id} title={shortcuts[id][0]} aria-label={shortcuts[id][0]} data-action={id} aria-pressed={id==='like'?s.liked:id==='shuffle'?s.shuffle:id==='repeat'?s.repeat!=='off':undefined} onClick={()=>send(id)}>{icons[id]}</button>)}</div>}</div>
  </div>
  {o.lyrics&&s.line&&<div className="oc-lyric"><div key={s.title+'-'+(s.row?.time??s.line)}>
    {s.row?<SyncedLine row={s.row} position={s.lyricTime??s.time} rate={s.rate} motion={o.animate} playing={s.playing} compact/>:s.line}
  </div></div>}
 </div>
}
