import {CheckIcon,HeartIcon,PlusIcon} from './icons';
import type {Settings,Track} from '../types';

export const artistKey=(name:string)=>name.trim().toLowerCase();
export function belongsTo(track:Track,name:string){
  const key=artistKey(name);
  return artistKey(track.artist)===key||track.artist.split(/, | & | feat\. /i).some(a=>artistKey(a)===key);
}
export function artistTracks(tracks:Track[],name:string){
  const unique=new Map<string,Track>();
  for(const t of tracks){
    if(!belongsTo(t,name))continue;
    const k=artistKey(t.title);
    if(!unique.has(k)||(unique.get(k)?.plays??-1)<(t.plays??-1))unique.set(k,t);
  }
  return [...unique.values()].sort((a,b)=>(b.plays??-1)-(a.plays??-1));
}

export function ArtistActions({name,settings,change,compact=false}:{name:string;settings:Settings;change:(p:Partial<Settings>)=>void;compact?:boolean}){
  const en=settings.language==='en';
  return <div className="artist-actions">{(['likedArtists','savedArtists'] as const).map(field=>{
    const names=settings[field]??[];
    const same=(n:string)=>artistKey(n)===artistKey(name);
    const active=names.some(same);
    const heart=field==='likedArtists';
    const label=heart?(active?(en?'Unlike artist':'Убрать из любимых'):(en?'Like artist':'В любимые')):
      active?(en?'Remove from library':'Убрать из медиатеки'):(en?'Add to library':'В медиатеку');
    return <button key={field} type="button" aria-label={label} title={label} aria-pressed={active}
      onClick={()=>change({[field]:active?names.filter(n=>!same(n)):[...names,name]})}>
      {heart?<HeartIcon size={18} filled={active}/>:active?<CheckIcon size={18}/>:<PlusIcon size={18}/>}
      {!compact&&!heart&&(active?(en?'Saved':'В медиатеке'):label)}
    </button>
  })}</div>
}

export function playsLabel(n?:number,views=false){
  if(n==null||!Number.isFinite(n))return '';
  const [scale,unit]=n>=1e9?[1e9,'B']:n>=1e6?[1e6,'M']:n>=1000?[1000,'K']:[1,''];
  const count=Number((n/scale).toFixed(n/scale<10?1:0));
  if(views)return count.toLocaleString('ru')+unit+' просмотров на YouTube';
  const noun=unit||n%100>=11&&n%100<=14?'прослушиваний':n%10===1?'прослушивание':n%10>=2&&n%10<=4?'прослушивания':'прослушиваний';
  return count.toLocaleString('ru')+unit+' '+noun;
}
