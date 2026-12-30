import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {rankWave,defaultWaveTags as tags,waveStart,waveOutcome,externalPool,songKey,tasteProfile,learn,played,artistKey} from '../src/wave.ts';

const row=(id,genre='rock',artist='Artist '+id)=>({artist,id,title:'Song '+id,duration:180,genre,source:'itunes',addedAt:0,artwork:''});
const empty={settings:{tasteBoosts:{},hiddenSources:[]},tracks:[],likedIds:[],recentIds:[],playlists:[],stats:{trackPlays:{},totalPlays:0,trackMeta:{}}};
const known=Array.from({length:60},(_,i)=>row('old'+i));
const fresh=Array.from({length:60},(_,i)=>row('new'+i));
const listener={...empty,tracks:known,likedIds:known.map(t=>t.id)};
function simulate(data,familiarity,external,n){
 let d=data;
 const history=[];
 let tail=[];
 for(let i=0;i<n;i++){
   if(tail.length<=2){
     const extra=rankWave(d,{...tags,familiarity},history.map(t=>t.id),d.settings.tasteBoosts??{},73+i,history,external,{reserved:tail},20-tail.length);
     tail.push(...extra);
   }
   const t=tail.shift();
   assert(t,'queue exhausted at '+i);
   assert(!d.settings.hiddenWave?.[songKey(t)]);
   assert(!d.settings.hiddenSources?.includes(t.source));
   history.push(t);
   const waveEvents=waveStart(d,t);
   d={...d,waveEvents,waveLast:played(d.waveLast,t),stats:{...d.stats,totalPlays:d.stats.totalPlays+1,trackPlays:{...d.stats.trackPlays,[t.id]:1+(d.stats.trackPlays[t.id]??0)}},recentTracks:[t,...(d.recentTracks??[])].slice(0,30)};
   d=waveOutcome(learn(d,t,2),t,{outcome:'completed'});
 }
 assert.equal(new Set(history.map(songKey)).size,n);
 assert.equal(d.waveEvents.length,Math.min(n,30));
 assert(d.waveEvents.every(e=>e.outcome==='completed'));
 return {familiarity,total:n,artists:new Set(history.map(t=>artistKey(t.artist))).size,newTracks:d.waveEvents.filter(e=>e.fresh).length,newArtists:d.waveEvents.filter(e=>e.newArtist).length};
}
for(const [mode,count] of [['familiar',3],['balanced',12],['discover',21]]){
 const report=simulate(listener,mode,fresh,30);
 assert.equal(report.newTracks,count);
 console.log('fixture',report);
}
const current=row('current');
const future=Array.from({length:4},(_,i)=>row('reserved'+i,'dance'));
const dance=fresh.map(t=>row('dance'+t.id,'dance'));
for(let i=1;i<=100;i++){
 const [pick]=rankWave(empty,tags,[],{},i,[current],[...future,...dance,...fresh],{reserved:future},1);
 assert.equal(pick.genre,'rock');
 assert(!future.includes(pick));
}
const imported=known.map(t=>({...t,artist:'Bulk'}));
const list={trackIds:imported.map(t=>t.id)};
const score=tasteProfile({...empty,tracks:imported,playlists:[list,list]}).scores.get('bulk');
assert(score>0&&score<4);
const calls=[];
globalThis.window={__TAURI_INTERNALS__:{},api:{search:async(q,p)=>{
 calls.push(p);
 if(p==='soundcloud')throw Error('offline');
 return {results:p==='spotify'?[{...current,source:p}]:[]};
}}};
const matches=await externalPool({...empty,settings:{hiddenSources:['youtube']}},tags,new Set(),{},13);
assert.equal(matches.length,1);
assert.deepEqual(calls,['itunes','soundcloud','yandex','spotify']);
console.log('Reserved tracks, feedback, playlist cap, disabled providers and last-catalog recovery OK');
if(process.argv[2]){
 const d=JSON.parse(readFileSync(process.argv[2],'utf8')).data;
 for(const mode of ['familiar','balanced','discover'])console.log('library',simulate(d,mode,[],30));
}
