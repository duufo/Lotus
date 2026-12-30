const assert=require('node:assert/strict');
const {buildSync}=require('esbuild');
const effects=[];
const react={
  useEffect:fn=>effects.push(fn),useRef:current=>({current}),useCallback:fn=>fn,
  useState:value=>[value,next=>{value=typeof next==='function'?next(value):next}]
};
const code=buildSync({entryPoints:['src/hooks/usePlayer.ts'],bundle:true,format:'cjs',platform:'node',packages:'external',write:false}).outputFiles[0].text;
const mod={exports:{}};
new Function('module','exports','require',code)(mod,mod.exports,key=>key==='react'?react:require(key));
let audio;
global.Audio=class extends EventTarget {
  constructor(){super();audio=this;this.paused=true;this.currentTime=0;this.duration=100}
  load(){this.currentTime=0}
  removeAttribute(){}
  async play(){this.paused=false;this.dispatchEvent(new Event('playing'))}
  pause(){this.paused=true;this.dispatchEvent(new Event('pause'))}
  advance(time){this.currentTime=time;this.dispatchEvent(new Event('timeupdate'))}
};
global.window={api:{resolveStream:async t=>({url:'media://local/'+t.id,alternates:[],via:'test'}),logAudioError:assert.fail}};
async function run(){
  const starts=[],signals=[],errors=[];
  let heard=0;
  const options={
    autoplay:true,onListen:(_,n)=>heard+=n,signal:(_,n)=>{signals.push(n)}
  };
  const player=mod.exports.usePlayer(t=>starts.push(t.id),message=>errors.push(message),options);
  let command;
  window.lotusMedia = { update() {}, position() {}, subscribe(fn) { command = fn; } };
  const cleanups = effects.map(effect => effect()).filter(Boolean);
  const tracks=['A','B'].map(id=>({id,artist:id,title:id}));
  await player.playTrack(tracks[0],tracks);
  audio.advance(1);
  command({action:'pause'});
  assert.equal(audio.paused,true);
  command({action:'position',value:25});
  assert.equal(audio.currentTime,25);
  command({action:'seek',value:-24});
  assert.equal(audio.currentTime,1);
  command({action:'volume',value:.35});
  assert.equal(audio.volume,.35);
  await audio.play();
  audio.advance(1);
  audio.advance(90);
  assert.equal(heard,1);
  assert.deepEqual(starts,['A']);
  await player.next();
  assert.deepEqual(signals,[-3]);
  for(let i=1;i<=95;i++) audio.advance(i);
  assert.equal(heard,96);
  assert.deepEqual(signals,[-3,2]);
  player.cycleRepeat();
  player.cycleRepeat();
  audio.dispatchEvent(new Event('ended'));
  assert.deepEqual(starts,['A','B','B']);
  assert.deepEqual(signals,[-3,2,4]);
  assert.deepEqual(errors,[]);
  window.api.logAudioError=()=>{};
  window.api.resolveStream=async()=>{throw Error('offline')};
  audio.error={code:2};
  audio.dispatchEvent(new Event('error'));
  await new Promise(resolve=>setImmediate(resolve));
  audio.dispatchEvent(new Event('error'));
  assert.equal(errors.length,1,'One failure must only show one toast');
  audio.error=null;
  const calls=[];
  let cancelled=false;
  window.api.resolveStream=async(t,priority,quality,retry,signal)=>{
    calls.push(t.id);
    if(t.id==='A')return new Promise((_,reject)=>{
      signal.addEventListener('abort',()=>{cancelled=true;reject(signal.reason)},{once:true});
    });
    return {url:'media://local/'+t.id,alternates:[],via:'test'};
  };
  const old=player.playTrack(tracks[0],tracks);
  await new Promise(resolve=>setImmediate(resolve));
  await player.playAt(1);
  await old;
  assert(cancelled,'Superseded lookup should be aborted');
  assert.equal(audio.src,'media://local/B');
  await Promise.all([player.playAt(0),player.playAt(1)]);
  assert.deepEqual(calls,['A','B','B']);
  assert.equal(errors.length,1,'Cancellation must be silent');
  const longer=[...tracks,{id:'C'},{id:'D'}];
  await player.playTrack(tracks[1],longer);
  await Promise.all([player.next(),player.next()]);
  assert.equal(audio.src,'media://local/D');
  assert(!calls.includes('C'),'Skipped tracks should not resolve');
  options.wave=true;
  const before=signals.length;
  window.api.resolveStream=async t=>{
    if(t.id==='A')throw Error('not available');
    return {url:'media://local/'+t.id,alternates:[],via:'test'};
  };
  await player.playTrack(tracks[0],tracks);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(audio.src,'media://local/B');
  assert.equal(signals.length,before,'Changing playlists and recovering from failures must not penalize taste');
  assert.equal(errors.length,1,'Recovery should be silent');
  for (const dispose of cleanups) dispose();
  console.log('Player OK: pause, seek, skip, listened time, reward, repeat');
}
run().catch(e=>{console.error(e);process.exitCode=1});
