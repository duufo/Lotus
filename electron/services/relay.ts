import {randomUUID} from 'node:crypto';
import type {StreamResponse} from '../types.js';
import {musicFetch} from './network.js';
import {USER_AGENT} from './utils.js';

// The renderer receives only opaque handles to URLs returned by the music providers.
const streams=new Map<string,string>();
function register(url:string){
 if(!url.startsWith('https://'))return url;
 if(streams.size>=256)streams.delete(streams.keys().next().value!);
 const id=randomUUID();
 streams.set(id,url);
 return 'media://stream/'+id;
}
export function forPlayer(stream:StreamResponse):StreamResponse{
 return {...stream,url:register(stream.url),alternates:stream.alternates.map(register),remoteUrl:undefined};
}
export async function forwardAudio(request:Request,cors:Record<string,string>){
 const id=new URL(request.url).pathname.slice(1);
 const url=streams.get(id);
 if(!url)return new Response(null,{status:404,headers:cors});
 if(!['GET','HEAD'].includes(request.method))return new Response(null,{status:405});
 const range=request.headers.get('range');
 const headers=new Headers({'user-agent':USER_AGENT});
 if(range)headers.set('range',range);
 const upstream=await musicFetch(url,{method:request.method,headers,signal:request.signal});
 const output=new Headers(cors);
 for(const name of ['content-length','content-range','content-type','accept-ranges']){
  const value=upstream.headers.get(name);
  if(value)output.set(name,value);
 }
 if(upstream.headers.has('content-encoding'))output.delete('content-length');
 output.set('cache-control','no-store');
 return new Response(upstream.body,{status:upstream.status,headers:output});
}