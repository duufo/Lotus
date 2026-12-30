import {useLayoutEffect,useRef,type CSSProperties} from 'react'
import {ArtCanvas,Photo} from '../profile/Canvas'
import {catalog} from '../profile/catalog'
import type {Profile} from '../types'

import {fonts,effects,nameStyle,familyOf,effectOf} from '../profile/nameStyle'
export {nameStyle} from '../profile/nameStyle'
const colors=['#ffffff','#ff5063','#ff7614','#fcce24','#32d56c','#00bddc','#2299ff','#5974fb','#b880ff','#ff87dc']
const ornaments=[{id:'',name:'Без украшения'},...catalog.filter(x=>x.kind==='ornament'&&x.id.startsWith('nitro-ornament-')&&!/test|placeholder/i.test(x.name))]
export function Face({p}:{p:Profile}){
 return <><span>{p.avatar?<Photo p={p} field="avatar"/>:p.nickname.slice(0,1).toUpperCase()}</span><ArtCanvas id={p.look?.ornament}/></>
}
type Props={p:Profile;patch:(v:Partial<Profile>)=>void}
export function Ornaments({p,patch}:Props){
 const list=useRef<HTMLDivElement>(null)
 const active=ornaments.some(o=>o.id===p.look?.ornament)?p.look?.ornament:''
 useLayoutEffect(()=>{const el=list.current!;el.scrollTop=Math.max(0,ornaments.findIndex(x=>x.id===p.look?.ornament)*74-74)},[])
 return <div ref={list} className="ornaments">{ornaments.map(({name,id})=><button key={id} aria-pressed={active===id} onClick={()=>patch({look:{...p.look,ornament:id||undefined}})}>
 <span className="portrait-avatar"><Face p={{...p,look:{...p.look,ornament:id}}}/></span><span>{name}</span></button>)}</div>
}
export function Wheel({p,patch,mode}:{mode:'font'|'color'|'effect'}&Props){
 const list=useRef<HTMLDivElement>(null)
 const selected=mode==='font'?familyOf(p.nicknameFont):mode==='color'?p.look?.ink:effectOf(p.nicknameEffect)
 const values=mode==='font'?fonts:mode==='effect'?effects:colors
 const index=mode==='color'&&selected&&!values.includes(selected)?-1:Math.max(0,values.indexOf(selected||''))
 const delta=(value:string)=>mode==='font'?{nicknameFont:value}:mode==='color'?{look:{...p.look,ink:value}}:{nicknameEffect:value}
 useLayoutEffect(()=>{const el=list.current!;el.scrollTop=Math.max(0,index)*parseFloat(getComputedStyle(el.children[0]).height)},[mode])
 return <div className={'name-wheel '+mode} ref={list} onScroll={e=>{
   const el=e.currentTarget
   if(mode==='color'&&index===-1&&el.scrollTop===0)return
   const next=values[Math.round(el.scrollTop/parseFloat(getComputedStyle(el.children[0]).height))]
   if(next&&next!==selected)patch(delta(next))
 }}>
 {values.map((v,i)=><button key={v} title={v} aria-label={v} aria-pressed={index===i} onClick={e=>{
   list.current!.scrollTo({top:i*parseFloat(getComputedStyle(e.currentTarget).height),behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})
   patch(delta(v))
 }}><span style={mode==='color'?{background:v}:{...nameStyle({...p,...delta(v)}),'--preview-size':Math.min(11, (['Press Start 2P','Rubik Mono One'].includes(mode==='font'?v:familyOf(p.nicknameFont))?78:112)/Math.max(1,p.nickname.length))+'cqw',fontSize:'clamp(13px,'+Math.min(7.5,(v==='Press Start 2P'?56:89)/Math.max(1,p.nickname.length))+'vw,32px)'} as CSSProperties}>{mode==='color'?'':p.nickname||'Имя'}</span></button>)}
 </div>
}
