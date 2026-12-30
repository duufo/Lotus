// Run with Chrome, playwright-core and three or more locally available fragmented AAC files.
// Only the isolated test browser can address these per-run URLs. No provider requests.
const {chromium}=require('playwright-core');
const fs=require('node:fs'),http=require('node:http'),assert=require('node:assert/strict');
const key=require('node:crypto').randomUUID();
const files=process.argv.slice(2).map(p=>fs.readFileSync(p));
if(files.length<3)throw Error('Provide at least 3 fragmented MP4 inputs');
const delay=Number(process.env.BENCH_RTT||120);
const bundle=require('esbuild').buildSync({
  stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`
    import React from 'react';
    import {createRoot} from 'react-dom/client';
    import {usePlayer} from './src/hooks/usePlayer';
    import {signalIntent} from './src/hooks/playIntent';
    window.__TAURI_INTERNALS__={};
    const ctx=new AudioContext({sampleRate:48000});
    const decks=[],errors=[];
    window.Audio=class extends Audio {
      constructor(){
        super();
        const d={el:this};
        decks.push(d);
        const source=ctx.createMediaElementSource(this);
        const meter=ctx.createScriptProcessor(256,2,1);
        source.connect(meter);meter.connect(ctx.destination);
        meter.onaudioprocess=e=>{
          if(d.signal)return;
          if(e.inputBuffer.getChannelData(0).some(v=>Math.abs(v)>.001))d.signal=performance.now();
        };
        this.addEventListener('playing',()=>{
          d.playing=performance.now();
          d.overlap=decks.some(x=>x!==d&&!x.el.paused);
        });
      }
    };
    const resolveStream=async(t,priority,quality,flag,signal)=>{
      const r=await fetch('/info/${key}/'+t.id,{signal,cache:'no-store'});
      return r.json();
    };
    window.api={resolveStream,prefetchStream:resolveStream,logAudioError:e=>errors.push(e.message)};
    function App(){
      window.p=usePlayer(()=>{},m=>errors.push(m),{gapless:true,quickStart:true,autoplay:true,
        crossfade:false,priority:'soundcloud',quality:'high',normalizeVolume:false,eqBass:0,eqVocal:0,eqTreble:0});
      return null;
    }
    createRoot(document.getElementById('root')).render(<App/>);
    const sleep=ms=>new Promise(r=>setTimeout(r,ms));
    window.measure=async ids=>{
      await ctx.resume();
      const timings=[];
      for(let i=0;i<ids.length;i++){
        const track={id:String(ids[i]),source:'soundcloud',artist:'Test',title:String(ids[i])};
        if(i===2){signalIntent(track);await sleep(850)}
        const click=performance.now();
        // Search rows issue a zero-delay intent at pointer down.
        signalIntent(track,0);
        await p.playTrack(track,[track]);
        const d=decks[i];
        while(!d?.signal){
          if(performance.now()-click>6000)throw Error(JSON.stringify({errors,decks:decks.length}));
          await sleep(5);
        }
        const m=performance.getEntriesByName('lotus:selection-to-playing').at(-1);
        timings.push({id:track.id,playing:d.playing-click,signal:d.signal-click,overlap:d.overlap,...m.detail});
        await sleep(180);
      }
      return {timings,errors};
    };
  `},bundle:true,write:false,define:{'process.env.NODE_ENV':'"production"'}
}).outputFiles[0].contents;
let requests=[];
const server=http.createServer((req,res)=>{
  res.setHeader('Cache-Control','no-store');
  const path=req.url.split('?')[0];
  const [,kind,token,id]=path.split('/');
  if(token!==key){res.writeHead(404);return res.end()}
  if(kind==='test'){res.setHeader('Content-Type','text/html');return res.end('<div id="root"></div><script src="/js/'+key+'"></script>')}
  if(kind==='js'){res.setHeader('Content-Type','application/javascript');return res.end(bundle)}
  if(!files[id]){res.writeHead(404);return res.end()}
  requests.push([kind,id,req.url.endsWith('?feed')]);
  setTimeout(()=>{
    if(res.destroyed)return;
    if(kind==='info')return res.end(JSON.stringify({
      url:'http://127.0.0.1:'+server.address().port+'/audio/'+key+'/'+id,
      fragmented:true,via:'test relay',cached:false,cors:true,alternates:[]
    }));
    if(kind!=='audio'||!req.url.endsWith('?feed')){res.writeHead(400);return res.end()}
    const bytes=files[id];
    res.setHeader('Content-Type','audio/mp4');
    let offset=0;
    function chunk(){
      if(res.destroyed)return;
      res.write(bytes.subarray(offset,offset+16384));
      offset+=16384;
      if(offset>=bytes.length)res.end();
      else setTimeout(chunk,32);
    }
    chunk();
  },delay);
});
async function run(){
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const browser=await chromium.launch({channel:'chrome',args:['--autoplay-policy=no-user-gesture-required']});
  try {
    const results=[];
    for(let i=0;i<files.length*2;i++){
      requests=[];
      const page=await browser.newPage();
      page.on('pageerror',console.error);
      const cdp=await page.context().newCDPSession(page);
      await cdp.send('Network.setCacheDisabled',{cacheDisabled:true});
      await page.goto('http://127.0.0.1:'+server.address().port+'/test/'+key);
      await page.waitForFunction(()=>window.p);
      const ids=[0,1,2].map(n=>(i+n)%files.length);
      const row=await page.evaluate(ids=>window.measure(ids),ids);
      await page.close();
      assert.deepEqual(row.errors,[]);
      assert(row.timings.every(x=>!x.cached&&x.fragmented));
      assert(row.timings.slice(1).every(x=>x.overlap));
      assert.deepEqual(requests,ids.flatMap(id=>[['info',String(id),false],['audio',String(id),true]]));
      results.push(row.timings);
      console.error(row.timings.map(x=>Math.round(x.signal)));
    }
    console.log(JSON.stringify({chrome:browser.version(),delayPerRequestMs:delay,bytesPer32ms:16384,
      order:['cold','cold while playing','hover 850 ms'],results},null,2));
  } finally {await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>server.close());
