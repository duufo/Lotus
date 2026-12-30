import {useEffect,useState} from 'react';
import type {Track,LyricAnswer} from './types';
import {parseYrc} from './lyricRows';
import {lyricsFor} from './lyricsCache';

export type Variant=LyricAnswer&{id:string;score:number};
type Prefs={ends?:Record<string,import('./components/SyncedLine').FillMarks>;chosen?:string; offsets:Record<string,number>; estimate?:boolean; imports:Variant[]};
type Sheet={key:string;items:Variant[];prefs:Prefs;loading:boolean;failed:boolean;temporary:boolean};
type Cached={schema?:number;at:number;items:Variant[]};
const fresh=(key:string):Sheet=>({key,items:[],prefs:{offsets:{},imports:[]},loading:true,failed:false,temporary:false});
const pending=new Map<string,Promise<void>>();
const snapshots=new Map<string,Sheet>();
const listeners=new Set<(sheet:Sheet)=>void>();
let opening:Promise<IDBDatabase>|undefined;
let generation=0;

function database(){
  return opening??=new Promise<IDBDatabase>((resolve,reject)=>{
    const req=indexedDB.open('lotus-lyrics',1);
    req.onupgradeneeded=()=>{
      req.result.createObjectStore('answers');
      req.result.createObjectStore('preferences');
    };
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
}
async function read<T>(store:string,key:string){
  const db=await database();
  return new Promise<T|undefined>((resolve,reject)=>{
    const req=db.transaction(store).objectStore(store).get(key);
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  });
}
async function write(store:string,key?:string,value?:unknown){
  const db=await database();
  return new Promise<void>((resolve,reject)=>{
    const tx=db.transaction(store,'readwrite');
    const table=tx.objectStore(store);
    if(key)table.put(value,key);else table.clear();
    tx.oncomplete=()=>resolve();
    tx.onabort=()=>reject(tx.error);
  });
}
export async function clearLyricAnswers(){
  generation++;
  snapshots.clear();
  pending.clear();
  if(typeof indexedDB!=='undefined')await write('answers');
}
function publish(sheet:Sheet){
  snapshots.set(sheet.key,sheet);
  listeners.forEach(fn=>fn(sheet));
}
export function scoreAnswer(a:LyricAnswer,duration:number){
  const delta=a.duration&&duration?Math.abs(duration-a.duration):undefined;
  const match=delta==null?20:Math.max(0,40-delta*8);
  const timing=a.synced?(/<\d+:\d+|^\[\d+,\d+\]\(/m.test(a.synced)?65:35):a.instrumental?30:0;
  return match+timing+(a.source==='LRCLIB'?5:0);
}
export function recordingKey(track:Track,id?:string){
  return JSON.stringify([track.id,id||'unknown',id?null:Math.round(track.duration)]);
}
async function load(key:string,track:Track,refresh:boolean,id?:string){
  const epoch=generation;
  const current=()=>snapshots.get(key)??fresh(key);
  const patch=(data:Partial<Sheet>)=>{if(epoch===generation)publish({...current(),...data})};
  let temporary=false;
  const [prefs,cached]=await Promise.all([
    read<Prefs>('preferences',key).catch(()=>{temporary=true;return undefined}),
    read<Cached>('answers',key).catch(()=>{temporary=true;return undefined})
  ]);
  if(epoch!==generation)return;
  const previous=cached?.items??current().items;
  const valid=!refresh&&cached?.schema===2&&Date.now()-cached.at<7*86400000;
  patch({prefs:snapshots.get(key)?.prefs??prefs??fresh(key).prefs,items:previous,temporary,failed:false,loading:!valid});
  if(valid)return;
  const matched=track.versions?.find(v=>v.id===id);
  const query=matched?{...matched,duration:track.duration||matched.duration}:track;
  const providers='__TAURI_INTERNALS__' in window?['LRCLIB','NetEase','Genius','Lyrics.ovh']:[''];
  const found:Variant[]=[];
  let errors=0;
  await Promise.all(providers.map(async provider=>{
    try{
      let answer=provider?await window.api.getLyrics(query,provider):await lyricsFor(query);
      if(answer?.yrc){
        const {yrc,...base}=answer;
        const rows=parseYrc(yrc);
        const valid=rows.some(row=>row.parts!.length>1)&&(!track.duration||rows.at(-1)!.time<track.duration+2);
        answer=valid?{...base,synced:yrc,plain:null}:base;
      }
      if(!answer?.synced&&!answer?.plain&&!answer?.instrumental)return;
      const item={...answer,id:answer.source||'default',score:scoreAnswer(answer,track.duration)};
      found.push(item);
      found.sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id));
      patch({items:[...found,...previous.filter(p=>!found.some(f=>f.id===p.id))]});
    }catch{errors++}
  }));
  if(epoch!==generation)return;
  const items=current().items;
  if(found.length)await write('answers',key,{schema:2,at:Date.now(),items}).catch(()=>patch({temporary:true}));
  patch({loading:false,failed:errors>0});
  if(snapshots.size>32)for(const [id,s] of snapshots){
    if(!s.loading&&id!==key){snapshots.delete(id);break}
  }
}
function request(key:string,track:Track,refresh=false,id?:string){
  if(pending.has(key))return;
  const task=load(key,track,refresh,id).finally(()=>{if(pending.get(key)===task)pending.delete(key)});
  pending.set(key,task);
}
export function useRecordingLyrics(track:Track|undefined,id:string|undefined,enabled:boolean){
  const key=track?recordingKey(track,id):'';
  const [last,set]=useState(()=>fresh(key));
  const sheet=last.key===key?last:fresh(key);
  useEffect(()=>{
    if(!enabled||!track)return;
    const fn=(s:Sheet)=>{if(s.key===key)set(s)};
    listeners.add(fn);
    set(snapshots.get(key)??fresh(key));
    request(key,track,false,id);
    return ()=>{listeners.delete(fn)};
  },[key,enabled]);
  const {prefs}=sheet;
  const options=[...prefs.imports,...sheet.items];
  const selected=options.find(v=>v.id===prefs.chosen)??sheet.items[0]??options[0];
  const offset=prefs.offsets[selected?.id]??0;
  const change=(value:Partial<Prefs>)=>{
    const active=snapshots.get(key)??sheet;
    const next={...active.prefs,...value};
    publish({...active,prefs:next});
    void write('preferences',key,next).catch(()=>publish({...snapshots.get(key)!,temporary:true}));
  };
  const marks=prefs.ends?.[selected?.id];
  return {...sheet,selected,options,offset,change,marks,
    markEnd:(key:string,time?:number)=>{
      if(!selected)return;
      const next={...marks};
      if(time==null)delete next[key];else next[key]=Math.round(time*1000)/1000;
      change({ends:{...prefs.ends,[selected.id]:next}});
    },
    refresh:()=>{if(track)request(key,track,true,id)},
    adjust:(ms:number)=>{if(selected)change({offsets:{...prefs.offsets,[selected.id]:Math.max(-30000,Math.min(30000,ms))}})},
    add:(item:Variant)=>change({imports:[item,...prefs.imports.filter(v=>v.id!==item.id)],chosen:item.id}),
    remove:(value:string)=>change({imports:prefs.imports.filter(v=>v.id!==value),chosen:undefined})
  };
}

