import type {Track} from './types';

export type Candidate={id:string;title:string;channel:string;duration:number;official:boolean};
const clean=(s:string)=>s.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const skip=/\b(reaction|cover|remix|shorts?|live|concert|lyrics?|visuali[sz]er|karaoke|audio only|official audio|sped up|slowed)\b|кавер|реакция|концерт|ремикс|текст песни/i;
export function matchScore(track:Track,video:Candidate){
  const title=clean(video.title),artist=clean(track.artist),song=clean(track.title);
  const channel=clean(video.channel).replace(/\s*vevo$/,'');
  const contains=(s:string,t:string)=>(' '+s+' ').includes(' '+t+' ');
  if(!artist||!song||!contains(title,song)||!(contains(title,artist)||channel===artist))return -1;
  if(skip.test(title.replace(song,'')))return -1;
  const delta=track.duration&&video.duration?Math.abs(track.duration-video.duration):0;
  if(delta>Math.max(150,track.duration*.65))return -1;
  return 30+(video.official?28:0)+(channel===artist?20:0)+(/vevo$/i.test(video.channel)?9:0)+
    (title===artist+' '+song||title===song+' '+artist?10:0)-Math.min(25,delta/4);
}
export function localCandidates(files:File[],track:Track){
  return files.map((file,i)=>({file,score:matchScore(track,{id:String(i),title:file.name.replace(/\.[^.]+$/,''),channel:'',duration:0,official:/official|клип/i.test(file.name)})}))
    .filter(x=>x.score>=0).sort((a,b)=>b.score-a.score)[0]?.file;
}

type VideoInfo={id:string;snippet:{title:string;channelTitle:string;liveBroadcastContent:string};contentDetails:{duration:string;dimension:string};status:{embeddable:boolean;privacyStatus:string}};
const cacheKey='lotus-video-catalog-v1';
type Entry={until:number;items:Candidate[]};
function readCache():Record<string,Entry>{
  try{return JSON.parse(localStorage.getItem(cacheKey)||'{}')??{}}catch{return {}}
}
export async function searchMetadata(track:Track,key:string,signal:AbortSignal){
  const name=JSON.stringify([track.artist,track.title,track.duration]);
  const cached=readCache()[name];
  if(cached?.until>Date.now())return cached.items;
  const request=async(method:string,params:Record<string,string>)=>{
    const url=new URL('https://www.googleapis.com/youtube/v3/'+method);
    url.search=new URLSearchParams(params).toString();
    const res=await fetch(url,{headers:{'X-Goog-Api-Key':key},signal,credentials:'omit'});
    if(!res.ok)throw Error(res.status===403?'Проверьте доступ к API и квоту YouTube':'YouTube недоступен · '+res.status);
    return (await res.json()).items??[];
  };
  const hits:{id:{videoId:string}}[]=await request('search',{part:'snippet',type:'video',maxResults:'12',videoEmbeddable:'true',videoCategoryId:'10',q:track.artist+' '+track.title+' official music video'});
  const ids=hits.map(hit=>hit.id.videoId).filter(Boolean);
  const info:VideoInfo[]=ids.length?await request('videos',{part:'snippet,contentDetails,status',id:ids.join(',')}):[];
  const items=info.filter(v=>v.status.embeddable&&v.status.privacyStatus==='public'&&v.snippet.liveBroadcastContent==='none')
    .map(v=>{
      const [,h,m,s]=v.contentDetails.duration.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/)??[];
      return {id:v.id,title:v.snippet.title,channel:v.snippet.channelTitle,duration:Number(h||0)*3600+Number(m||0)*60+Number(s||0),
        official:/official (music )?video|официальный клип/i.test(v.snippet.title)};
    }).filter(v=>v.duration>0&&matchScore(track,v)>=0)
    .sort((a,b)=>matchScore(track,b)-matchScore(track,a)).slice(0,5);
  signal.throwIfAborted();
  const now=Date.now();
  const valid=Object.entries(readCache()).filter(([,v])=>v.until>now).slice(-149);
  try{localStorage.setItem(cacheKey,JSON.stringify({...Object.fromEntries(valid),[name]:{items,until:now+(items.length?7*86400000:3600000)}}))}catch{}
  return items;
}
