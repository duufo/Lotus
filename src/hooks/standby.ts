import {attachStream,releaseUrl} from './fragmentFeed';
import {lookupAudio} from './playbackCache';
import type {PlayerOptions} from './usePlayer';
import type {Track,StreamResponse} from '../types';

const key=(t:Track,o:PlayerOptions)=>JSON.stringify([t.id,o.priority,o.quality,...(t.pinned?['pinned']:[])]);
type Entry={id:string;result:StreamResponse;created:number;audio?:HTMLAudioElement};
const valid=(entry:Entry)=>performance.now()-entry.created<15*60_000&&!entry.audio?.error;
function release(entry?:Entry){
  releaseUrl(entry?.audio?.src??entry?.result.url);
  const audio=entry?.audio;
  if(!audio)return;
  audio.pause();
  audio.removeAttribute('src');
  audio.load();
}

// Keep only the next item. Remote buffering is limited to the native loopback relay.
export class Standby {
  private upcoming?:Entry;
  private recent=new Map<string,Entry>();
  private pending?:{id:string;controller:AbortController;promise:Promise<StreamResponse|undefined>};
  private generation=0;
  private primary?:AbortController;

  ready(track:Track,options:PlayerOptions){
    const entry=this.upcoming;
    return !!entry && entry.id===key(track,options) && valid(entry) && (entry.audio?.readyState??0)>=3;
  }
  reset(){
    this.primary?.abort();
    this.cancelNext();
    this.recent.clear();
  }
  forget(){this.recent.clear()}
  cancelNext(){
    this.generation++;
    this.pending?.controller.abort();
    release(this.upcoming);
    this.upcoming=this.pending=undefined;
  }
  remember(track:Track,options:PlayerOptions,result:StreamResponse){
    if(result.url.startsWith('blob:')||(!result.cached&&!/^http:\/\/127\.0\.0\.1:\d+\/audio\//.test(result.url)))return;
    const id=key(track,options);
    this.recent.delete(id);
    if(this.recent.size>=12)this.recent.delete(this.recent.keys().next().value!);
    this.recent.set(id,{id,result,created:performance.now()});
  }
  warm(track:Track,options:PlayerOptions){
    const id=key(track,options);
    if(this.pending?.id===id||this.upcoming?.id===id&&valid(this.upcoming))return;
    this.cancelNext();
    const generation=this.generation;
    const native=!!window.lotusNative;
    const connection=typeof navigator==='undefined'?undefined:(navigator as Navigator&{connection?:{saveData?:boolean;effectiveType?:string}}).connection;
    const limited=connection?.saveData||connection?.effectiveType?.includes('2g');
    if(limited&&track.source!=='local')return;
    const api=window.api;
    const controller=new AbortController();
    const prepare=async()=>{
      const recent=this.recent.get(id);
      if(recent?.result.cached&&valid(recent))return recent.result;
      const cached=await lookupAudio(track,id).catch(()=>undefined);
      if(cached)return cached;
      if(recent&&valid(recent))return recent.result;
      controller.signal.throwIfAborted();
      if(api.prefetchStream){
        const result=await api.prefetchStream(track,options.priority,options.quality,options.gapless,
          '__TAURI_INTERNALS__' in window?controller.signal:undefined);
        return result||undefined;
      }
      if(!options.gapless)return;
      return api.resolveStream(track,options.priority,options.quality);
    };
    const promise=prepare().then(result=>{
      if(controller.signal.aborted){releaseUrl(result?.url);return}
      if(!result||generation!==this.generation)return result;
      if(native){
        if(options.gapless)window.lotusNative?.prepare?.(track,result);
        return result;
      }
      this.remember(track,options,result);
      const entry:Entry={id,result,created:performance.now()};
      const relay=result.cors&&/^http:\/\/127\.0\.0\.1:\d+\/audio\//.test(result.url);
      if((result.cached||relay||result.url.startsWith('media://'))&&options.gapless){
        const audio=new Audio();
        audio.preload=limited?'metadata':'auto';
        if(result.cors||result.url.startsWith('media://'))audio.crossOrigin='anonymous';
        if(options.audioDeviceId)void audio.setSinkId?.(options.audioDeviceId).catch(()=>{});
        attachStream(audio,result,track.duration);
        entry.audio=audio;
      }
      this.upcoming=entry;
      return result;
    }).catch(()=>undefined).finally(()=>{if(generation===this.generation)this.pending=undefined});
    this.pending={id,controller,promise};
  }
  async take(track:Track,options:PlayerOptions):Promise<Entry>{
    const id=key(track,options);
    this.primary?.abort();
    const controller=this.primary=new AbortController();
    const next=this.upcoming;
    if(next?.id===id&&valid(next)){
      this.upcoming=undefined;
      this.cancelNext();
      return next;
    }
    // Promote an in-progress preparation to foreground without restarting it.
    const waiting=this.pending?.id===id?this.pending:undefined;
    if(waiting){
      this.pending=undefined;
      this.primary=waiting.controller;
    }
    this.cancelNext();
    const recent=this.recent.get(id);
    if(!waiting&&recent?.result.cached&&valid(recent))return recent;
    const signal=(waiting?.controller??controller).signal;
    const prepared=waiting?await waiting.promise:undefined;
    if(signal.aborted)releaseUrl(prepared?.url);
    signal.throwIfAborted();
    if(!waiting){
      const cached=await lookupAudio(track,id).catch(()=>undefined);
      if(signal.aborted)releaseUrl(cached?.url);
      signal.throwIfAborted();
      if(cached)return {id,result:cached,created:performance.now()};
      if(recent&&valid(recent))return recent;
    }
    const result=prepared??await window.api.resolveStream(track,options.priority,options.quality,false,signal);
    return {id,result,created:performance.now()};
  }
}
