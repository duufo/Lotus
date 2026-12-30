import type {Session,ProxyConfig} from 'electron';

export type Route={mode:'system'|'direct'|'http'|'socks5';host:string;port:number};
export const defaultRoute:Route={mode:'system',host:'',port:8080};
let active:Route=defaultRoute;
let transport:Session|undefined;
let resumeAt=0;

export function config(route:Route):ProxyConfig{
 if(route.mode==='system'||route.mode==='direct')return {mode:route.mode};
 if(!['http','socks5'].includes(route.mode)||typeof route.host!=='string'||!/^([a-z0-9-]+\.)*[a-z0-9-]+$/i.test(route.host)
  ||route.host.length>253||!Number.isInteger(route.port)||route.port<1||route.port>65535)throw Error('Проверьте адрес и порт прокси');
 return {mode:'fixed_servers',proxyRules:route.mode+'://'+route.host+':'+route.port,proxyBypassRules:'localhost,127.0.0.1,[::1]'};
}
export async function connect(session:Session,route:Route=defaultRoute){
 const settings=config(route);
 await session.setProxy(settings);
 const changed=transport&&JSON.stringify(active)!==JSON.stringify(route);
 active={...route};transport=session;
 if(changed)await session.closeAllConnections();
}
export async function downloaderArgs(){
 if(active.mode==='direct')return ['--proxy',''];
 if(active.mode==='system'){
  if(!transport)return [];
  const rules=await transport.resolveProxy('https://www.youtube.com/');
  const [scheme,server]=rules.split(';')[0].trim().split(/\s+/);
  if(scheme==='DIRECT')return ['--proxy',''];
  if(!server||!['PROXY','HTTPS','SOCKS5','SOCKS'].includes(scheme))throw Error('Неподдерживаемый системный прокси');
  return ['--proxy',(scheme==='PROXY'?'http':scheme==='SOCKS'?'socks4':scheme.toLowerCase())+'://'+server];
 }
 return ['--proxy',config(active).proxyRules!];
}
export async function testRoute(session:Session,route:Route){
 await session.setProxy(config(route));
 await session.closeAllConnections();
 return Promise.all(['https://api.music.yandex.net/','https://api.spotify.com/','https://open.spotify.com/','https://accounts.spotify.com/','https://soundcloud.com/'].map(async url=>{
  const host=new URL(url).hostname,start=Date.now();
  try{
   const r=await session.fetch(url,{method:'HEAD',signal:AbortSignal.timeout(8000),cache:'no-store'});
   return {host,status:r.status,ms:Date.now()-start};
  }catch{return {host,status:0,ms:Date.now()-start}}
 }));
}
export function cooldown(){return Math.max(0,Math.ceil((resumeAt-Date.now())/1000))}
export async function musicFetch(url:string,init?:RequestInit):Promise<Response>{
 const spotify=/(^|\.)spotify\.com$/i.test(new URL(url).hostname);
 if(spotify&&cooldown())throw Error('Spotify временно ограничил запросы. Повторите через '+cooldown()+' с.');
 const response=transport?await transport.fetch(url,init):await globalThis.fetch(url,init);
 if(spotify&&response.status===429){
  const value=response.headers.get('retry-after')?.trim()||'';
  const ms=/^\d+$/.test(value)?1000*Number(value):Date.parse(value)-Date.now();
  resumeAt=Math.max(resumeAt,Date.now()+(Number.isFinite(ms)&&ms>0?ms:60000));
  await response.body?.cancel().catch(()=>{});
  throw Error('Spotify временно ограничил запросы. Повторите через '+cooldown()+' с.');
 }
 return response;
}