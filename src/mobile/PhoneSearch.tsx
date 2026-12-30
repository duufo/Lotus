import {trackPress} from '../mobile/trackPress';
import {Releases} from './Releases';
import {ArtistAvatar} from '../components/ArtistAvatar';
import {ArtistActions} from '../components/ArtistActions';
import {TrackStatus} from '../components/TrackStatus';
import type {Settings} from '../types';
import {HeartIcon as FavoriteGlyph} from '../components/icons';
import {SearchStart} from './SearchStart'
import {WindowRows} from './WindowRows';
import {useEffect,useMemo,useState} from 'react';
import {PlatformIcon} from '../components/PlatformIcon';
import {SearchIcon,CloseIcon,CheckIcon,PlusIcon,GlobeIcon,ChevronLeftIcon} from '../components/icons';
import {TrackCover} from '../components/TrackCover';
import {formatTime} from '../utils';
import type {SourceFilter,Track,Source,SearchCollection,SearchResponse} from '../types';

const platforms={soundcloud:'SoundCloud',youtube:'YouTube Music',yandex:'Яндекс Музыка',spotify:'Spotify',itunes:'Apple Music'};
type Service=keyof typeof platforms;
const services=Object.keys(platforms) as Service[];
function Logo({id}:{id:SourceFilter}){return id==='all'?<GlobeIcon size={24}/>:<PlatformIcon source={id} size={26}/>}

export function PhoneSearch({recent,settings,change,hiddenSources,changeServices,showPlatforms=true,like,liked,play,add,importUrl,query,setQuery,source,setSource}:{
 recent?:Track[];settings?:Settings;change?:(patch:Partial<Settings>)=>void;hiddenSources?:Source[];changeServices:(hiddenSources:Service[])=>void;showPlatforms?:boolean;like:(t:Track)=>void;liked:string[];play:(tracks:Track[],index:number)=>void;add:(track:Track)=>void;importUrl:(url:string)=>void;
 query:string;setQuery:(q:string)=>void;source:SourceFilter;setSource:(s:SourceFilter)=>void
}){
 const [sheet,show]=useState(false),[filter,select]=useState(0),[detail,open]=useState('');
 const [list,set]=useState<Track[]>([]),[busy,loading]=useState(false),[error,fail]=useState('');
 const [collections,setCollections]=useState<SearchCollection[]>([]),[collection,choose]=useState<SearchCollection>();
 const [attempt,retry]=useState(0),[detailAttempt,retryDetail]=useState(0);
 const [songs,setSongs]=useState<Track[]>([]),[detailError,detailFail]=useState(''),[pending,wait]=useState(false);
 const enabled=useMemo(()=>services.filter(id=>!hiddenSources?.includes(id)),[hiddenSources]);
 function toggle(id:Service){
  const next=enabled.includes(id)?enabled.filter(key=>key!==id):[...enabled,id];
  if(filter===4&&!next.includes('yandex'))select(0);
  changeServices(services.filter(key=>!next.includes(key)));
  setSource(next.length===1?next[0]:'all');
 }
 const q=query.trim(),link=/^https:\/\//i.test(q);
 useEffect(()=>{
   const controller=new AbortController(),{signal}=controller;
   open('');choose(undefined);set([]);setCollections([]);fail('');loading(!!q&&!link);
   if(!q||link)return;
   function receive({results,collections=[],errors}:SearchResponse){
    if(signal.aborted)return;
    set(results);setCollections(collections);loading(false);
    const failed=Object.keys(errors) as Service[];
    if(!navigator.onLine&&!results.length&&!collections.length)fail('Нет подключения к интернету');
    else if(failed.length===enabled.length&&failed.length)fail(errors.yandex||errors[failed[0]]!);
    else if(failed.includes('yandex'))fail('Яндекс Музыка · '+errors.yandex);
    else if(failed.length&&!results.length&&!collections.length)fail('Нет ответа от '+failed.map(k=>platforms[k]).join(', '));
   }
   const timer=setTimeout(()=>window.api.search(q,enabled.length===1?enabled[0]:'all',enabled,signal,receive)
    .then(receive).catch(()=>{if(!signal.aborted){loading(false);fail(navigator.onLine?'Не удалось выполнить поиск':'Нет подключения к интернету')}}),300);
   return ()=>{controller.abort();clearTimeout(timer)};
 },[q,source,enabled,attempt]);
 useEffect(()=>{
  if(!collection)return;
  const controller=new AbortController();
  const {signal}=controller;
  wait(true);detailFail('');setSongs([]);
  window.api.searchCollection!(collection,signal)
   .then(list=>{if(!signal.aborted)setSongs(list)})
   .catch(()=>{if(!signal.aborted)detailFail(navigator.onLine?'Не удалось загрузить треки':'Нет подключения к интернету')})
   .finally(()=>{if(!signal.aborted)wait(false)});
  return ()=>controller.abort();
 },[collection,detailAttempt]);
 const category=['','','albums','artists','playlists'][filter];
 const cards=collection||detail?[]:filter===0?(['artists','albums','playlists'] as const).flatMap(id=>collections.filter(c=>c.category===id).slice(0,1)):collections.filter(c=>c.category===category);
 const group=(t:Track)=>filter===2?(t.album?t.album+' · '+t.artist:''):t.artist;
 const groups=(filter===2||filter===3)&&!detail&&!collection;
 const rows=collection?songs:filter===4?[]:groups?[...new Map(list.filter(t=>group(t)&&(t.source!=='yandex'||!cards.length)).map(t=>[group(t),t])).values()]:detail?list.filter(t=>group(t)===detail):list;
 const counts=new Map<string,number>();
 if(groups)for(const track of list){
  const key=group(track);
  counts.set(key,(counts.get(key)??0)+1);
 }
 const overview=filter===0&&!collection&&!detail;
 const first=overview?(rows.find(t=>t.artist.toLowerCase()===q.toLowerCase())??rows[0]):undefined;
 const hasAlbums=overview&&rows.some(t=>t.album);
 const favorites=new Set(liked);
 useEffect(()=>{
   if(!first||!settings||busy||settings.quickStart===false||!navigator.onLine||first.source==='local'||!window.lotusNative)return;
   const net=(navigator as Navigator&{connection?:{saveData?:boolean}}).connection;
   if(net?.saveData)return;
   const timer=setTimeout(()=>void window.api.resolveStream(first,settings.sourcePriority,settings.audioQuality).catch(()=>{}),380);
   return ()=>clearTimeout(timer);
 },[busy,first?.id,settings?.quickStart,settings?.sourcePriority,settings?.audioQuality]);
 const problem=collection?detailError:error;
 const skeleton=<div role="status" className="search-loading"><span>Ищем музыку…</span>{[1,2,3,4,5].map(i=><i key={i}/>)}</div>;
 return <section className="ph-search ph-scroll"><h1 className="sr-only">Поиск</h1>
   <div className="ph-line"><label><SearchIcon size={22}/><input aria-label="Поиск" type="text" enterKeyHint="search" placeholder="Трек, артист или ссылка" value={query} onChange={e=>setQuery(e.target.value)}/>
   {query&&<button aria-label="Очистить" onClick={()=>setQuery('')}><CloseIcon size={20}/></button>}</label>
   <button className="ph-circle" aria-label="Площадка" onClick={()=>show(true)}><Logo id={enabled.length===1?enabled[0]:'all'}/></button></div>
   <div className="ph-filters">{['Всё','Треки','Альбомы','Артисты',...(enabled.includes('yandex')?['Плейлисты']:[])].map((name,i)=><button key={i} aria-pressed={i===filter} onClick={()=>{select(i);open('');choose(undefined)}}>{name}</button>)}</div>
   {link?<button className="ph-primary" onClick={()=>importUrl(q)}>Импортировать по ссылке</button>:!q?<SearchStart tracks={recent??[]} choose={name=>{select(0);setQuery(name)}}/>:
    busy?skeleton:<>{problem&&<div className="search-problem" role="status">{problem}<button onClick={()=>collection?retryDetail(n=>n+1):retry(n=>n+1)}>Повторить</button></div>}
    {(detail||collection)&&<button data-phone-detail className="ph-item" onClick={()=>{open('');choose(undefined)}}><ChevronLeftIcon/>{collection?.name||detail}</button>}
    {collection&&pending?skeleton:<><div className="studio-results">
    {first&&settings&&change&&<div className="ph-discovered"><button data-artist={first.artist}><ArtistAvatar name={first.artist} src={first.artistPhoto} size={60}/><span><b>{first.artist}</b><small>Исполнитель</small></span></button><ArtistActions name={first.artist} settings={settings} change={change} compact/></div>}
    {(first?cards.filter(item=>item.category!=='artists'&&!hasAlbums):cards).map(item=><div key={item.category+':'+item.owner+':'+item.id} className="ph-track">
     <button data-artist={item.category==="artists"?item.name:undefined} onClick={()=>{wait(true);detailFail('');choose(item)}}><TrackCover thumbnail src={item.artwork} className={'h-12 w-12 shrink-0 '+(item.category==='artists'?'rounded-full':'rounded-xl')}/>
     <span><b>{item.name}</b><small>{{artists:'Артист',albums:'Альбом',playlists:'Плейлист'}[item.category]} · {item.subtitle}</small></span></button>
     {showPlatforms&&<PlatformIcon source="yandex" size={16}/>}</div>)}
    <WindowRows length={hasAlbums?Math.min(rows.length,4):rows.length} render={i=>{const t=rows[i];return (<div {...trackPress(groups?undefined:t)} className="ph-track" key={t.id+i} onClick={e=>{if(!groups&&!(e.target as Element).closest("button"))play(rows,i)}}>
     <button data-artist={groups&&filter===3?t.artist:undefined} onClick={()=>groups?open(group(t)):play(rows,i)}><TrackCover thumbnail src={t.artwork} className="h-12 w-12 shrink-0 rounded-xl"/>
     <span><b>{groups?group(t):t.title}</b><small>{groups?counts.get(group(t))+' тр.':t.artist}</small></span></button>
     {!groups&&<TrackStatus track={t}/>}{!groups&&<><button aria-label="Нравится" aria-pressed={favorites.has(t.id)} onClick={()=>like(t)}><FavoriteGlyph filled={favorites.has(t.id)} size={18}/></button><button aria-label="В медиатеку" onClick={()=>add(t)}><PlusIcon size={20}/></button></>}</div>)}}/>
     {hasAlbums&&<Releases title="Альбомы" list={rows} play={play}/>}
     </div>{!rows.length&&!cards.length&&!problem&&<p role="status">{enabled.length?'Ничего не найдено':'Включите источники поиска'}</p>}</>}</>}
   {sheet&&<div className="ph-shade" onClick={()=>show(false)}><div className="ph-sheet" role="dialog" aria-label="Площадки" onClick={e=>e.stopPropagation()}>
     <h2>Источники поиска</h2><div>{services.map(id=><button className="ph-item" key={id} aria-pressed={enabled.includes(id)} onClick={()=>toggle(id)}><Logo id={id}/>{platforms[id]}{enabled.includes(id)&&<CheckIcon className="ml-auto"/>}</button>)}</div>
     <button className="ph-primary w-full" onClick={()=>show(false)}>Готово</button>
   </div></div>}
 </section>
}
