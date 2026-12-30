import assert from 'node:assert/strict';
import {importLink} from '../dist-electron/services/yandex.js';
import {buildWave,learn} from '../src/wave.ts';
const ids=Array.from({length:500},(_,i)=>String(i+1));
const raw=id=>({id,title:'Song '+id,artists:[{name:'Artist '+(Number(id)%8)}],durationMs:180000});
const progress=[],batches=[];
let unavailable=false;
globalThis.fetch=async (url,options)=>{
  if(url.endsWith('/tracks')){
    const batch=options.body.get('track-ids').split(',');
    batches.push(batch.length);
    return Response.json({result:batch.reverse().filter(id=>!unavailable||id!=='500').map(raw)});
  }
  if(url.includes('handlers/tracks'))return Response.json([]);
  if(url.includes('handlers/playlist'))return Response.json({playlist:{title:'Test',trackCount:500,trackIds:ids.map(id=>({id}))}});
  if(url.includes('api.music'))return Response.json({result:{trackCount:500,tracks:ids.slice(0,11).map(raw)}});
  return new Response('<script id="__NEXT_DATA__">'+JSON.stringify({props:{playlist:{trackIds:ids,tracks:ids.slice(0,11).map(raw)}}})+'</script>');
};
const url='https://music.yandex.ru/users/test/playlists/123';
const {tracks}=await importLink(url,(n,total)=>progress.push([n,total]));
assert.deepEqual(tracks.map(t=>t.id),ids.map(id=>'ya:'+id));
assert.deepEqual(progress.at(-1),[500,500]);
assert.deepEqual(batches,[80,80,80,80,80,80,9]);
unavailable=true;
await assert.rejects(importLink(url),/499 из 500/);
console.log('Yandex fixture OK: 500 in order, 7 batches, incomplete rejected');
const data={settings:{hiddenSources:[],tasteBoosts:{}},tracks,likedIds:['ya:1'],recentIds:[],playlists:[],stats:{totalPlays:15,trackPlays:{},artistSeconds:{}}};
const queries=[];
globalThis.window={api:{getSimilarArtists:async()=>({artists:[],tracks:[]}),search:async q=>{queries.push(q);return {results:[]}}}};
const trained=learn(learn(data,{...tracks[0],genre:'pop'},2),tracks[1],-3);
assert.equal(trained.waveScores['genre:pop'],2);
assert.equal(trained.waveScores['track:ya:2'],-3);
const list=await buildWave(trained,{language:'any',vibe:'night'},[],{},123,[],{},14);
assert.equal(list.length,14);
assert(queries.some(q=>q.includes('Artist 1')&&q.includes('night')));
for(let i=0;i<list.length;i++){
  assert.notEqual(list[i].artist,tracks[1].artist);
  assert(!list.slice(Math.max(0,i-5),i).some(t=>t.artist===list[i].artist));
}
console.log('Wave fixture OK: learning, cooldown, mood and artist spacing');
