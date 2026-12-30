import type {StreamResponse, Track} from '../types';

// Electron already caches in its main process. The WebView relay uses no-store.
// Keep automatic copies separate from explicit offline downloads.
const limit = 3 * 1024 ** 3;
const maxFile = 64 * 1024 ** 2;
const stores = ['files', 'usage'];
type Usage = {id:string; bytes:number; at:number};
let opening: Promise<IDBDatabase> | undefined;
let writing: AbortController | undefined;

function database() {
  if (!opening) {
    opening = new Promise<IDBDatabase>((resolve,reject) => {
      const request = indexedDB.open('lotus-playback',1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore('files');
        request.result.createObjectStore('usage',{keyPath:'id'});
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    opening.catch(() => { opening=undefined });
  }
  return opening;
}

function complete(tx:IDBTransaction) {
  return new Promise<void>((resolve,reject)=>{
    tx.oncomplete=()=>resolve();
    tx.onabort=()=>reject(tx.error);
  });
}

const enabled = () => '__TAURI_INTERNALS__' in window && !window.lotusNative && typeof indexedDB !== 'undefined';

export async function playbackUsage() {
  const total={files:0,bytes:0};
  if (!enabled()) return total;
  const tx=(await database()).transaction('usage');
  const rows=tx.objectStore('usage').getAll();
  await complete(tx);
  for (const row of rows.result) { total.files++; total.bytes+=row.bytes }
  return total;
}

export async function clearPlaybackCache(id?:string) {
  if (!enabled()) return;
  if (!id) writing?.abort();
  const tx=(await database()).transaction(stores,'readwrite');
  for (const name of stores) {
    const store=tx.objectStore(name);
    if (id) store.delete(id); else store.clear();
  }
  await complete(tx);
}

async function standalone(blob:Blob){
  if(blob.size<8)return false;
  const bytes=new Uint8Array(await blob.slice(4,8).arrayBuffer());
  return !['styp','moof','mdat','sidx'].includes(String.fromCharCode(...bytes));
}

export async function lookupAudio(track:Track,id:string):Promise<StreamResponse|undefined> {
  if (!enabled() || track.source==='local') return;
  const tx=(await database()).transaction(stores,'readwrite');
  const req=tx.objectStore('files').get(id);
  const info=tx.objectStore('usage').get(id);
  info.onsuccess=()=>{
    if (req.result) tx.objectStore('usage').put({id,at:Date.now(),bytes:req.result.size,candidateId:info.result?.candidateId});
  };
  await complete(tx);
  if (req.result&&await standalone(req.result)) return {candidateId:info.result?.candidateId,url:URL.createObjectURL(req.result),cached:true,cors:true,via:'Cache',alternates:[]};
}

export function cancelWrite() { writing?.abort() }

export async function cachePlaying(track:Track,id:string,result:StreamResponse,feed?:Promise<Blob|undefined>) {
  cancelWrite();
  if (!enabled() || track.source==='local' || result.cached || result.hls || !result.cors ||
      !/^http:\/\/127\.0\.0\.1:\d+\/audio\//.test(result.url)) return;
  const connection=(navigator as Navigator & {connection?:{saveData?:boolean;effectiveType?:string}}).connection;
  if (connection?.saveData || connection?.effectiveType?.includes('2g')) return;
  const controller=writing=new AbortController();
  const {signal}=controller;
  try {
    let blob:Blob|undefined;
    if(feed){
      blob=await feed;
    }else{
      const response=await fetch(result.url,{signal,priority:'low'});
      const bytes=Number(response.headers.get('content-length'));
      const mime=response.headers.get('content-type')?.split(';')[0]??'';
      if (response.status!==200 || !(bytes>0 && bytes<=maxFile) ||
          !(mime.startsWith('audio/') || mime==='video/webm' || mime==='video/mp4')) {
        controller.abort();
        return;
      }
      blob=await response.blob();
      if (blob.size!==bytes) return;
    }
    if(!blob||signal.aborted||!await standalone(blob))return;
    const bytes=blob.size;
    const file=blob;
    const db=await database();
    if (signal.aborted) return;
    const tx=db.transaction(stores,'readwrite');
    const usage=tx.objectStore('usage'), files=tx.objectStore('files');
    const rows=usage.getAll();
    rows.onsuccess=()=>{
      const others:Usage[]=rows.result.filter(row=>row.id!==id);
      let total=others.reduce((sum,row)=>sum+row.bytes,bytes);
      if (total>limit) {
        for (const row of others.sort((a,b)=>a.at-b.at)) {
          files.delete(row.id);
          usage.delete(row.id);
          total-=row.bytes;
          if (total<=limit*.9) break;
        }
      }
      files.put(file,id);
      usage.put({id,at:Date.now(),bytes,candidateId:result.candidateId});
    };
    await complete(tx);
  } finally {
    if (writing===controller) writing=undefined;
  }
}
