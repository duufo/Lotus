// Run from mobile after prepare.mjs. Pass --live to exercise the public endpoint.
import {buildSync} from 'esbuild';
import assert from 'node:assert/strict';
let request;
globalThis.window={Capacitor:{nativePromise:async (_,method,args)=>request(method,args)}};
const code=buildSync({entryPoints:['yandexSearch.ts'],platform:'node',bundle:true,format:'esm',write:false}).outputFiles[0].text;
const {searchYandex,searchCollection}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
request=async (_,args)=>{
 const params=new URL(args.url).searchParams;
 assert.equal(params.get('text'),'Кино & AC/DC + 1');
 assert.equal(params.get('type'),'all');
 return {status:200,data:{result:{text:'Кино & AC/DC + 1'}}};
};
assert.deepEqual(await searchYandex('Кино & AC/DC + 1'),{results:[],collections:[]});
for(const [status,data,message] of [[401,{},/авторизация/],[429,{},/недоступен/],[200,'<html>',/прочитать/],[200,{result:{}},/прочитать/]]){
 request=async()=>({status,data});
 await assert.rejects(searchYandex('x'),message);
}
request=async()=>({status:200,data:{result:{tracks:{results:[{id:7,title:'A',artists:[{name:'B',cover:{type:'from-artist-photos',uri:'avatars.yandex.net/photo/%%'}}]}]}}}});
assert.equal((await searchYandex('A')).results[0].artistPhoto,'https://avatars.yandex.net/photo/100x100');
const controller=new AbortController();
let cancel,requestId;
request=(method,args)=>{
 if(method==='cancelRequest'){assert.equal(args.requestId,requestId);cancel(Error('cancelled'));return}
 requestId=args.requestId;
 return new Promise((_,reject)=>{cancel=reject});
};
const task=searchYandex('x',controller.signal);
controller.abort();
await assert.rejects(task,/cancelled/);
console.log('Yandex request encoding, empty results, errors and cancellation OK');
if(process.argv.includes('--live')){
 request=async (_,args)=>{
  const response=await fetch(args.url,{headers:args.headers});
  return {status:response.status,data:await response.text()};
 };
 for(const name of ['Radiohead','Кино']){
  const {results,collections}=await searchYandex(name);
  assert(results.length);
  console.log(name,results.length,'tracks');
  for(const category of ['artists','albums','playlists']){
   const list=collections.filter(c=>c.category===category);
   assert(list.length);
   const detail=await searchCollection(list[0]);
   console.log(name,category,list.length,list[0].name,detail.length);
   assert(detail.length);
  }
 }
}