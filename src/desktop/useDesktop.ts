import {useDiscord} from './discord'
import {lineWindow} from '../components/SyncedLine'
import {speed} from '../tone'
import {useEffect,useMemo,useRef,useState} from 'react'
import type {Settings} from '../types'
import type {PlayerApi} from '../hooks/usePlayer'
import {useRecordingLyrics} from '../recordingLyrics'
import {lyricRows,findActiveLine} from '../lyricRows'
import {actions,bindings,combo,defaults} from './options'
import {sendWindow,type State,type Command} from './Remote'

export function useDesktop(active:boolean,s:Settings,p:PlayerApi,liked:boolean,light:boolean,update:(s:Partial<Settings>)=>void,other:(a:Command)=>void){
 useDiscord(active,s,p)
 const [hidden,setHidden]=useState(false)
 useEffect(()=>{
  if(!active||!window.api.mainHidden)return
  let seq=0
  function refresh(){
   const request=++seq
   void window.api.mainHidden?.().then(v=>{if(request===seq)setHidden(v)}).catch(()=>{})
  }
  refresh()
  window.addEventListener('lotus-visibility',refresh)
  document.addEventListener('visibilitychange',refresh)
  return ()=>{seq++;window.removeEventListener('lotus-visibility',refresh);document.removeEventListener('visibilitychange',refresh)}
 },[active])
 const o={...defaults,...s.floating},track=p.current
 const visible=o.enabled&&(!window.api.mainHidden||hidden)
 const lyrics=active&&visible&&o.lyrics&&!p.loading
 const duration=p.duration||track?.duration||0
 const {selected,offset,prefs,marks}=useRecordingLyrics(track?{...track,duration}:undefined,p.candidateId,lyrics)
 const rows=useMemo(()=>{
   if(!lyrics||!selected)return []
   const result=lyricRows(selected.synced,selected.plain,duration,prefs.estimate)
   return result.timed?result.lines:[]
 },[lyrics,selected,duration,prefs.estimate])
 const lyricTick=(time:number)=>{
  const lyricTime=time-(s.karaokeDelay??0)-offset/1000
  const active=lineWindow(rows,findActiveLine(rows,lyricTime),p.duration,marks)
  const row=active&&lyricTime<active.end?active:undefined
  return {time,lyricTime,row,line:row?.text??'',rate:speed(s.tempo)}
 }
 const current:State={o,title:track?.title||'Lotus',artist:track?.artist||'Выберите трек',art:track?.artwork||'',...lyricTick(p.currentTime),duration:p.duration,playing:p.isPlaying,liked,muted:p.muted,volume:p.volume,shuffle:p.shuffle,repeat:p.repeat,light}
 const dispatch=(a:Command,n=0)=>{
  switch(a){
   case 'play':void p.toggle();break
   case 'next':void p.next();break
   case 'prev':void p.previous();break
   case 'mute':p.toggleMute();break
   case 'shuffle':p.toggleShuffle();break
   case 'repeat':p.cycleRepeat();break
   case 'seek':p.seek(n);break
   case 'up':case 'down':case 'volume':p.setVolume(Math.max(0,Math.min(1,a==='volume'?n:p.volume+(a==='up'?.05:-.05))));break
   case 'back':case 'forward':case 'rewind':case 'skip':if(p.duration)p.seek(((p.readPosition()??p.currentTime)+({back:-5,forward:5,rewind:-15,skip:15})[a])/p.duration);break
   case 'lines':update({floating:{...o,lyrics:!o.lyrics}});break
   case 'overlay':case 'hide':update({floating:{...o,enabled:a==='overlay'&&!o.enabled}});break
   case 'restore':case 'exit':void sendWindow(a);break
   default:other(a)
  }
 }
 const snapshot=()=>{
  const time=p.readPosition()??p.currentTime
  return {...current,...lyricTick(time)}
 }
 const ref=useRef({dispatch,current,s,snapshot});ref.current={dispatch,current,s,snapshot}
 const channel=useRef<BroadcastChannel|null>(null)
 const tray=useRef(false)
 useEffect(()=>{
  if(!active)return
  const c=new BroadcastChannel('lotus-mini-v1');channel.current=c
  c.onmessage=({data})=>{
   if(data.position){const {x,y}=data.position;if([x,y].every(n=>Number.isFinite(n)&&n>=0&&n<=1))update({floating:{...ref.current.current.o,x,y}})}
   else if(data.a==='ready'){if(data.tray)tray.current=true;c.postMessage({state:ref.current.snapshot()})}
   else if(data.a==='blur')tray.current=false
   else ref.current.dispatch(data.a,data.n)
  }
  const key=(e:KeyboardEvent)=>{
   if(e.defaultPrevented||e.isComposing||document.querySelector('dialog[open]')||(e.target as HTMLElement)?.closest?.('input,textarea,select,[contenteditable=true],[role=slider],[role=listbox],.media-menu,.dt-keys'))return
   if(e.code==='Space'&&(e.target as HTMLElement)?.closest?.('button:focus-visible'))return
   const map=bindings(ref.current.s.keys),id=actions.find(a=>map[a]===combo(e))
   if(!id)return
   e.preventDefault()
   if(!e.repeat||['back','forward','rewind','skip','up','down'].includes(id))ref.current.dispatch(id)
  }
  const tick=()=>{
   if(!ref.current.current.o.enabled&&!tray.current)return
   const {time,line,row,lyricTime,rate}=ref.current.snapshot()
   c.postMessage({tick:{time,line,row,lyricTime,rate}})
  }
  window.addEventListener('lotus-tick',tick)
  const close=()=>ref.current.dispatch('hide')
  const menu=(e:Event)=>ref.current.dispatch((e as CustomEvent).detail)
  window.addEventListener('keydown',key);window.addEventListener('lotus-overlay-close',close);window.addEventListener('lotus-menu',menu)
  return ()=>{window.removeEventListener('lotus-tick',tick);channel.current=null;c.close();window.removeEventListener('keydown',key);window.removeEventListener('lotus-overlay-close',close);window.removeEventListener('lotus-menu',menu)}
 },[active])
 useEffect(()=>{
  if(!active)return
  channel.current?.postMessage({visible})
  if(visible){void sendWindow('on',o,o.stay)?.catch(console.warn);return}
  const timer=setTimeout(()=>void sendWindow('off',o)?.catch(console.warn),230)
  return ()=>clearTimeout(timer)
 },[active,visible])
 useEffect(()=>{
  if(!active||!visible||!o.visualizer||!p.isPlaying)return
  let values=new Uint8Array(0)
  const sample=()=>{
   const analyser=p.getAnalyser()
   if(!analyser)return
   if(values.length!==analyser.frequencyBinCount)values=new Uint8Array(analyser.frequencyBinCount)
   analyser.getByteFrequencyData(values)
   const bin=analyser.context.sampleRate/analyser.fftSize
   const edges=[40,180,480,1200,3200,9000]
   const bands=edges.slice(1).map((end,i)=>{
    const start=Math.floor(edges[i]/bin),limit=Math.min(values.length,Math.ceil(end/bin))
    let power=0
    for(let k=start;k<limit;k++)power+=values[k]**2
    return Math.min(1,Math.sqrt(power/Math.max(1,limit-start))/205)
   })
   channel.current?.postMessage({bands})
  }
  const timer=window.setInterval(sample,65)
  window.addEventListener('lotus-tick',sample)
  return ()=>{clearInterval(timer);window.removeEventListener('lotus-tick',sample)}
 },[active,visible,o.visualizer,p.isPlaying,p.getAnalyser])
 useEffect(()=>{
  if(o.enabled||tray.current)channel.current?.postMessage({state:snapshot()})
 },[s.floating,current.title,current.artist,current.art,rows,current.duration,current.playing,liked,p.volume,p.muted,p.shuffle,p.repeat,light])
 useEffect(()=>{
  if(o.enabled||tray.current)channel.current?.postMessage({tick:lyricTick(current.time)})
 },[current.time,current.line,s.karaokeDelay,s.tempo])
}
