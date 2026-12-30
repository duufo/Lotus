import assert from 'node:assert/strict';
import {rankWave,tasteProfile,tasteClusters,songKey,period,learn,played,defaultWaveTags} from '../src/wave.ts';
const make=(id,artist,genre='rock',title='Title '+id)=>({id,artist,genre,title,duration:150,source:'itunes',addedAt:0,artwork:''});
const likes=['A','B','C','D'].map((a,i)=>make('like'+i,a,['rock','dance','jazz','pop'][i]));
const songs=Array.from({length:24},(_,i)=>make('song'+i,'Artist '+i,i%2?'rock':'dance'));
const discography=likes.map((t,i)=>make('album'+i,t.artist,t.genre));
const data={settings:{tasteBoosts:{}},tracks:likes,likedIds:likes.map(t=>t.id),recentIds:[],stats:{trackPlays:{},totalPlays:50,trackMeta:{}},playlists:[]};
const stream=(d,external,direction={},n=3,history=[])=>rankWave(d,defaultWaveTags,history.map(t=>t.id),{},13,history,external,direction,n);
assert.deepEqual([2,8,14,20].map(period),['Ночь','Утро','День','Вечер']);
const tune=familiarity=>rankWave(data,{...defaultWaveTags,familiarity},[],{},13,[],songs,{},3);
assert(tune('familiar').every(t=>data.likedIds.includes(t.id)));
assert.equal(tune('discover').filter(t=>!data.likedIds.includes(t.id)).length,2);
assert.deepEqual(tune('balanced'),stream(data,songs));
const vector=tasteProfile(data);
assert.equal(vector.scores.get('a'),5);
assert.equal(vector.tags.find(t=>t.name==='rock').weight,3);
assert.equal(tasteProfile({...data,playlists:[{trackIds:['like0']}]}).scores.get('a'),6.5);
const trained=learn(learn(learn(data,likes[0],2),likes[0],4),likes[0],-3);
assert.equal(tasteProfile(trained).scores.get('a'),8);
assert.equal(trained.waveScores['time:'+period()+':a'],3);
const hidden={...data,settings:{hiddenWave:{[songKey(likes[0])]:likes[0]}}};
assert.equal(tasteProfile(hidden).scores.get('a'),-5);
assert(!stream(hidden,[{...likes[0],id:'copy'}],{},12).some(t=>t.artist==='A'));
const {shades}=tasteClusters(data);
assert.equal(shades.length,4);
assert.equal(shades.reduce((n,x)=>n+x.percent,0),100);
const all=[...songs,...discography];
let history=[];
for(const n of [3,3,3,1]){
 const tail=stream(data,all,{},n,history);
 assert.equal(tail.length,n);
 history=history.concat(tail);
}
assert.equal(new Set(history.map(songKey)).size,10);
assert(history.some(t=>t.id.startsWith('song')));
assert(history.some(t=>t.id.startsWith('album')));
assert(history.some(t=>t.id.startsWith('like')));
for(const [i,t] of history.entries())assert(!history.slice(Math.max(0,i-5),i).some(p=>p.artist===t.artist));
const muted={...data,settings:{shadeLevels:{'Гитары':0}}};
assert(stream(muted,all,{},20).every(t=>t.genre!=='rock'));
assert(stream(data,all,{focus:likes[0]}).every(t=>t.genre==='rock'));
assert(stream(data,all,{avoid:likes[0]}).every(t=>t.genre!=='rock'));
assert.equal(songKey(songs[0]),songKey({...songs[0],title:songs[0].title+' (2012 Remaster)'}));
const recent=played({},songs[0],Date.now()-9*86400000);
assert(!stream({...data,waveLast:recent},[...songs,make('mix','X','pop','Title (Remix)')],{},12).some(t=>t.id==='song0'||t.id==='mix'));
assert.equal(Object.keys(played(recent,songs[1],Date.now()+6*86400000)).length,1);
assert.deepEqual(stream({...data,tracks:[],likedIds:[]},[songs[0],{...songs[0],id:'copy'},make('r','Y','pop','Remix')]),[songs[0]]);
console.log('Wave OK: score deltas, time, clusters, hidden recordings, mixed sources across buffers, artist gap, remix, recency, focus and pivot');
const favorite=make('fav','Guitar','rock');
const listener={...data,tracks:[favorite],likedIds:['fav'],recentTracks:[favorite]};
const close=make('close','New band','punk');
const randomHit=make('random','Chart','country');
const related={...make('related','Neighbour',''),relatedTo:'Guitar'};
for(let seed=1;seed<=50;seed++){
 const queue=rankWave(listener,defaultWaveTags,['fav'],{},seed,[],[randomHit,close,related],{},2);
 assert.deepEqual(new Set(queue.map(t=>t.id)),new Set(['close','related']));
}
const skipped={...listener,recentTracks:[close],waveScores:{'track:close':-6}};
assert(!stream(skipped,[{...close,id:'another-provider'},related]).some(t=>t.artist===close.artist));
assert(tasteProfile({...listener,recentTracks:[close],waveScores:{'track:close':4}}).scores.get('new band')>1);
assert.equal(learn(learn(listener,close,-3),close,4).waveCooldown['new band'],undefined);
console.log('Wave OK: cross-catalog style, related artists, repeated skips, recovery and recency');

{
 const empty={...data,tracks:[],likedIds:[]};
 const older=make('older','A'), newer=make('newer','B'), unheard=make('fresh','Z','classical');
 const timestamps=played(played({},older,Date.now()-40000),newer);
 const rotation={...empty,waveLast:timestamps};
 assert.deepEqual(stream(rotation,[newer,older,unheard]),[unheard,older,newer]);
 const long=Array.from({length:250},(_,i)=>make('test'+i,'Band '+i));
 assert.deepEqual(stream(empty,[{...long[0],id:'copy'},unheard],{},3,long),[unheard]);
 const dislike=learn(learn(empty,older,-3),older,-3);
 assert.deepEqual(stream({...dislike,stats:{...empty.stats,totalPlays:99}},[{...older,id:'copy'},unheard]),[unheard]);
 console.log('Wave OK: 300-track window, oldest-first rotation and cross-provider skips');
}
