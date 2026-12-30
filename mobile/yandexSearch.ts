import type {SearchCollection, Track} from '../src/types';
import {mapYandex} from './generated/yandex';
import {nativeFetch} from './http';

const host='https://api.music.yandex.net/';
const unavailable='Источник временно недоступен';
const malformed='Не удалось прочитать ответ Яндекс Музыки';

async function request(path:string,signal?:AbortSignal){
 const response=await nativeFetch(host+path,{signal,headers:{accept:'application/json','accept-language':'ru-RU,ru;q=0.9'}});
 if(response.status===401)throw Error('Для поиска требуется авторизация в Яндекс Музыке');
 if(!response.ok)throw Error(unavailable);
 const json=await response.json().catch(()=>null);
 if(!json?.result||json.error)throw Error(malformed);
 return json.result;
}

function tracks(items:any[]):Track[]{
 if(!Array.isArray(items))throw Error(malformed);
 const result=items.map(x=>{
  const raw=x?.track??x;
  const track=mapYandex(raw);
  const photo=raw?.artists?.[0]?.cover;
  if(track&&photo?.type==='from-artist-photos'&&typeof photo.uri==='string'){
   const uri=photo.uri.replace(/^(https?:)?\/\//,'').replace(/%%/g,'100x100');
   if(/^avatars(?:\.mds)?\.yandex\.net\//i.test(uri))track.artistPhoto='https://'+uri;
  }
  return track;
 }).filter((t):t is Track=>!!t);
 if(items.length&&!result.length)throw Error(malformed);
 return result;
}

const numeric=(id:unknown)=>/^\d+$/.test(String(id));
export async function searchYandex(q:string,signal?:AbortSignal){
 // The public endpoint rejects type=tracks. The all response contains independent sections.
 const params=new URLSearchParams({text:q.trim(),type:'all',page:'0'});
 const result=await request('search?'+params,signal);
 function section(key:string):any[]{
  const data=result[key];
  if(data==null)return [];
  const items=Array.isArray(data)?data:data.results;
  if(!Array.isArray(items))throw Error(malformed);
  return items;
 }
 if(typeof result.text!=='string'&&!['artists','albums','tracks','playlists'].some(k=>k in result))throw Error(malformed);
 const collections:SearchCollection[]=[];
 for(const category of ['artists','albums','playlists'] as const){
  for(const item of section(category)){
   const id=category==='playlists'?item?.kind:item?.id;
   const owner=item?.owner?.uid??item?.uid;
   const name=item?.title||item?.name;
   if(!numeric(id)||!name||(category==='playlists'&&!numeric(owner)))continue;
   const uri=String(item.coverUri||item.cover?.uri||item.ogImage||'').replace(/^(https?:)?\/\//,'').replace(/%%/g,'200x200');
   collections.push({category,id:String(id),owner:category==='playlists'?String(owner):undefined,
    name,artwork:uri?'https://'+uri:'',subtitle:item.artists?.[0]?.name||item.owner?.name||'Яндекс Музыка'});
  }
 }
 return {results:tracks(section('tracks')),collections};
}

export async function searchCollection({category,id,owner}:SearchCollection,signal?:AbortSignal){
 if(!numeric(id)||(category==='playlists'&&!numeric(owner)))throw Error(malformed);
 const path=category==='artists'?'artists/'+id+'/tracks?page=0&page-size=50':
  category==='albums'?'albums/'+id+'/with-tracks':'users/'+owner+'/playlists/'+id;
 const result=await request(path,signal);
 return tracks(category==='albums'?result.volumes?.flat():result.tracks);
}