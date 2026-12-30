import {ArrowIcon} from '../components/icons';
import {useEffect,useRef,useState} from 'react';
import type {Settings} from '../types';

function media(id:string, action:'get'|'delete'|'put', file?:Blob){
  return new Promise<Blob|undefined>((resolve,reject)=>{
    const req=indexedDB.open('lotus-sphere',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('pictures');
    req.onerror=()=>reject(req.error);
    req.onsuccess=()=>{
      const db=req.result;
      const tx=db.transaction('pictures',action==='get'?'readonly':'readwrite');
      const store=tx.objectStore('pictures');
      const op=file?store.put(file,id):action==='delete'?store.delete(id):store.get(id);
      tx.oncomplete=()=>resolve(action==='get'?op.result:undefined);
      tx.onabort=()=>reject(tx.error);
      db.close();
    };
  });
}
export function usePicture(id:string){
  const [pic,set]=useState({id:'',url:''});
  useEffect(()=>{
    if(!id)return;
    let live=true,url='';
    media(id,'get').then(blob=>{
      if(!live||!blob)return;
      url=URL.createObjectURL(blob);
      set({id,url});
    }).catch(()=>{});
    return ()=>{live=false;if(url)URL.revokeObjectURL(url)};
  },[id]);
  return pic.id===id?pic.url:'';
}
function Thumb({id}:{id:string}){
 const url=usePicture(id);
 return url?<img className="h-14 w-full object-contain" src={url} alt=""/>:null;
}
export function Gallery({s,change}:{s:Settings;change:(patch:Partial<Settings>)=>void}){
 const [page,go]=useState(0),[busy,lock]=useState(false),[error,warn]=useState('');
 const latest=useRef(s);latest.current=s;
 const ids=s.waveGallery||[],start=Math.min(page,Math.max(0,Math.floor((ids.length-1)/8)))*8;
 async function append(files:File[]){
   if(!files.length)return;
   lock(true);warn('');
   const added:string[]=[];
   for(const file of files){
     try{
       if(!/^image\/(png|jpeg|gif|webp)$/.test(file.type))throw Error();
       const bitmap=await createImageBitmap(file);bitmap.close();
       const id=crypto.randomUUID()+'.'+file.type.slice(6);
       await media(id,'put',file);added.push(id);
     }catch{warn(s.language==='en'?'Check image format and free space':'Проверьте формат файлов и свободное место')}
   }
   const current=latest.current;
   if(added.length){
    const waveGallery=[...current.waveGallery||[],...added];
    change({waveGallery,waveDisabled:current.waveDisabled?.filter(x=>x!=='custom')});
    go(Math.floor((waveGallery.length-1)/8));
   }
   lock(false);
 }
 const en=s.language==='en';
 return <>
 <label className="lab-upload">{busy?'…':en?'＋ Add images':'＋ Добавить рисунки'} · PNG / JPG / GIF / WEBP · {ids.length}
 <input hidden disabled={busy} type="file" multiple accept="image/png,image/jpeg,image/gif,image/webp" onChange={e=>{void append(Array.from(e.target.files||[]));e.target.value=''}}/></label>
 {error&&<p role="alert">{error}</p>}
 <div className="grid grid-cols-4 gap-2">{ids.slice(start,start+8).map((id,i)=><button disabled={busy} key={id} onClick={async()=>{
   lock(true);
   try{await media(id,'delete');change({waveGallery:ids.filter(x=>x!==id)})}
   catch{warn(en?'Delete failed':'Не удалось удалить')}
   finally{lock(false)}
 }}><Thumb id={id}/>{en?'Remove':'Удалить'} №{start+i+1}</button>)}</div>
 {ids.length>8&&<div className="flex justify-between"><button disabled={!start} onClick={()=>go(start/8-1)} aria-label="Назад"><ArrowIcon size={16} className="rotate-180"/></button>{start/8+1} / {Math.ceil(ids.length/8)}<button disabled={start+8>=ids.length} onClick={()=>go(start/8+1)} aria-label="Вперёд"><ArrowIcon size={16}/></button></div>}
 </>;
}
