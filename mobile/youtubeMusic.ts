import type {Track} from '../src/types';
import {nativeFetch} from './http';
import {fetchText} from './generated/utils';

const origin='https://music.youtube.com';
let version='';
type Run={text:string;navigationEndpoint?:{browseEndpoint?:{browseId?:string}}};
type Song={
 playlistItemData?:{videoId?:string};
 flexColumns?:{musicResponsiveListItemFlexColumnRenderer:{text:{runs:Run[]}}}[];
 fixedColumns?:{musicResponsiveListItemFixedColumnRenderer:{text:{runs:Run[]}}}[];
 thumbnail?:{musicThumbnailRenderer:{thumbnail:{thumbnails:{url:string}[]}}};
};
type Section={musicShelfRenderer?:{contents:{musicResponsiveListItemRenderer?:Song}[]}};

export async function searchMusic(query:string,signal?:AbortSignal):Promise<Track[]>{
 if(!version){
  const html=await fetchText(origin+'/');
  version=html.match(/"INNERTUBE_CLIENT_VERSION"\s*:\s*"([^"]+)"/)?.[1]||'';
  if(!version)throw Error('YouTube Music unavailable');
 }
 const response=await nativeFetch(origin+'/youtubei/v1/search?prettyPrint=false',{
  method:'POST',signal,headers:{'content-type':'application/json','x-youtube-client-name':'67','x-youtube-client-version':version},
  body:JSON.stringify({context:{client:{clientName:'WEB_REMIX',clientVersion:version,hl:'ru'}},query,params:'EgWKAQIIAWoKEAkQBRAKEAMQBA%3D%3D'})
 });
 if(!response.ok){version='';throw Error('HTTP '+response.status)}
 const json=await response.json();
 const sections:Section[]=json.contents?.tabbedSearchResultsRenderer?.tabs?.[0]?.tabRenderer?.content?.sectionListRenderer?.contents??[];
 const tracks:Track[]=[];
 for(const section of sections)for(const {musicResponsiveListItemRenderer:row} of section.musicShelfRenderer?.contents??[]){
  const id=row?.playlistItemData?.videoId;
  if(!row||!id)continue;
  const columns=row.flexColumns?.map(c=>c.musicResponsiveListItemFlexColumnRenderer.text.runs)??[];
  const title=columns[0]?.[0]?.text;
  const metadata=columns.slice(1).flat();
  const artist=metadata.find(run=>run.navigationEndpoint?.browseEndpoint?.browseId?.startsWith('UC'))?.text??columns[1]?.[0]?.text;
  const album=metadata.find(run=>run.navigationEndpoint?.browseEndpoint?.browseId?.startsWith('MPRE'))?.text;
  if(!artist||!title)continue;
  const time=row.fixedColumns?.[0]?.musicResponsiveListItemFixedColumnRenderer.text.runs[0]?.text??metadata.find(run=>/^\d+(:\d{2}){1,2}$/.test(run.text))?.text??'0';
  tracks.push({id:'yt:'+id,title,artist,album,source:'youtube',sourceUrl:origin+'/watch?v='+id,
   artwork:row.thumbnail?.musicThumbnailRenderer.thumbnail.thumbnails.at(-1)?.url??'',
   duration:time.split(':').reduce((n,x)=>60*n+Number(x),0)||0,addedAt:Date.now()});
 }
 return tracks;
}
