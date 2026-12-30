import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {waveStyles,styleOf,defaultWaveTags,rankWave,songKey,externalPool} from '../src/wave.ts';
const tracks=Array.from({length:10},(_,i)=>({id:String(i),title:'Title '+i,artist:'Artist '+i,genre:i<6?'Rock':'electronics',duration:180,source:'itunes'}));
const d={tracks,likedIds:[],recentIds:[],settings:{tasteBoosts:{}},playlists:[{trackIds:tracks.map(t=>t.id)}],stats:{totalPlays:0,trackPlays:{},trackMeta:{}}};
assert.deepEqual(waveStyles(d),[]);
d.likedIds=['0','1','2'];
assert.deepEqual(waveStyles(d),[]);
d.likedIds=tracks.map(t=>t.id);
assert.deepEqual(waveStyles(d).map(s=>[s.id,s.share]),[['rock',.6],['electro',.4]]);
assert.deepEqual(waveStyles({...d,settings:{hiddenSources:['itunes']}}),[]);
const excluded={...d,settings:{hiddenWave:{[songKey(tracks[0])]:tracks[0]}},waveScores:{'track:1':-3}};
assert.equal(waveStyles(excluded).find(s=>s.id==='rock').artists.length,4);
const names=[];
globalThis.window={__TAURI_INTERNALS__:{},api:{
 getSimilarArtists:async seeds=>{names.push(...seeds);return {artists:[],tracks:[]}},
 search:async()=>({results:[]})
}};
await externalPool(d,{...defaultWaveTags,style:'electro'},new Set(),{},13);
assert.equal(names.length,4);
assert(names.every(a=>tracks.slice(6).some(t=>t.artist===a)));
function run(data){
 const report=[];
 for(const style of waveStyles(data)){
   const picks=rankWave(data,{...defaultWaveTags,style:style.id},[],data.settings.tasteBoosts??{},33,[],[],{},20);
   assert(picks.length>0);
   assert.equal(new Set(picks.map(songKey)).size,picks.length);
   for(const t of picks){
     if(styleOf(t))assert.equal(styleOf(t),style.id);
     else assert(style.artists.includes(t.artist));
   }
   report.push([style.id,Math.round(style.share*100),picks.length]);
 }
 console.log(report);
}
run(d);
if(process.argv[2])run(JSON.parse(readFileSync(process.argv[2],'utf8')).data);
console.log('Wave styles OK');
