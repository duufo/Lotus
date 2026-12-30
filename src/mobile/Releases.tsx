import {trackPress} from '../mobile/trackPress';
import {useState} from 'react'
import {TrackCover} from '../components/TrackCover'
import {artistKey,songKey} from '../wave'
import type {Track} from '../types'

export function Releases({list,play,title='Релизы'}:{list:Track[];play:(tracks:Track[],index:number)=>void;title?:string}){
 const [active,open]=useState('')
 const albums=new Map<string,Track[]>(),seen=new Set<string>()
 for(const track of list){
  if(!track.album?.trim()||seen.has(songKey(track)))continue
  seen.add(songKey(track))
  const key=artistKey(track.artist)+'|'+track.album.trim().toLowerCase()
  if(!albums.has(key))albums.set(key,[])
  albums.get(key)!.push(track)
 }
 const artists=new Set<string>()
 const rows=[...albums].map(([key,tracks])=>{
  const artist=artistKey(tracks[0].artist),repeat=artists.has(artist)
  artists.add(artist)
  return {key,tracks,repeat}
 }).sort((a,b)=>Number(a.repeat)-Number(b.repeat)).slice(0,12)
 if(!rows.length)return null
 const selected=albums.get(active)
 return <section className="phone-releases"><h2>{title}</h2><div>
  {rows.map(({key,tracks:[t]})=><button key={key} aria-expanded={key===active} onClick={()=>open(active===key?'':key)}>
    <TrackCover thumbnail src={t.artwork} title={t.album} className="w-full aspect-square rounded-2xl"/><b>{t.album}</b><small>{t.artist}</small></button>)}</div>
   {selected?.map((t,i)=><button {...trackPress(t)} className="ph-item" key={t.id} onClick={()=>play(selected,i)}><TrackCover thumbnail src={t.artwork} className="w-10 h-10 rounded-lg"/><span className="truncate">{t.title}</span></button>)}
 </section>
}