import {fetchJson} from './utils.js';
import {mapTrack,getClientId} from './soundcloud.js';
import {mapYandex} from './yandex.js';
import {importLink} from './spotify.js';
import type {Track} from '../types.js';

export async function trends(source:string):Promise<Track[]>{
 switch(source){
 case 'spotify':return (await importLink('https://open.spotify.com/playlist/37i9dQZEVXbMDoHDwVN2tF')).tracks;
 case 'soundcloud':{
  const res=await fetchJson('https://api-v2.soundcloud.com/charts?kind=top&genre=soundcloud%3Agenres%3Aall-music&limit=25&client_id='+encodeURIComponent(await getClientId()),9500);
  return res.collection.filter((i:any)=>i.track?.id).map((i:any)=>mapTrack(i.track));
 }
 case 'yandex':{
  const res=await fetchJson('https://api.music.yandex.net/landing3/chart/russia',9500);
  return res.result.chart.tracks.map((i:any)=>mapYandex(i.track||i)).filter(Boolean);
 }
 case 'itunes':{
  const res=await fetchJson('https://rss.applemarketingtools.com/api/v2/us/music/most-played/25/songs.json',9500);
  return res.feed.results.map((i:any)=>({id:'it:'+i.id,title:i.name,artist:i.artistName,sourceUrl:i.url,artwork:i.artworkUrl100.replace('100x100','600x600'),duration:0,source:'itunes',addedAt:Date.now()}));
 }
 default:return [];
 }
}
export async function bio(name:string){
 if(typeof name!=='string'||!name.trim()||name.length>120)return null;
 for(const lang of ['ru','en']){
  const page=encodeURIComponent(name.trim().replace(/ /g,'_'));
  const info=await fetchJson('https://'+lang+'.wikipedia.org/api/rest_v1/page/summary/'+page,5500).catch(()=>null);
  if(info?.type==='standard'&&/певиц|певец|музык|исполнител|рок-групп|рэпер|singer|musician|rapper|songwriter| band|disc jockey|record producer/i.test(info.description+' '+info.extract?.slice(0,200)))return {text:String(info.extract),url:'https://'+lang+'.wikipedia.org/wiki/'+page};
 }
 return null;
}
