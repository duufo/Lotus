import {externalPool,rankWave,tasteProfile,played,songKey,defaultWaveTags as tags} from '../src/wave.ts';
import {readFileSync} from 'node:fs';
const track=(id,genre,artist='Artist '+id)=>({id,artist,title:'Title '+id,genre,source:'youtube',duration:180,addedAt:0,artwork:''});
const empty={tracks:[],likedIds:[],recentIds:[],playlists:[],settings:{hiddenSources:[],tasteBoosts:{}},stats:{totalPlays:0,trackPlays:{},trackMeta:{}}};
const calls=[];
globalThis.window={__TAURI_INTERNALS__:{},api:{search:async(q,p)=>{
 calls.push(p);
 return {results:p==='youtube'?[track('unique','pop')]:[]};
}}};
for(const hiddenSources of [[],['itunes']]){
 const result=await externalPool({...empty,settings:{...empty.settings,hiddenSources}},tags,new Set(),{},13);
 console.log({hiddenSources,calls:calls.splice(0),found:result.length});
}
const library=Array.from({length:11},(_,i)=>track('s'+i,'rock',i?'Playlist':'Liked'));
console.log([...tasteProfile({...empty,tracks:library,likedIds:['s0'],playlists:[{trackIds:library.slice(1).map(t=>t.id)}]}).scores]);
const pool=Array.from({length:60},(_,i)=>track('p'+i,i%2?'rock':'dance'));
const current=track('now','rock');
const future=[1,2,3,4].map(i=>track('f'+i,'dance'));
const ids=[current,...future].map(t=>t.id);
const seeds=Array.from({length:100},(_,i)=>Math.imul(i+1,2654435761)>>>0);
for(const reserved of [[],future.map(t=>({...t,genre:""})),future]){
 const history=[current];
 const picks=seeds.map(seed=>rankWave(empty,tags,ids,{},seed,history,pool,{reserved},1)[0]);
 console.log({reserved:reserved.length,lastGenre:reserved.at(-1)?.genre,rock:picks.filter(t=>t.genre==='rock').length,dance:picks.filter(t=>t.genre==='dance').length});
}
if(process.argv[2]){
 const {data:d}=JSON.parse(readFileSync(process.argv[2],'utf8'));
 const top=d=>tasteProfile(d).artists.slice(0,4).map(t=>t.name);
 const noLists=top({...d,playlists:[]});
 let profile=d;
 const starts=[];
 for(const seed of seeds.slice(0,20)){
  const pick=rankWave(profile,tags,[],profile.settings.tasteBoosts??{},seed,[],[],{},3).find(t=>!profile.waveLast?.[songKey(t)]);
  if(!pick)break;
  starts.push(pick);
  profile={...profile,waveLast:played(profile.waveLast,pick)};
 }
 console.log({withRecency:starts.length,distinctSongs:new Set(starts.map(songKey)).size,artists:new Set(starts.map(t=>t.artist)).size});
 const first=seeds.map(seed=>rankWave(d,tags,[],d.settings.tasteBoosts??{},seed,[],[],{},3).find(t=>!d.waveLast?.[songKey(t)])?.id).filter(Boolean);
 console.log({tracks:d.tracks.length,likes:d.likedIds.length,lists:d.playlists.length,missingGenre:d.tracks.filter(t=>!t.genre).length,top4Overlap:top(d).filter(a=>noLists.includes(a)).length,starts:first.length,unique:new Set(first).size,mostCommon:Math.max(0,...first.map(id=>first.filter(k=>k===id).length))});
}
