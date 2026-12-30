import {useEffect,useRef,useSyncExternalStore} from 'react'
import type {Settings,Track} from '../types'
import type {PlayerApi} from '../hooks/usePlayer'
import {speed} from '../tone'

export const rpcDefaults={enabled:false,format:'artist',timeline:true,cover:true,photo:true,pause:true,listen:true,download:false,url:''}
export type RpcOptions=typeof rpcDefaults
export function publicLink(raw?:string){
 try{
  const u=new URL(raw||'')
  if(u.protocol==='https:'&&!u.username&&!u.password&&u.hostname.includes('.')&&!/^(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(u.hostname)&&!u.hostname.endsWith('.local')&&u.href.length<=512)return u.href
 }catch{}
}
export function activity(o:RpcOptions,t:Track|undefined|null,playing:boolean,time:number,length:number,rate:number){
 if(!t||(!playing&&!o.pause))return null
 const trim=(v:string)=>Array.from(v).slice(0,120).join('').padEnd(2,' ')
 const details=trim((playing?'':'⏸ ')+(t.title||'Lotus'))
 const state=trim(t.artist||'Lotus')
 const cover=o.cover&&publicLink(t.artwork),photo=o.photo&&publicLink(t.artistPhoto)
 const track=o.listen&&t.source!=='local'&&publicLink(t.sourceUrl)
 const download=o.download&&publicLink(o.url)
 const start=Math.round(Date.now()-time*1000/rate)
 const buttons=[...(track?[{label:'Слушать трек',url:track}]:[]),...(download?[{label:'Скачать Lotus',url:download}]:[])]
 return {type:2,details,state,status_display_type:o.format==='artist'?1:o.format==='title'?2:0,
  ...(o.timeline&&playing&&length>time&&time>=0?{timestamps:{start,end:start+Math.round(length*1000/rate)}}:{}),
  ...(cover||photo?{assets:{...(cover?{large_image:cover,large_text:details}:{}),...(photo?{small_image:photo,small_text:state}:{})}}:{}),
  ...(buttons.length?{buttons}:{})}
}
let status='off'
const events=new EventTarget()
function publish(value:string){status=value;events.dispatchEvent(new Event('change'))}
function subscribe(cb:()=>void){events.addEventListener('change',cb);return ()=>events.removeEventListener('change',cb)}
export const useRpcStatus=()=>useSyncExternalStore(subscribe,()=>status)
export function useDiscord(active:boolean,s:Settings,p:PlayerApi){
 const latest=useRef(p);latest.current=p
 const opt=JSON.stringify(s.discord)
 const rate=speed(s.tempo)
 useEffect(()=>{
  const rpc=window.api.discordRpc
  if(!active||!rpc)return
  const o={...rpcDefaults,...s.discord}
  if(!o.enabled){publish('off');return}
  let stopped=false,busy=false,last='',sent=0,origin=0
  publish('connecting')
  async function sync(){
   if(stopped||busy)return
   const player=latest.current
   const value=activity(o,player.current,player.isPlaying,player.readPosition()??player.currentTime,player.duration||player.current?.duration||0,rate)
   const key=JSON.stringify(value,(k,v)=>k==='timestamps'?undefined:v)
   const now=Date.now(),start=value?.timestamps?.start??0
   if(now-sent<3000||(key===last&&Math.abs(start-origin)<1500&&now-sent<20000))return
   busy=true;sent=now;origin=start;last=key
   try{await rpc!(true,value);if(!stopped)publish(value?'live':'ready')}
   catch(err){if(!stopped)publish(String(err))}
   finally{busy=false}
  }
  const timer=window.setInterval(sync,750)
  void sync()
  return ()=>{stopped=true;clearInterval(timer);void rpc(false,null).catch(()=>{})}
 },[active,opt,rate])
}
