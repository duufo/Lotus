// Run from the project root with playwright-core and Chrome installed.
const {chromium}=require('playwright-core');
const {buildSync}=require('esbuild');
const http=require('node:http');
const assert=require('node:assert/strict');
const bundle=buildSync({
  stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`
    import React from 'react';
    import {createRoot} from 'react-dom/client';
    import {usePlayer} from './src/hooks/usePlayer';
    import {playbackUsage,clearPlaybackCache} from './src/hooks/playbackCache';
    Object.assign(window,{playbackUsage,clearPlaybackCache,__TAURI_INTERNALS__:{},decks:[],starts:[],calls:[],endedIds:[]});
    window.Audio=class extends Audio{
      constructor(){
        super();
        decks.push(this);
        this.addEventListener('ended',()=>endedIds.push(decks.indexOf(this)));
        this.addEventListener('playing',()=>starts.push({
          id:decks.indexOf(this),active:decks.filter(d=>!d.paused).length,src:this.src
        }));
      }
    };
    window.tracks=[0,1,2].map(id=>({id:'sc:'+id,artist:'test',title:String(id),source:'soundcloud'}));
    const resolveStream=async t=>{
      calls.push(t.id);
      return {url:location.origin+'/audio/'+t.title,candidateId:'yt:'+t.title,via:'relay',cached:false,cors:true,alternates:[]};
    };
    window.api={resolveStream,prefetchStream:resolveStream,logAudioError:console.error};
    function App(){
      window.p=usePlayer(()=>{},console.error,{gapless:true,autoplay:true,normalizeVolume:true,
        crossfade:location.search==='?fade',priority:'soundcloud',quality:'high',eqBass:0,eqVocal:0,eqTreble:0});
      return null;
    }
    createRoot(document.getElementById('root')).render(<App/>);
  `},bundle:true,write:false,define:{'process.env.NODE_ENV':'"production"'}
}).outputFiles[0].contents;
const waves = Array.from({ length: 6 }, (_, i) => {
  const length = 48000 * 2 * 2,
    b = Buffer.alloc(44 + length);
  b.write("RIFF");
  b.writeUInt32LE(length + 36, 4);
  b.write("WAVEfmt ", 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(48000, 24);
  b.writeUInt32LE(96000, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write("data", 36);
  b.writeUInt32LE(length, 40);
  for (let j = 0; j < length / 2; j++)
    b.writeInt16LE(
      Math.round(32767 * 0.08 * (i + 1) * Math.sin((j * Math.PI) / 48)),
      44 + j * 2,
    );
  return b;
});

const server=http.createServer((req,res)=>{
  if(req.url==='/test.js')return res.end(bundle);
  if(!req.url.startsWith('/audio/'))return res.end('<div id="root"></div><script src="/test.js"></script>');
  const wav=waves[Number(req.url.split('/').pop())];
  res.writeHead(200,{'Content-Type':'audio/wav','Content-Length':wav.length,'Cache-Control':'no-store'});
  res.end(wav);
});
async function run(){
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const browser=await chromium.launch({channel:'chrome',args:['--autoplay-policy=no-user-gesture-required']});
  try {
    const page=await browser.newPage();
    page.setDefaultTimeout(6000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',e=>{if(e.type()==='error')errors.push(e.text())});
    for(const mode of ['?fade','']){
      await page.goto('http://127.0.0.1:'+server.address().port+'/'+mode);
      await page.waitForFunction(()=>window.p);
      await page.evaluate(()=>p.playTrack(tracks[0],tracks));
      await page.waitForFunction(()=>decks[1]?.readyState>=3);
      await page.waitForFunction(()=>starts.length>=2);
      const events=await page.evaluate(()=>starts);
      assert.equal(events[1].id,1);
      await page.waitForFunction(()=>p.candidateId==='yt:1');
      assert.equal(events[1].active,2);
      if(mode){
        await page.waitForFunction(()=>decks[0].volume<.7&&decks[1].volume>.1);
        await page.evaluate(()=>p.toggle());
        await page.waitForFunction(()=>decks.every(d=>d.paused));
        await page.waitForFunction(async()=>(await playbackUsage()).files>=2);
      }else{
        assert(events[0].src.startsWith('blob:'));
        assert(events[1].src.startsWith('blob:'));
        assert.deepEqual(await page.evaluate(()=>calls.filter(id=>id!=='sc:2')),[]);
        await page.evaluate(()=>p.setSleepMode('track'));
        await page.waitForFunction(()=>!p.isPlaying);
        assert.equal(await page.evaluate(()=>starts.length),2);
        assert.deepEqual(await page.evaluate(()=>endedIds),[0,1]);
        await page.evaluate(()=>Promise.all([p.playAt(0),p.playAt(1),p.playAt(2)]));
        await page.waitForFunction(()=>p.index===2&&p.isPlaying);
        assert.equal(await page.evaluate(()=>decks.filter(d=>!d.paused).length),1);
        assert.equal(await page.evaluate(()=>starts.length),3);
        await page.evaluate(()=>clearPlaybackCache());
        assert.equal(await page.evaluate(async()=>(await playbackUsage()).bytes),0);
      }
    }
    assert.deepEqual(errors,[]);
    console.log('Dual playback OK: overlap, EQ, pause, automatic advance, persistent cache, sleep, clear');
  } finally {await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
