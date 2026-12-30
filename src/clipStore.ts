// Track overrides and the filename-matched video library have separate lifetimes.
export type StoredClip={file:File;offset:number};
function database(){
  return new Promise<IDBDatabase>((resolve,reject)=>{
    const req=indexedDB.open('lotus-video-library',1);
    req.onupgradeneeded=()=>{req.result.createObjectStore('files');req.result.createObjectStore('tracks')};
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  })
}
export async function storedClip(id:string,value?:StoredClip|null){
  const db=await database();
  try{
    return await new Promise<StoredClip|undefined>((resolve,reject)=>{
      const tx=db.transaction('tracks',value===undefined?'readonly':'readwrite'),store=tx.objectStore('tracks');
      const req=value===undefined?store.get(id):value===null?store.delete(id):store.put(value,id);
      tx.oncomplete=()=>resolve(value===undefined?req.result:undefined);
      tx.onabort=()=>reject(tx.error);
    })
  }finally{db.close()}
}
export async function libraryFiles(files?:File[]|null){
  const db=await database();
  try{
    return await new Promise<File[]>((resolve,reject)=>{
      const tx=db.transaction('files',files===undefined?'readonly':'readwrite'),store=tx.objectStore('files');
      if(files===null)store.clear();
      if(files)for(const file of files)store.put(file,file.name);
      const req=store.getAll();
      tx.oncomplete=()=>resolve(req.result);
      tx.onabort=()=>reject(tx.error);
    })
  }finally{db.close()}
}
