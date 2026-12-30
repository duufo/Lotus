import type {StreamResponse} from '../types';

const mime='audio/mp4; codecs="mp4a.40.2"';
const feeds=new Map<string,{stop:()=>void; complete:Promise<Blob|undefined>; original:string}>();

export function releaseUrl(url?:string){
  if(!url?.startsWith('blob:'))return;
  feeds.get(url)?.stop();
  feeds.delete(url);
  URL.revokeObjectURL(url);
}
export function feedFor(audio:HTMLAudioElement){return feeds.get(audio.src)}

function waitFor(target:EventTarget,event:string,signal:AbortSignal){
  return new Promise<void>((resolve,reject)=>{
    const done=()=>{cleanup();resolve()};
    const fail=()=>{cleanup();reject(new Error('Audio feed interrupted'))};
    function cleanup(){
      target.removeEventListener(event,done);
      target.removeEventListener('error',fail);
      signal.removeEventListener('abort',fail);
    }
    signal.throwIfAborted();
    target.addEventListener(event,done);
    target.addEventListener('error',fail);
    signal.addEventListener('abort',fail);
  });
}

// The relay also supports ordinary byte ranges for WebViews without MSE.
export function attachStream(audio:HTMLAudioElement,result:StreamResponse,duration:number){
  audio.preload='auto';
  if(result.cors||result.url.startsWith('media://'))audio.crossOrigin='anonymous';
  if(!result.fragmented||typeof MediaSource==='undefined'||!MediaSource.isTypeSupported(mime)){
    audio.src=result.url;
    return;
  }
  const media=new MediaSource();
  const url=URL.createObjectURL(media);
  const controller=new AbortController();
  const {signal}=controller;
  const stop=()=>controller.abort();
  const pump=async()=>{
    await waitFor(media,'sourceopen',signal);
    const buffer=media.addSourceBuffer(mime);
    if(duration>0&&Number.isFinite(duration))media.duration=duration;
    const response=await fetch(result.url+'?feed',{signal});
    if(!response.ok||!response.body)throw Error('Missing audio feed');
    const reader=response.body.getReader();
    const parts:BlobPart[]=[];
    let size=0;
    for(;;){
      // A speculative selection needs only the beginning of the song.
      if(audio.paused&&buffer.buffered.length&&buffer.buffered.end(0)>audio.currentTime+8)
        await waitFor(audio,'play',signal);
      const {value,done}=await reader.read();
      if(done)break;
      signal.throwIfAborted();
      size+=value.byteLength;
      if(size<=64*1024**2)parts.push(value as BlobPart);
      else parts.length=0;
      buffer.appendBuffer(value as Uint8Array<ArrayBuffer>);
      await waitFor(buffer,'updateend',signal);
    }
    if(!size)throw Error('Empty audio feed');
    media.endOfStream();
    if(parts.length)return new Blob(parts,{type:'audio/mp4'});
  };
  const complete=pump().catch(():undefined=>{
    if(signal.aborted)return;
    stop();
    if(media.readyState==='open'){
      try{media.endOfStream('network');return}catch{}
    }
    if(audio.src===url)audio.dispatchEvent(new Event('error'));
  });
  feeds.set(url,{stop,complete,original:result.url});
  audio.src=url;
}
