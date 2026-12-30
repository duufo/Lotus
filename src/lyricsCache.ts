import type {Track,VibeApi} from './types';
type Lyrics=ReturnType<VibeApi['getLyrics']>;
const entries=new Map<string,{until:number;promise:Lyrics}>();
export function lyricsFor(track:Track):Lyrics{
  const key=JSON.stringify([track.id,track.artist,track.title,Math.round(track.duration)]);
  const cached=entries.get(key);
  if(cached&&cached.until>Date.now())return cached.promise;
  if(entries.size>=32)entries.delete(entries.keys().next().value!);
  const entry={until:Date.now()+600000,promise:window.api.getLyrics(track)};
  entries.set(key,entry);
  void entry.promise.then(result=>{
    if(!result.synced&&!result.plain)entry.until=Date.now()+30000;
  },()=>{if(entries.get(key)===entry)entries.delete(key)});
  return entry.promise;
}
