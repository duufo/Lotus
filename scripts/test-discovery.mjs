// Deterministic fixtures only. No account data, media files or network required.
import assert from 'node:assert/strict';
import {libraryMatches,createCatalogSearch,rankCatalog,otherLayout} from '../src/catalogSearch.ts';
import {Standby} from '../src/hooks/standby.ts';
import {rankWave,buildWave,defaultWaveTags,learn,songKey,tasteProfile} from '../src/wave.ts';

const song=(id,artist='Север',title='Маяк',source='itunes',duration=175)=>
  ({id,artist,title,source,duration,artwork:'',addedAt:0,genre:'rock'});
const base=song('1'),alt=song('2','Север','Маяк (Remix)'),clip=song('3','Север','Север — Маяк (Official Video)','youtube',177);
const longer=song('4','Север','Маяк','itunes',202);
const lists=[[alt,song('x','Северный','Июнь')],[base,clip,longer]];
assert.equal(rankCatalog('Север Маяк',lists)[0].id,'3');
assert.equal(rankCatalog('Маяк remix',lists)[0].id,'2');
assert.equal(rankCatalog('Севре Маяк',lists)[0].id,'3');
assert.equal(rankCatalog('Север',lists).length,4);
assert.deepEqual(libraryMatches('север маяк',[base,clip],'all',['youtube']),[base]);
assert.equal(rankCatalog('Маяк',[[clip]],'',[base])[0].id,base.id);
assert.equal(otherLayout('rbyj'),'кино');
assert.equal(otherLayout('rинo'),'');
const tick=()=>new Promise(r=>setImmediate(r));
let finish,calls=[],cancelled=[];
const bridge=createCatalogSearch(async(name,args)=>{
  if(name==='cancel_search'){cancelled.push(args.requestId);finish({results:[clip]});return}
  calls.push(args);
  if(args.source==='youtube')return new Promise(r=>finish=r);
  if(args.source==='spotify')throw Error('offline');
  if(args.query==='rbyj')return {results:[]};
  return {results:args.query==='кино'?[song('k','Кино')]:[base]};
});
const snapshots=[];
const enabled=['itunes','youtube'];
const pending=bridge.search('Маяк','all',enabled,undefined,r=>snapshots.push(r));
await tick();
assert.equal(snapshots.length,1);
assert.deepEqual(snapshots[0].results,[base]);
finish({results:[clip]});
const merged=(await pending).results;
assert.deepEqual(merged.map(t=>t.id),[clip.id]);
assert.deepEqual(merged[0].versions,[base]);
assert.deepEqual((await bridge.search(' МАЯК ','all',enabled)).results,merged);
assert.equal(calls.length,2);
assert.deepEqual((await bridge.search('rbyj','itunes',undefined,undefined,()=>{})).results.map(t=>t.id),['k']);
assert.equal((await bridge.search('Маяк','spotify',['spotify'])).results.length,0);
const stop=new AbortController();
const stale=bridge.search('stale','youtube',undefined,stop.signal,()=>assert.fail('stale result'));
stop.abort();
await assert.rejects(stale,{name:'AbortError'});
assert.deepEqual(cancelled,[calls.at(-1).requestId]);
bridge.clear();
await bridge.search('Маяк','itunes');
assert.equal(calls.at(-1).source,'itunes');
console.log('Catalog OK: progressive results, ranking, versions, layout, TTL cache, cancellation and source filters');

{
  const store=new Map();
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    setItem:(key,value)=>store.set(key,value),getItem:key=>store.get(key),removeItem:key=>store.delete(key)
  }});
  const spotify=song('spotify:42','North','Harbour','spotify');
  const first=createCatalogSearch(async()=>({results:[spotify]}));
  await first.search('Harbour','spotify');
  const restarted=createCatalogSearch(async()=>{throw Error('429')});
  assert.deepEqual((await restarted.search('North','spotify')).results,[spotify]);
  assert.equal((await restarted.search('North','all',['youtube'])).results.length,0);
  restarted.clear();
  assert.equal((await restarted.search('North','spotify')).results.length,0);
  const abort=new AbortController();
  const deferred=createCatalogSearch(async()=>assert.fail('stale Spotify request'));
  const query=deferred.search('North','all',['spotify'],abort.signal,()=>{});
  abort.abort();
  await assert.rejects(query,{name:'AbortError'});
  delete globalThis.localStorage;
  console.log('Spotify OK: persisted matches during 429, hidden sources, clear cache, typeahead cancellation');
}

const data={settings:{tasteBoosts:{},hiddenSources:['itunes'],likedArtists:['Море']},tracks:[],likedIds:[],
  stats:{trackPlays:{},trackMeta:{},totalPlays:20},recentIds:[],playlists:[]};
let sources=[];
globalThis.window={__TAURI_INTERNALS__:{},api:{
  async getSimilarArtists(names){
    assert.deepEqual(names,['Море']);
    return {artists:['Парус'],tracks:[],relatedTo:{'Парус':'Море'}};
  },
  async search(q,p){
    sources.push(p);
    return {results:Array.from({length:7},(_,i)=>song(q+i,q,'Трек '+i,p))};
  },
}};
const wave=await buildWave(data,defaultWaveTags,[],{},17,[],{},10);
assert.equal(wave.length,10);
assert.equal(new Set(wave.map(songKey)).size,10);
assert.equal(wave[0].relatedTo,'Море');
assert(!sources.includes('itunes'));
const sparse={...data,settings:{},tracks:[base,alt,song('5','Север','Снег'),song('6','Север','Город')]};
const choose=(d,seed=[])=>rankWave(d,defaultWaveTags,[],{},42,[],[],{},5,seed);
assert.equal(choose(sparse).length,3);
assert.equal(choose(sparse,[clip,{...base,id:'copy'}]).length,2);
assert.equal(choose(learn(sparse,base,-3)).length,0);
assert.equal(tasteProfile({...sparse,stats:{...sparse.stats,trackPlays:{1:8}}}).scores.get('север'),3);
console.log('Wave OK: similar artists, source filters, small libraries, seed exclusions, cooldown, legacy history');

const options={priority:'youtube',quality:'high',gapless:true};
const relay={url:'http://127.0.0.1:8000/audio/id',cors:true,via:'test',cached:false,alternates:[]};
const buffers=[];
globalThis.Audio=class{
  constructor(){buffers.push(this)}
  removeAttribute(){this.src=''}
  load(){}
  pause(){}
};
let prepared=0;
window.api={async prefetchStream(){prepared++;return relay},resolveStream:assert.fail};
const standby=new Standby();
standby.warm(base,options);
standby.warm(base,options);
await tick();
assert.equal(prepared,1);
assert.equal(buffers[0].src,relay.url);
assert.equal((await standby.take(base,options)).audio,buffers[0]);
standby.warm(base,options);
await tick();
standby.cancelNext();
assert.equal(buffers[1].src,'');
standby.warm(base,{...options,gapless:false});
await tick();
assert.equal(buffers.length,2);
assert.equal((await standby.take(base,{...options,gapless:false})).result,relay);
console.log('Standby OK: one buffer, relay reuse, release, disabled gapless');
