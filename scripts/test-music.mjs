import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'lotus-streams-'));
process.env.VIBECLOUD_LOG_ROOT=dir;
process.env.SPOTIFY_ACCESS_TOKEN='fixture';
const {connect,config,cooldown,downloaderArgs,testRoute}=await import('../dist-electron/services/network.js');
const {forPlayer,forwardAudio}=await import('../dist-electron/services/relay.js');
const cache=await import('../dist-electron/services/cache.js');
cache.setCacheDir(dir);
const spotify=await import('../dist-electron/services/spotify.js');
const hub=await import('../dist-electron/services/searchHub.js');
let route,calls=0,closed=0;
const session={
 setProxy:async value=>route=value,
 closeAllConnections:async()=>closed++,
 resolveProxy:async()=> 'PROXY localhost:3128',
 async fetch(url,options){
  if(options?.method==='HEAD')return new Response(null,{status:403});
  if(url.includes('spotify.com/v1/search')){
   calls++;
   if(url.includes('throttle'))return new Response('',{status:429,headers:{'retry-after':'90'}});
   return Response.json({tracks:{items:[{id:'one',artists:[{name:'Artist'}],name:'Audio',duration_ms:230000}]}});
  }
  if(url.includes('itunes.apple.com'))return Response.json({results:[{trackId:3,artistName:'Artist',trackName:'Audio'}]});
  if(url.endsWith('/master'))return new Response('#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=200000\nsub/music.m3u8');
  if(url.endsWith('/sub/music.m3u8'))return new Response('#EXTM3U\n#EXTINF:5\npart.mp3');
  if(url.endsWith('/sub/part.mp3'))return new Response(new Uint8Array(4096));
  if(url.endsWith('/html'))return new Response('<html>'.repeat(600),{headers:{'Content-Type':'text/html'}});
  if(url.endsWith('/file')){
   assert.equal(options.headers.get('range'),'bytes=16-19');
   return new Response('abcd',{status:206,headers:{'Content-Range':'bytes 16-19/5000'}});
  }
  throw Error('Unexpected request '+url);
 }
};
await connect(session);
assert.deepEqual(await downloaderArgs(),['--proxy','http://localhost:3128']);
for(const mode of ['http','socks5']){
 const proxy={mode,host:'localhost',port:8080};
 await connect(session,proxy);
 assert.equal(route.proxyRules,mode+'://localhost:8080');
 assert.equal((await downloaderArgs())[1],route.proxyRules);
 assert((await testRoute(session,proxy)).every(r=>r.status===403));
}
assert.throws(()=>config({mode:'http',host:'a@b',port:8080}));
assert.throws(()=>config({mode:'socks5',host:'example.org',port:65536}));
assert(closed>=2);
const hits=await Promise.all([spotify.search('Audio'),spotify.search('  AUDIO  ')]);
assert.equal(hits[0][0].title,'Audio');
await spotify.search('Audio');assert.equal(calls,1);
assert.equal((await hub.search('Artist','itunes')).results[0].id,'it:3');
const result=await hub.search('throttle','spotify');
assert.equal(result.results[0].source,'itunes');assert(cooldown()>=89);
await assert.rejects(spotify.search('other'),/через/);
assert.equal(calls,2);
assert.equal((await spotify.search('Audio'))[0].id,'sp:one');
const handle=forPlayer({url:'https://test.invalid/file',alternates:[],cached:false,via:'test'});
assert(handle.url.startsWith('media://stream/'));
const r=await forwardAudio(new Request(handle.url,{headers:{range:'bytes=16-19'}}),{});
assert.equal(r.status,206);assert.equal(r.headers.get('content-range'),'bytes 16-19/5000');assert.equal(await r.text(),'abcd');
await Promise.all([1,2].map(()=>cache.materializeHls('https://test.invalid/master','one')));
assert.equal(fs.statSync(cache.cachedFile('one')).size,4096);
await assert.rejects(cache.cacheStream('https://test.invalid/html','bad'));
assert(!cache.cachedFile('bad'));
const keep=path.join(dir,'personal.mp3');fs.writeFileSync(keep,'test');cache.clearCache();
assert(fs.existsSync(keep));assert(!cache.cachedFile('one'));
console.log('Music OK: routes, 429 cooldown, coalescing, iTunes fallback, Range, nested HLS, cache isolation');