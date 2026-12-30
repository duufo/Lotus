import assert from 'node:assert/strict';
import {buildSync} from 'esbuild';

const mod={exports:{}};
// The mobile bridge forwards Android WebView's UA. Node's default UA receives
// a generic unsupported-browser page instead of the service configuration.
Object.defineProperty(navigator,'userAgent',{value:'Mozilla/5.0 (Linux; Android 13; Pixel 6 Build/TP1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36'});
globalThis.window={Capacitor:{nativePromise:(_,method,opts)=>method==='request'?request(opts):Promise.resolve()}};
const code=buildSync({entryPoints:['catalog.ts'],platform:'node',bundle:true,format:'cjs',write:false,define:{'import.meta.env':'{}'}}).outputFiles[0].text;
new Function('module','exports',code)(mod,mod.exports);
const catalog=mod.exports;
const track={id:'yt:ABCDEFGHIJK',source:'youtube',title:'Title',artist:'Artist',duration:120};
const host='https://manifest.googlevideo.com/';
let revision=0;
let request=async ({url,data,headers})=>{
 if(url==='https://music.youtube.com/')return {status:200,data:'{}'};
 if(url.includes('/youtubei/v1/player')){
  revision++;
  return {status:200,data:{playabilityStatus:{status:'OK'},videoDetails:{videoId:JSON.parse(data).videoId},
   streamingData:{adaptiveFormats:[{mimeType:'audio/webm'}],hlsManifestUrl:host+'master'}}};
 }
 if(url===host+'master'){
  assert.equal(headers['x-youtube-client-name'],'5');
  return {status:200,data:`#EXTM3U
#EXT-X-MEDIA:URI="${host}low",TYPE=AUDIO,DEFAULT=YES
#EXT-X-MEDIA:TYPE=AUDIO,URI="${host}high${revision}",DEFAULT=YES
#EXT-X-MEDIA:TYPE=AUDIO,URI="https://invalid.example/wrong"
#EXT-X-MEDIA:TYPE=AUDIO,URI="${host}dub",DEFAULT=NO
#EXT-X-STREAM-INF:BANDWIDTH=200000
${host}video`};
 }
 throw Error('Unexpected request');
};
catalog.configureCatalog({});
const high=await catalog.resolve(track);
assert.equal(high.url,host+'high1');
assert(high.hls);
assert.equal((await catalog.resolve(track)).url,high.url);
assert.equal((await catalog.resolve(track,'high',false,'soundcloud',true)).url,host+'high2');
assert.equal((await catalog.resolve(track,'high',false,'soundcloud',true)).url,host+'low');
assert.equal((await catalog.resolve(track,'low')).url,host+'low');
request=async ({url})=>{
 if(url.includes('/youtubei/v1/player'))return {status:200,data:{playabilityStatus:{status:'LOGIN_REQUIRED'}}};
 throw Error('Unavailable');
};
await assert.rejects(catalog.resolve({...track,id:'yt:12345678901'}),/требует входа/);
catalog.configureCatalog({phonePiped:'https://piped.example'});
request=async ({url,probe})=>{
 if(probe)return {status:206,playable:true};
 assert.equal(url,'https://piped.example/streams/ABCDEFGHIJK');
 return {status:200,data:{audioStreams:[{mimeType:'audio/mp4',url:'https://piped.example/audio'}]}};
};
assert.equal((await catalog.resolve(track)).url,'https://piped.example/audio');
console.log('Audio-only HLS, quality, URL refresh, login and Piped fixtures OK');

// Signed audio URLs may already have expired when a response arrives.
catalog.configureCatalog({});
request=async ({url,probe})=>{
 if(probe){assert.equal(url,host+'fresh');return {status:206,playable:true}}
 if(url.includes('/youtubei/v1/player'))return {status:200,data:{
  playabilityStatus:{status:'OK'},videoDetails:{videoId:'ABCDEFGHIJK'},streamingData:{adaptiveFormats:[
    {mimeType:'audio/mp4',url:host+'old?expire=1000000000'},
    {mimeType:'audio/mp4',url:host+'fresh'}]}}};
 throw Error('Unexpected request');
};
assert.equal((await catalog.resolve(track)).url,host+'fresh');

// Exercise the real usePlayer callbacks with a minimal hooks runtime and a
// controllable Media3 event source. No network, Android emulator or DOM needed.
const hookCode=buildSync({entryPoints:['../src/hooks/usePlayer.ts'],platform:'node',bundle:true,
 external:['react'],format:'cjs',write:false}).outputFiles[0].text;
const tracks=['a','b','c'].map(id=>({...track,id}));
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const good=t=>({url:'https://test/'+t.id,via:'SoundCloud · совпадение',alternates:[]});
const bad=()=>{throw Error('Нет дорожки')};
const target=Object.assign(new EventTarget(),{Capacitor:window.Capacitor,setTimeout:fn=>setTimeout(fn,0)});
globalThis.window=target;
Object.defineProperty(navigator,'onLine',{writable:true,value:true});
function harness(resolve){
 const mod={exports:{}}, slots=[],calls=[],events=[],teardown=[];
 let i=0;
 const ref=value=>slots[i++]??={current:value};
 const react={useRef:ref,useCallback:fn=>fn,
  useState:init=>{const box=ref(undefined);if(box.current===undefined)box.current=typeof init==='function'?init():init;
   return [box.current,v=>box.current=typeof v==='function'?v(box.current):v]},
  useEffect:fn=>{const slot=ref(false);if(!slot.current){slot.current=true;teardown.push(fn())}}};
 new Function('module','exports','require',hookCode)(mod,mod.exports,()=>react);
 class Media extends EventTarget{
  paused=true;currentTime=0;
  set src(v){this.url=v;this.error=null}
  get src(){return this.url}
  pause(){this.paused=true;this.dispatchEvent(new Event('pause'))}
  async play(){this.paused=false;this.dispatchEvent(new Event('playing'))}
  fail(code){this.paused=true;this.error={code};this.dispatchEvent(new Event('error'))}
 }
 const audio=new Media();
 window.lotusNative={audio:()=>audio,configure(){}};
 window.api={resolveStream:async(t,...rest)=>{calls.push(t.id);return resolve(t,...rest)},logAudioError:async()=>{}};
 const render=()=>{i=0;return mod.exports.usePlayer(()=>{},text=>events.push(text))};
 return {render,calls,events,audio,close:()=>teardown.forEach(f=>f?.())};
}
{
 const ya={...tracks[0],id:'ya:1',source:'yandex'};
 const h=harness(t=>h.calls.length===1?bad():good(t));
 await h.render().playTrack(ya,[ya,...tracks]);await tick();
 assert.deepEqual(h.calls,[ya.id]);assert.match(h.events[0],/Яндекс/);
 await h.render().toggle();await tick();
 assert.deepEqual(h.calls,[ya.id,ya.id]);assert(h.render().isPlaying);h.close();
}
for(const shuffle of [false,true]){
 const h=harness(bad);
 h.render().cycleRepeat();
 if(shuffle)h.render().toggleShuffle();
 await h.render().playTrack(tracks[0],tracks);await tick();
 assert.equal(h.calls.length,3);assert.equal(new Set(h.calls).size,3);
 assert.equal(h.events.length,1);assert(!h.render().loading);h.close();
}
{
 const h=harness(t=>t.id==='c'?good(t):bad());
 h.render().cycleRepeat();h.render().cycleRepeat();
 await h.render().playTrack(tracks[0],tracks);await tick();
 assert.deepEqual(h.calls,['a','b','c']);assert.equal(h.events.length,0);
 assert.equal(h.render().nextTrack.id,'c');h.close();
}
{
 const h=harness(good);
 await h.render().playTrack(tracks[0],tracks);
 h.render().toggleShuffle();
 const next=h.render().nextTrack;
 h.audio.dispatchEvent(new Event('ended'));await tick();
 assert.equal(h.render().current.id,next.id);h.close();
}
for(const pause of [false,true]){
 navigator.onLine=false;
 const h=harness(t=>navigator.onLine?good(t):bad());
 await h.render().playTrack(tracks[0],tracks);
 assert.deepEqual(h.calls,['a']);
 if(pause)await h.render().toggle();
 navigator.onLine=true;target.dispatchEvent(new Event('online'));await tick();
 assert.deepEqual(h.calls,pause?['a']:['a','a']);assert.equal(h.render().isPlaying,!pause);h.close();
}
{
 let fail;
 const h=harness(t=>t.id==='a'?new Promise((_,no)=>fail=no):good(t));
 const first=h.render().playTrack(tracks[0],tracks);
 await h.render().next();fail(Error('Old request'));await first;await tick();
 assert.equal(h.render().current.id,'b');assert.equal(h.events.length,0);
 assert.equal(h.audio.src,good(tracks[1]).url);h.close();
}
{
 const h=harness(good);
 await h.render().playTrack(tracks[0],tracks);
 for(const code of [403,4003,4003]){h.audio.fail(code);await new Promise(r=>setTimeout(r,10))}
 assert.deepEqual(h.calls,['a','a','a','b']);assert.equal(h.render().isPlaying,true);h.close();
}
console.log('Expired links, decoder, stale requests, skip, repeat, shuffle, offline and pause OK');

if(process.argv.includes('--live')){
 request=async ({url,data,headers,method,probe})=>{
  const response=await fetch(url,{headers:probe?{...headers,Range:'bytes=0-511'}:headers,method,body:data,signal:AbortSignal.timeout(10000)});
  if(probe)await response.body.cancel();
  return {status:response.status,data:probe?'':await response.text(),playable:response.ok};
 };
 catalog.configureCatalog({});
 for(const [query,source] of [['Duster Me and the Birds','yandex'],['Radiohead Fake Plastic Trees','soundcloud']]){
  const list=await catalog.search(query,source);
  const item=list.results.find(t=>(t.artist+' '+t.title).toLowerCase()===query.toLowerCase());
  if(!item){console.log(source,'no exact result',list.results.length);continue}
  try{
   const stream=await catalog.resolve(item);
   const response=await fetch(stream.url,{headers:{...stream.headers,Range:'bytes=0-511'},signal:AbortSignal.timeout(10000)});
   const bytes=(await response.body.getReader().read()).value;
   console.log(source,item.artist,item.title,stream.via,response.status,bytes?.length,Buffer.from(bytes.subarray(0,7)).toString('hex'));
  }catch{console.log(source,'unavailable')}
 }
 const {results}=await catalog.search('Radiohead Fake Plastic Trees','youtube');
 assert(results.length>0);
 const song=results[0];
 const selected=await catalog.resolve(song);
 console.log(song.artist,song.title,song.id,selected.via);
 // Music releases can have only server-managed formats. Check a public video
 // with a separate HLS audio rendition independently from matching.
 const stream=await catalog.resolve({...track,id:'yt:dQw4w9WgXcQ',artist:'Rick Astley',title:'Never Gonna Give You Up',duration:213});
 assert.equal(stream.via,'YouTube Music');
 const headers=stream.headers;
 let media=stream.url;
 if(stream.hls){
  const playlist=await fetch(media,{headers});
  assert.equal(playlist.status,200);
  media=(await playlist.text()).split(/\r?\n/).find(line=>line.startsWith('https://'));
 }
 const response=await fetch(media,{headers:{...headers,Range:'bytes=0-1023'}});
 assert(response.ok);
 const bytes=(await response.body.getReader().read()).value;
 assert(bytes.length>0);
 console.log('dQw4w9WgXcQ',stream.via,stream.hls?'HLS':'direct',response.status,bytes.length,'bytes',Buffer.from(bytes.subarray(0,3)).toString('hex'));
}

{
 const h=harness(good);
 const {nativeClock}=h.render();
 let ticks=0;
 const off=nativeClock.subscribe(()=>ticks++);
 h.audio.currentTime=2.25;
 h.audio.dispatchEvent(new Event('timeupdate'));
 h.audio.dispatchEvent(new Event('timeupdate'));
 assert.equal(ticks,1);
 assert.equal(nativeClock.get(),2.25);
 off();
 h.audio.currentTime=3;
 h.audio.dispatchEvent(new Event('timeupdate'));
 assert.equal(ticks,1);
 assert.equal(nativeClock.get(),3);
 h.close();
}

{
 const standbyModule={exports:{}};
 const code=buildSync({entryPoints:['../src/hooks/standby.ts'],platform:'node',bundle:true,format:'cjs',write:false}).outputFiles[0].text;
 new Function('module','exports',code)(standbyModule,standbyModule.exports);
 const queue=new standbyModule.exports.Standby();
 const ready=[];
 let release;
 window.lotusNative={prepare:(track,stream)=>ready.push([track.id,stream.url])};
 window.api={resolveStream:async t=>t.id==='a'?new Promise(r=>release=r):good(t)};
 const options={gapless:true,priority:'soundcloud',quality:'high'};
 queue.warm(tracks[0],options);
 await tick();
 queue.warm(tracks[1],options);
 await tick();
 release(good(tracks[0]));
 await tick();
 assert.deepEqual(ready,[['b','https://test/b']]);
 queue.reset();
 console.log('Android standby accepted the newest selection and ignored a stale resolution');
}

// Run the actual Android bridge with no WebView, external media or UI bootstrap.
{
 const {readFileSync}=await import('node:fs');
 const entry=readFileSync('entry.ts','utf8').split("void import('../src/main')")[0];
 const code=buildSync({stdin:{contents:entry,loader:'ts',resolveDir:process.cwd()},external:['./platformBridge'],platform:'node',bundle:true,format:'cjs',write:false}).outputFiles[0].text;
 const commands=[];
 const fakeWindow={
   addEventListener(){},
   Capacitor:{addListener(){return {remove(){}}},nativePromise:async(id,method,options)=>{
     if(method==='control')commands.push(options);
     return {};
   }}
 };
 new Function('window','require',code)(fakeWindow,()=>({platformBridge:{},playbackOptions:{settings:{}}}));
 const native=fakeWindow.lotusNative;
 const player=native.audio();
 for(const artwork of ['https://fixture.invalid/art.jpg','data:image/png;base64,AA==','']){
   const track={...tracks[0],artwork};
   native.configure(track,false,false);
   player.src='https://fixture.invalid/test';
   await player.play();
   const load=commands.at(-1);
   assert.equal(load.command,'load');
   assert.equal(load.artwork,artwork);
   player.pause();
   await player.play();
   assert.equal(commands.at(-1).command,'play');
   assert.equal(commands.at(-1).artwork,undefined);
 }
 console.log('Android artwork bridge: URL, inline, missing and resume passed');
}
