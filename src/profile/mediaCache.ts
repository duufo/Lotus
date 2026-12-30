import paths from './mediaPaths.json';

// Immutable upstream snapshot. File names in the catalog are SHA-256 prefixes.
const base = 'https://raw.githubusercontent.com/JulesZYTB/discord-collectibles-downloader/b15649123faed1665dd5ff25fb1711d687a38c3c/discord_collectibles/';
const limit = 192 * 1024 * 1024;
type Entry = {file:string; size:number; last:number};
type Bridge = { __TAURI_INTERNALS__?: { invoke:(cmd:string,args:{file:string})=>Promise<ArrayBuffer> } };
let database: Promise<IDBDatabase> | undefined;
function openCache(){
  return database ??= new Promise<IDBDatabase>((resolve,reject)=>{
    const req=indexedDB.open('lotus-artwork-v1',1);
    req.onupgradeneeded=()=>{
      req.result.createObjectStore('files');
      req.result.createObjectStore('usage',{keyPath:'file'});
    };
    req.onerror=()=>reject(req.error);
    req.onsuccess=()=>resolve(req.result);
  });
}

async function cache(file:string, bytes?:ArrayBuffer) {
  const db=await openCache();
  return new Promise<ArrayBuffer|undefined>((resolve,reject)=>{
    const tx=db.transaction(['files','usage'],'readwrite');
    const files=tx.objectStore('files'), usage=tx.objectStore('usage');
    let value=bytes;
    const touch=(size:number)=>usage.put({file,size,last:Date.now()});
    tx.oncomplete=()=>resolve(value);
    tx.onabort=()=>reject(tx.error);
    if(!bytes){
      const read=files.get(file);
      read.onsuccess=()=>{value=read.result;if(value)touch(value.byteLength)};
      return;
    }
    files.put(bytes,file);
    touch(bytes.byteLength);
    const all=usage.getAll();
    all.onsuccess=()=>{
      const rows:Entry[]=all.result;
      let total=rows.reduce((n,r)=>n+r.size,0);
      if(total<=limit)return;
      for(const row of rows.sort((a,b)=>a.last-b.last)){
        if(total<=limit)break;
        files.delete(row.file);
        usage.delete(row.file);
        total-=row.size;
      }
    };
  });
}

async function load(file:string,signal:AbortSignal){
  const path=(paths as Record<string,string>)[file];
  if(!path || !/^[a-f0-9]{20}\.(png|webm)$/.test(file))throw Error('Unknown artwork');
  const type=file.endsWith('.webm')?'video/webm':'image/png';
  const cached=await cache(file).catch(()=>undefined);
  if(cached)return new Blob([cached],{type});
  const bridge=(window as Bridge).__TAURI_INTERNALS__;
  const local=await bridge?.invoke('collectible',{file}).catch(()=>undefined);
  if(local?.byteLength)return new Blob([local],{type});
  const url=base+path.split('/').map(encodeURIComponent).join('/');
  const response=await fetch(url,{signal,credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store'});
  if(!response.ok)throw Error('Artwork unavailable');
  const bytes=await response.arrayBuffer();
  const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
  const prefix=Array.from(hash.slice(0,10),b=>b.toString(16).padStart(2,'0')).join('');
  if(prefix!==file.slice(0,20))throw Error('Artwork checksum mismatch');
  await cache(file,bytes).catch(()=>undefined);
  return new Blob([bytes],{type});
}

// One transfer per file, with a small queue for scrolling the gallery.
type Job={users:number;controller:AbortController;result:Promise<Blob>};
const jobs=new Map<string,Job>();
const waiting:Array<()=>void>=[];
let running=0;
function pump(){
  while(running<4 && waiting.length) waiting.shift()!();
}
export function acquireMedia(file:string){
  let job=jobs.get(file);
  if(!job){
    const controller=new AbortController();
    const result=new Promise<Blob>((resolve,reject)=>{
      waiting.push(()=>{
        if(controller.signal.aborted){reject(Error('Cancelled'));return}
        running++;
        const timer=setTimeout(()=>controller.abort(),25000);
        load(file,controller.signal).then(resolve,reject).finally(()=>{
          clearTimeout(timer);
          running--;
          pump();
        });
      });
    });
    job={users:0,controller,result};
    jobs.set(file,job);
    pump();
  }
  const current=job;
  current.users++;
  return {result:current.result,release(){
    if(--current.users===0){
      current.controller.abort();
      jobs.delete(file);
    }
  }};
}
