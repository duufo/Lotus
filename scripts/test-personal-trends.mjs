// No network, external media, or user profile.
import assert from 'node:assert/strict';
import {defaultWaveTags,rankWave,songKey,waveMarkets,personalCharts,tasteProfile,buildWave} from '../src/wave.ts';
import {Standby} from '../src/hooks/standby.ts';

const song=(id,genre,artist='artist '+id)=>({id,artist,title:'Title '+id,genre,source:'itunes',duration:181,addedAt:0,artwork:''});
const fan=genre=>({settings:{tasteBoosts:{}},tracks:[song('taste',genre)],likedIds:['taste'],recentIds:[],recentTracks:[],
  stats:{trackPlays:{},trackMeta:{},totalPlays:45},playlists:[]});
const rock=fan('rock'),rap=fan('рэп');
const feed=Array.from({length:12},(_,i)=>({...song('hit'+i,i%2?'Rock':'Hip-Hop/Rap'),markets:i+1,bestRank:12-i,points:(i+1)*80}));
const hottest={...song('wrong','Holiday'),markets:12,bestRank:1,points:1200};
feed.push(hottest);
const pool=Array.from({length:40},(_,i)=>song('song'+i,'other'));
function list(data,history=[],tags=defaultWaveTags,rows=feed,n=10){
  return rankWave(data,tags,history.map(t=>t.id),data.settings.tasteBoosts??{},320,history,pool,{},n,[],rows);
}
const picks=tracks=>tracks.filter(t=>waveMarkets(t));
const a=list(rock),b=list(rap);
assert.deepEqual(a.map((t,i)=>waveMarkets(t)?i:-1).filter(i=>i>=0),[3,7]);
assert(picks(a).every(t=>t.genre==='Rock'));
assert.equal(picks(b).length,2);
assert(picks(b).every(t=>t.genre==='Hip-Hop/Rap'));
assert(![...a,...b].some(t=>t.id==='wrong'));
assert.equal(waveMarkets(a[3]),12);
assert.equal('points' in a[3],false);
const hidden={...rock,settings:{hiddenWave:{[songKey(a[3])]:a[3]},tasteBoosts:{[a[7].artist]:-10}}};
assert(!list(hidden).some(t=>t.id===a[3].id||t.artist===a[7].artist));
assert(!list({...rock,waveLast:{[songKey(a[3])]:Date.now()}}).some(t=>t.id===a[3].id));
assert.equal(picks(list(rock,[],{...defaultWaveTags,vibe:'favorite'})).length,0);
assert.equal(picks(list(rock,[],{...defaultWaveTags,vibe:'underground'})).length,0);
assert.equal(picks(list(rock,[],defaultWaveTags,[])).length,0);
const first=list(rock,[],defaultWaveTags,feed,3);
const next=list(rock,first,defaultWaveTags,feed,7);
assert.equal(picks(next).length,2);
assert.equal(new Set([...first,...next].map(songKey)).size,10);
assert.equal(personalCharts(rock,tasteProfile(rock),[],[hottest]).length,0);
const related={...song('x','Indie','Second'),relatedTo:rock.tracks[0].artist};
assert.equal(personalCharts(rock,tasteProfile(rock),[related],[{...hottest,artist:'Second'}]).length,1);
let loadCharts,requests=0;
globalThis.window={__TAURI_INTERNALS__:{},api:{
  trends:async id=>{assert.equal(id,'global');requests++;return new Promise(done=>{loadCharts=done})},
  getSimilarArtists:async()=>({artists:[],tracks:[]}),
  search:async (q,p)=>({results:pool.map(t=>({...t,source:p}))}),
}};
const dynamic=()=>buildWave(rock,defaultWaveTags,[],{},500,[],{},10);
const early=await dynamic();
assert(early.length>0&&picks(early).length===0);
loadCharts(feed);
const tick=()=>new Promise(resolve=>setImmediate(resolve));
await tick();
assert.equal(picks(await dynamic()).length,2);
assert.equal(requests,1);
console.log('Trends OK: two profiles, cross-market ranking, exclusions, feedback, refill, delayed feed and caching');

const options={priority:'youtube',quality:'high',gapless:true};
const queue=new Standby();
let pending,canceled=0,prepares=0;
window.api={prefetchStream:async(t,p,q,g,signal)=>{
  prepares++;
  return new Promise((resolve,reject)=>{
    const abort=()=>{canceled++;reject(signal.reason)};
    pending=value=>{signal.removeEventListener('abort',abort);resolve(value)};
    signal.addEventListener('abort',abort,{once:true});
  });
},resolveStream:assert.fail};
// Allow the asynchronous cache lookup to reach the mocked transport.
const transportTick=()=>new Promise(resolve=>setImmediate(resolve));
queue.warm(a[0],options);
await transportTick();
queue.warm(a[1],options);
await transportTick();
assert.equal(canceled,1);
const started=queue.take(a[1],options);
assert.equal(canceled,1);
pending({url:'http://127.0.0.1:8000/audio/x',cached:false,cors:true,via:'test',alternates:[]});
assert.equal((await started).result.via,'test');
assert.equal(prepares,2);
queue.warm(a[3],options);
await transportTick();
const superseded=queue.take(a[3],options);
queue.reset();
await assert.rejects(superseded,{name:'AbortError'});
assert.equal(canceled,2);
console.log('First choice OK: cancellation, promotion without duplicate requests, queue reset');
