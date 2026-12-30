import {trackPress} from '../mobile/trackPress';
import { useMediaMenu } from '../components/MediaMenu';
import { Metric } from '../components/Metric';
import { SectionTitle, FeaturePanel } from '../components/beta-ui/Presentation'
import {RubberSegment} from '../components/beta-ui/RubberSegment'
import { useState } from 'react';
import type { AppData, Track } from '../types';
import { ArtistAvatar } from '../components/ArtistAvatar';
import { TrackCover } from '../components/TrackCover';
import { PlayIcon, ClockIcon, HeartIcon, FlameIcon } from '../components/icons';
import { useT } from '../i18n';
import { ProfileBadge } from '../components/ProfileBadge';
import { currentStreak, dayKey } from '../listening';

import {createContext,useContext} from 'react';
import {songKey} from '../wave';
import {formatTime} from '../utils';


type Playback={current:Track|null;isPlaying:boolean;currentTime:number;duration:number;toggle:()=>unknown};
export const Listening=createContext<{player:Playback;pin:(pins:string[])=>void;play:(tracks:Track[],i:number)=>void}|null>(null);

function LiveCard(){
  const p=useContext(Listening)?.player;
  const t=p?.current;
  const ru=useT().lang==='ru';
  if(!p||!t)return null;
  const duration=p.duration||t.duration;
  return <button className="ls-live" onClick={()=>void p.toggle()}>
    <TrackCover src={t.artwork} className="h-16 w-16 rounded-xl"/>
    <span><b>{t.title}</b><small>{t.artist}</small><span className="ls-meter">{formatTime(p.currentTime)}
    <progress max={duration||1} value={p.currentTime}/>{formatTime(duration)}</span></span>
    <small>{p.isPlaying?(ru?'Играет':'Playing'):(ru?'На паузе':'Paused')}</small>
  </button>
}
type Props={embedded?:boolean;data:AppData;onPlayList?:(tracks:Track[],index:number)=>void};
export function StatisticsView({data,onPlayList,embedded}:Props){
  const api=useContext(Listening);
  const play=onPlayList??api?.play;
  const {lang,t}=useT(),ru=lang==='ru';
  const openMenu=useMediaMenu();
  const {stats,profile}=data;
  const events=data.waveEvents??[];
  const outcomes=events.filter(e=>e.outcome==='completed').length;
  const skips=events.filter(e=>e.outcome==='skipped').length;
  const month=stats.month?.key===dayKey().slice(0,7)?stats.month:undefined;
  const [all,period]=useState(!month);
  const [editing,edit]=useState(false);
  const recent=data.recentTracks??[];
  const byId=new Map([...data.tracks,...recent].map(x=>[x.id,x]));
  const counts=all?stats.trackPlays:month?.plays??{};
  const ranked=Object.entries(counts).sort((a,b)=>b[1]-a[1]);
  const top=ranked.slice(0,5);
  const playable=top.flatMap(([id])=>byId.get(id)??[]);
  const names=new Map<string,number>();
  for(const [id,n] of ranked){
    const name=(byId.get(id)??stats.trackMeta?.[id])?.artist;
    if(name)names.set(name,(names.get(name)??0)+n);
  }
  const artists=(all&&Object.keys(stats.artistSeconds).length?Object.entries(stats.artistSeconds):[...names]).sort((a,b)=>b[1]-a[1]).slice(0,4);
  const seconds=Math.floor(all?stats.secondsListened:month?.seconds??0);
  const duration=seconds<60?seconds+(ru?' с':' s'):(seconds>=3600?Math.floor(seconds/3600)+(ru?' ч ':' h '):'')+Math.floor(seconds%3600/60)+(ru?' мин':' min');
  const empty=<p>{t('stats.noData')}</p>;
  const periodName=all?(ru?'Всё время':'All time'):(ru?'Месяц':'Month');
  const pins=(profile.pins??[]).filter(id=>data.playlists.some(p=>p.id===id)).slice(0,4);
  const age=(track:Track)=>{
    const at=data.waveLast?.[songKey(track)];
    if(!at)return '';
    const minutes=Math.floor((Date.now()-at)/60000);
    return new Intl.RelativeTimeFormat(ru?'ru':'en',{numeric:'auto',style:'short'}).format(-Math.max(0,minutes>=1440?Math.floor(minutes/1440):minutes>=60?Math.floor(minutes/60):minutes),minutes>=1440?'day':minutes>=60?'hour':'minute');
  };
  return <div className={'listening-board '+(embedded?'':'ls-page')}>
    {!embedded&&<h1>{t('title.stats')}</h1>}
    <div className="ls-totals">
      {[[stats.totalPlays,ru?'Запусков':'Plays'],[Object.keys(stats.trackPlays).length,ru?'Разных треков':'Unique tracks'],[Object.keys(stats.artistSeconds).length,ru?'Исполнителей':'Artists'],[currentStreak(stats),ru?'Дней подряд':'Day streak']].map(([value,label])=><div key={label}><strong>{value}</strong><span>{label}</span></div>)}
    </div>
    <div className="ls-grid"><div>
      <section><header><h2>{ru?'Топ треков':'Top tracks'}</h2><button onClick={()=>period(!all)}>{periodName}</button><strong>{duration}</strong></header>
      {!top.length&&empty}
      {top.map(([id,n],i)=>{
        const track=byId.get(id),meta=track??stats.trackMeta?.[id];
        return <button {...trackPress(track)} className="ls-row" key={id} disabled={!track} onContextMenu={e=>track&&openMenu?.(e,track)} onClick={()=>play?.(playable,playable.findIndex(x=>x.id===id))}>
          <em>{i+1}</em><TrackCover src={meta?.artwork??''} className="w-10 h-10 rounded-lg"/>
          <span><b>{meta?.title??id}</b><small>{meta?.artist}</small></span><small>{n}×</small>
        </button>
      })}</section>
      <section><header><h2>{ru?'Недавние':'Recent'}</h2></header>
        {!recent.length&&empty}
        {recent.slice(0,5).map((track,i)=><button {...trackPress(track)} className="ls-row" key={track.id} onContextMenu={e=>openMenu?.(e,track)} onClick={()=>play?.(recent,i)}>
        <TrackCover src={track.artwork} className="w-10 h-10 rounded-lg"/><span><b>{track.title}</b><small>{track.artist}</small></span><small>{age(track)}</small></button>)}
      </section>
    </div><div>
      {events.length>0&&<section>
        <header><h2>{ru?'Моя волна':'My Wave'}</h2><small>{ru?'Последние запуски':'Recent starts'} · {events.length}</small></header>
        <p>{ru?'Новые треки':'New tracks'} · {events.filter(e=>e.fresh).length}　{ru?'Новые артисты':'New artists'} · {events.filter(e=>e.newArtist).length}</p>
        <p>{ru?'Прослушано >80%':'Played >80%'} · {outcomes}　{ru?'Пропущено до 15 с':'Skipped before 15s'} · {skips}</p>
        <p>{ru?'Лайки':'Likes'} · {events.filter(e=>e.liked).length}　{ru?'На повторе':'Repeated'} · {events.filter(e=>e.repeat).length}</p>
      </section>}
      <section className="ls-artists"><header><h2>{ru?'Топ исполнителей':'Top artists'}</h2><button onClick={()=>period(!all)}>{periodName}</button></header>
        {!artists.length&&empty}
        <div className="ls-cloud" aria-hidden>{artists.map(([name])=><ArtistAvatar key={name} name={name} size={86}/>)}</div>
        {artists.map(([name],i)=><button className="ls-chip" key={name} data-artist={name}>{i+1}<ArtistAvatar name={name} size={26}/><b>{name}</b></button>)}
      </section>
      <section><header><h2>{ru?'Закреплённые плейлисты':'Pinned playlists'}</h2>
      {!!data.playlists.length&&<button className="ls-pin" onClick={()=>edit(!editing)}>{editing?(ru?'Готово':'Done'):pins.length?(ru?'Изменить':'Edit'):(ru?'Закрепить':'Pin')}</button>}</header>
      {!editing&&!pins.length&&<p>{data.playlists.length?(ru?'Выберите до четырёх плейлистов':'Choose up to four playlists'):(ru?'Создайте плейлист в медиатеке, чтобы закрепить его здесь':'Create a playlist in Library to pin it here')}</p>}
      {data.playlists.filter(p=>editing||pins.includes(p.id)).map(p=>{
        const tracks=p.trackIds.flatMap(id=>byId.get(id)??[]);
        const active=pins.includes(p.id);
        return <button key={p.id} className="ls-row" disabled={editing?!active&&pins.length>=4:!tracks.length}
          onClick={()=>editing?api?.pin(active?pins.filter(id=>id!==p.id):[...pins,p.id]):play?.(tracks,0)}>
          <TrackCover src={p.artwork||tracks[0]?.artwork} className="w-10 h-10 rounded-lg"/><span><b>{p.name}</b></span>{editing?(active?'✓':'+'):tracks.length}</button>
      })}</section>
      <ActivityChart stats={stats}/>
      <LiveCard/>
    </div></div>
  </div>
}

export function ActivityChart({stats}:{stats:AppData["stats"]}){
  const ru=useT().lang==="ru";
  const [period,setPeriod]=useState(14);
  const [focus,setFocus]=useState<number|null>(null);
  const days=Array.from({length:period},(_,i)=>{
    const date=new Date();
    date.setDate(date.getDate()+1-period+i);
    return {key:dayKey(date),label:date.toLocaleDateString(ru?'ru-RU':'en-GB',{day:'numeric',month:'short'}),count:stats.dailyPlays?.[dayKey(date)]??0};
  });
  const activeDays=days.filter(day=>day.count>0).length;
  const best=days.reduce((a,b)=>a.count>b.count?a:b);
  const peak=Math.max(1,...days.map(d=>d.count));
  const selected=focus===null?best:days[focus]!;
  const total=days.reduce((n,d)=>n+d.count,0);
  return <FeaturePanel className="chart-v2 rounded-card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2>{ru?'Активность':'Activity'} <small><Metric value={total}/> {ru?'за период':'in period'}</small></h2>
          <RubberSegment className="period-tabs">{[7,14,30].map(n=>
            <button key={n} aria-pressed={period===n} onClick={()=>{setFocus(null);setPeriod(n)}}>{n} {ru?'дней':'days'}</button>)}</RubberSegment>
        </div>
        <div className="chart-caption">
          <span aria-live="polite">{focus===null && total>0 && (ru?'Пик · ':'Peak · ')}{selected.label} · {ru?'запусков':'plays'} <b><Metric value={selected.count}/></b></span>
          <span>{ru?'Активных дней':'Active days'} <b><Metric value={activeDays}/> / <Metric value={period}/></b></span>
        </div>
        <div className="bars-v2" key={period} onMouseLeave={()=>setFocus(null)} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))setFocus(null)}}>
          {days.map((day,i)=><button key={day.key} aria-label={day.label+' · '+day.count} aria-pressed={day===selected}
            onMouseEnter={()=>setFocus(i)} onFocus={()=>setFocus(i)} onClick={()=>setFocus(i)}>
            <i style={{animationDelay:i*12+"ms",height:day.count?Math.max(4,day.count/peak*100)+"%":"3px", opacity:day.count?1:.14}}/>
            
          </button>)}
        </div>
        <div className="mt-2 flex justify-between text-xs text-dim">{[0,Math.floor(period/2),period-1].map(i=><span key={i}>{days[i].label}</span>)}</div>
      </FeaturePanel>;
}
