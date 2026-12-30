import {trackPress} from '../mobile/trackPress';
import {useContext,useState} from 'react'
import {Listening} from '../views/StatisticsView'
import type {AppData} from '../types'
import {TrackCover} from '../components/TrackCover'
import {TrackStatus} from '../components/TrackStatus'
import {HeartIcon,ChevronLeftIcon} from '../components/icons'

export function ProfileLibrary({data}:{data:AppData}){
 const player=useContext(Listening)
 const [selected,select]=useState<string>()
 const tracks=new Map([...data.tracks,...data.recentTracks??[]].map(t=>[t.id,t]))
 const lists=[{id:'__likes',name:'Любимые',trackIds:data.likedIds,artwork:''},...data.playlists]
 const current=lists.find(x=>x.id===selected)
 const songs=current?current.trackIds.flatMap(id=>tracks.get(id)??[]):(data.recentTracks??[]).slice(0,5)
 const since=data.profile.createdAt?new Date(data.profile.createdAt).toLocaleDateString('ru',{month:'long',year:'numeric'}):''
 return <section className="profile-library">
  {current?<button data-phone-detail className="profile-back" onClick={()=>select(undefined)}><ChevronLeftIcon/>{current.name}</button>:songs.length>0&&<h2>Недавние треки</h2>}
  {songs.map((t,i)=><button {...trackPress(t)} className="profile-song" key={t.id+i} onClick={()=>player?.play(songs,i)}>
    <TrackCover thumbnail src={t.artwork} className="h-12 w-12 rounded-xl shrink-0"/><span><b>{t.title}</b><small>{t.artist}</small></span><TrackStatus track={t}/>
  </button>)}
  {current&&!songs.length&&<p>Пока нет доступных треков</p>}
  <h2>Плейлисты</h2>
  <div className="profile-lists">{lists.map((l,i)=><button key={l.id} aria-pressed={selected===l.id} onClick={e=>{
    select(l.id)
    const section=e.currentTarget.closest('section')
    requestAnimationFrame(()=>section?.scrollIntoView({block:'start'}))
  }}>
   {i===0?<span><HeartIcon filled size={40}/></span>:<TrackCover src={l.artwork||tracks.get(l.trackIds[0])?.artwork} className="w-full aspect-square rounded-2xl"/>}
   <b>{l.name}</b><small>{l.trackIds.length} {new Intl.PluralRules('ru').select(l.trackIds.length)==='one'?'трек':new Intl.PluralRules('ru').select(l.trackIds.length)==='few'?'трека':'треков'}</small>
  </button>)}</div>
  {since&&<p>В Lotus · {since}</p>}
 </section>
}
