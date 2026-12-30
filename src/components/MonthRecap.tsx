import {ChevronRight} from './lucide';
import {useEffect,useRef,useState} from 'react';
import {dayKey} from '../listening';
import type {AppData} from '../types';
import {TrackCover} from './TrackCover';
import {CloseIcon, FlameIcon} from './icons';

export function MonthRecap({data}:{data:AppData}){
  const [today,setToday]=useState(()=>new Date());
  const dialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const next=new Date(today);
    next.setHours(24,0,0,0);
    const id=setTimeout(()=>setToday(new Date()),Math.max(1,next.getTime()-Date.now()));
    return ()=>clearTimeout(id);
  },[today]);
  if(today.getDate()<25)return null;
  const ru=data.settings.language!=='en', key=dayKey(today).slice(0,7);
  const {stats}=data, month=stats.month?.key===key?stats.month:null;
  const days=Object.entries(stats.dailyPlays??{}).filter(([date,n])=>date.startsWith(key)&&n>0);
  const plays=Object.entries(month?.plays??{}).sort((a,b)=>b[1]-a[1]);
  const artists=new Map<string,number>(),genres=new Map<string,number>();
  for(const [id,n] of plays){
    const artist=stats.trackMeta[id]?.artist,genre=month?.genres[id];
    if(artist)artists.set(artist,(artists.get(artist)??0)+n);
    if(genre)genres.set(genre,(genres.get(genre)??0)+n);
  }
  const top=(map:Map<string,number>)=>[...map].sort((a,b)=>b[1]-a[1])[0]?.[0]??'—';
  const date=today.toLocaleDateString(ru?'ru':'en',{month:'long',year:'numeric'});
  const title=ru?'Итоги месяца':'Monthly recap';
  return <>
    <button className="recap-open" onClick={()=>dialog.current?.showModal()}><FlameIcon size={17}/>{title} · {date} <ChevronRight size={16} className="inline-block align-middle shrink-0"/></button>
    <dialog ref={dialog} className="recap" aria-label={title} onClick={e=>{if(e.target===dialog.current)dialog.current.close()}}>
      <section>
        <button className="float-right p-2" aria-label={ru?'Закрыть':'Close'} onClick={()=>dialog.current?.close()}><CloseIcon/></button>
        <small>{date}</small><h2>{title}</h2>
        <div className="recap-data">{[
          [ru?'Запуски':'Plays',days.reduce((a,[,n])=>a+n,0)],[ru?'Активные дни':'Active days',days.length],
          [ru?'Минуты':'Minutes',month?Math.floor(month.seconds/60):'—'],[ru?'Треки':'Tracks',plays.length||'—'],
          [ru?'Артист месяца':'Top artist',top(artists)],[ru?'Жанр месяца':'Top genre',top(genres)]
        ].map(([label,value])=><div key={label}><small>{label}</small><strong>{value}</strong></div>)}</div>
        <h3>{ru?'Чаще всего звучали':'Most played'}</h3>
        {plays.slice(0,5).map(([id,n])=>{const meta=stats.trackMeta[id];return <div key={id} className="flex items-center gap-3 py-1">
          <TrackCover tilt="none" src={meta?.artwork||''} className="h-11 w-11 rounded-xl"/>
          <span className="min-w-0 flex-1 truncate">{meta?.title??id}<small>{meta?.artist}</small></span><b>× {n}</b>
        </div>})}
        <small>{month&&plays.length?(ru?'Время и рейтинги с ':'Time and rankings since ')+month.since.split('-').reverse().join('.'):(ru?'Рейтинг появится после новых прослушиваний':'Play music to start your ranking')}</small>
      </section>
    </dialog>
  </>
}
