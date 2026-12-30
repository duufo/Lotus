import type {AudioQuality,StreamResponse} from '../src/types';
import {nativeFetch,probeAudio} from './http';
import {fetchText} from './generated/utils';

const clients=[
 {clientName:'IOS',clientVersion:'21.26.4',deviceModel:'iPhone16,2',osName:'iOS',osVersion:'18.3.2.22D82',
  userAgent:'com.google.ios.youtube/21.26.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)'},
 {clientName:'ANDROID',clientVersion:'21.26.364',androidSdkVersion:30,osName:'Android',osVersion:'11',
  userAgent:'com.google.android.youtube/21.26.364 (Linux; U; Android 11) gzip'}
];
let visitor='',expires=0;
async function getVisitor(){
 if(visitor&&Date.now()<expires)return visitor;
 const html=await fetchText('https://music.youtube.com/');
 const value=html.match(/"(?:VISITOR_DATA|visitorData)"\s*:\s*("(?:\\.|[^"\\])*")/)?.[1];
 visitor=value?JSON.parse(value):'';
 expires=Date.now()+1800000;
 return visitor;
}
type Format={url?:string;mimeType?:string;bitrate?:number;itag?:number};
function mediaUrl(value?:string){
 if(!value)return false;
 try{
  const url=new URL(value);
  const expiry=Number(url.searchParams.get('expire')||url.pathname.match(/\/expire\/(\d+)/)?.[1]);
  if(expiry&&expiry*1000<Date.now()+30000)return false;
  return url.protocol==='https:'&&url.hostname.endsWith('.googlevideo.com')&&!url.username&&!url.password;
 }catch{return false}
}
// Some responses contain format metadata only. Media3 needs the audio rendition,
// not the master playlist (which would also select and download video).
async function hlsAudio(url:string,headers:Record<string,string>,quality:AudioQuality){
 const manifest=await fetchText(url,8000,headers);
 const renditions=manifest.split(/\r?\n/).filter(line=>line.startsWith('#EXT-X-MEDIA:')&&
  /[:,]TYPE=AUDIO(?:,|$)/.test(line));
 const primary=renditions.filter(line=>!line.includes('DEFAULT=NO'));
 const urls=(primary.length?primary:renditions.filter(line=>!line.includes('LANGUAGE=')&&line.includes('AUTOSELECT=YES'))).map(line=>line.match(/[:,]URI="([^"]+)"/)?.[1]).flatMap(path=>path?[new URL(path,url).href]:[]).filter(mediaUrl);
 return quality==='low'?urls:urls.reverse();
}
export async function* youtubeStreams(videoId:string,quality:AudioQuality,exclude:Set<string>,piped='',signal?:AbortSignal){
 if(!/^[\w-]{11}$/.test(videoId))return;
 let failure='Нет доступной аудиодорожки';
 if(piped){
  try{
   const response=await nativeFetch(piped+'/streams/'+videoId,{signal});
   if(response.ok){
    const body=await response.json();
    const audio:Format[]=body.audioStreams??[];
    const target=quality==='high'?256000:quality==='medium'?128000:64000;
    for(const f of audio.filter(f=>f.url?.startsWith('https://')&&f.mimeType?.startsWith('audio/'))
     .sort((a,b)=>Math.abs((a.bitrate??0)-target)-Math.abs((b.bitrate??0)-target)).slice(0,2)){
     const candidateId='piped:'+videoId+':'+f.bitrate;
     if(!exclude.has(candidateId)&&await probeAudio(f.url!,{}))
      yield {url:f.url!,candidateId,via:'YouTube Music · Piped',cached:false,alternates:[]} satisfies StreamResponse;
    }
   }
  }catch{failure='Сервер Piped не отвечает'}
 }
 signal?.throwIfAborted();
 const visitorData=await getVisitor().catch(()=>'');
 for(const client of clients){
  signal?.throwIfAborted();
  try{
   const headers:Record<string,string>={'User-Agent':client.userAgent,'X-YouTube-Client-Name':client.clientName==='IOS'?'5':'3',
    'X-YouTube-Client-Version':client.clientVersion};
   if(visitorData)headers['X-Goog-Visitor-Id']=visitorData;
   const response=await nativeFetch('https://youtubei.googleapis.com/youtubei/v1/player?prettyPrint=false',{
    method:'POST',signal,headers:{...headers,'Content-Type':'application/json'},
    body:JSON.stringify({videoId,context:{client:{...client,hl:'en',visitorData}}})
   });
   if(!response.ok){
    console.info('stream: YouTube HTTP',response.status);
    failure=response.status===429?'YouTube Music временно ограничил запросы':'YouTube Music отклонил запрос (HTTP '+response.status+')';
    continue;
   }
   const data=await response.json();
   if(data.playabilityStatus?.status!=='OK'){
    const status=data.playabilityStatus;
    console.info('stream: YouTube restricted',String(status?.status).replace(/[^A-Z_]/g,'').slice(0,30));
    if(status?.status==='LOGIN_REQUIRED')throw new Error('YouTube Music требует входа в аккаунт');
    if(/premium|subscriber|members.only/i.test(status?.reason??''))throw new Error('Для этой записи нужна подписка YouTube Music');
    failure='YouTube Music ограничил доступ к записи';
    continue;
   }
   if(data.videoDetails?.videoId!==videoId){console.info('stream: mismatched video id');continue}
   const formats:Format[]=[...(data.streamingData?.adaptiveFormats??[]),...(data.streamingData?.formats??[])];
   console.info('stream: YouTube',client.clientName,'formats',formats.length,'audio URLs',
    formats.filter(f=>f.mimeType?.startsWith('audio/')&&mediaUrl(f.url)).length,'HLS',!!data.streamingData?.hlsManifestUrl);
   const target=quality==='high'?256000:quality==='medium'?128000:64000;
   const score=(f:Format)=>Math.abs((f.bitrate??0)-target);
   const audio=formats.filter(f=>f.mimeType?.startsWith('audio/')&&f.url?.startsWith('https://')).sort((a,b)=>score(a)-score(b));
   for(const f of audio.filter(f=>mediaUrl(f.url)).slice(0,4)){
    signal?.throwIfAborted();
    if(!mediaUrl(f.url))continue;
    const candidateId='yt:'+videoId+':'+headers['X-YouTube-Client-Name']+':'+(f.itag??f.mimeType);
    if(exclude.has(candidateId))continue;
    if(!await probeAudio(f.url!,headers).catch(()=>false)){exclude.add(candidateId);failure='Сервер YouTube Music не отдаёт аудио';continue}
    yield {url:f.url!,candidateId,headers,via:'YouTube Music',alternates:[],cached:false} satisfies StreamResponse;
   }
   const manifest=data.streamingData?.hlsManifestUrl;
   if(mediaUrl(manifest)){
    const urls=await hlsAudio(manifest,headers,quality);
    for(const [index,url] of urls.entries()){
     const candidateId='hls:'+videoId+':'+client.clientName+':'+index;
     if(!exclude.has(candidateId))
      yield {url,candidateId,hls:true,headers,via:'YouTube Music',alternates:[],cached:false} satisfies StreamResponse;
    }
   }
  }catch(error){
   if(error instanceof Error&&/требует входа|нужна подписка/.test(error.message))throw error;
   failure='Не удалось подключиться к YouTube Music';
  }
 }
 throw Error(failure);
}
