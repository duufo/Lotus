// Offline playback test. Pass at least three locally available audio files.
// Chrome requests are intercepted in memory. No server or network access.
const fs=require('node:fs');
const {chromium}=require('playwright-core');
const files=process.argv.slice(2).map(p=>fs.readFileSync(p));
if(files.length<3)throw Error('Provide at least 3 files');
const bundle=require('esbuild').buildSync({
  stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`
    import React from 'react';
    import {createRoot} from 'react-dom/client';
    import {usePlayer} from './src/hooks/usePlayer';
    import {cachePlaying} from './src/hooks/playbackCache';
    window.__TAURI_INTERNALS__={};
    window.seed=async count=>{
      for(let i=0;i<count;i++){
        const id=String(i);
        await cachePlaying({id,source:'soundcloud'},JSON.stringify([id,'soundcloud','high']),
          {url:location.origin+'/audio/'+id,cors:true,cached:false});
      }
    };
    const ctx=new AudioContext({sampleRate:48000});
    const decks=[], events=[];
    window.Audio=class extends Audio {
      constructor(){
        super();
        const d={el:this,index:decks.length};
        decks.push(d);
        const source=ctx.createMediaElementSource(this);
        const meter=ctx.createScriptProcessor(256,2,1);
        source.connect(meter);meter.connect(ctx.destination);
        // No samples are copied to the output.
        meter.onaudioprocess=e=>{
          const a=e.inputBuffer.getChannelData(0),b=e.inputBuffer.getChannelData(1);
          for(let i=0;i<a.length;i++){
            if(Math.max(Math.abs(a[i]),Math.abs(b[i]))<.001)continue;
            const time=e.playbackTime*1000+i/48;
            if(d.first==null){d.first=time;d.firstAt=performance.now()}
            d.last=time;
          }
        };
        this.addEventListener('playing',()=>{
          const now=performance.now();
          if(d.playing==null)d.playing=now;
          events.push([d.index,now,this.currentTime]);
        });
        this.addEventListener('ended',()=>{d.end=performance.now()});
      }
    };
    const resolveStream=async()=>{throw Error('cache miss')};
    window.api={resolveStream,prefetchStream:resolveStream,logAudioError:console.error};
    function App(){
      window.p=usePlayer(()=>{},console.error,{gapless:true,autoplay:true,crossfade:${process.env.BENCH_FADE==="1"},priority:'soundcloud',
        quality:'high',normalizeVolume:false,eqBass:0,eqVocal:0,eqTreble:0});
      return null;
    }
    createRoot(document.getElementById('root')).render(<App/>);
    const sleep=ms=>new Promise(r=>setTimeout(r,ms));
    async function until(fn){
      const start=performance.now();
      while(!fn()){if(performance.now()-start>7500)throw Error(JSON.stringify(events));await sleep(8)}
    }
    window.measure=async ids=>{
      const list=ids.map(id=>({id:String(id),artist:'Library',title:String(id),source:'soundcloud'}));
      await ctx.resume();
      const t=performance.now();
      await p.playTrack(list[0],list);
      await until(()=>decks[0].first&&decks[1]?.el.readyState>=3);
      await sleep(850);
      const n=performance.now();
      await p.next();
      await until(()=>decks[1].first&&decks[2]?.el.readyState>=3);
      const [a,b,c]=decks;
      await sleep(200);
      b.el.currentTime=b.el.duration-1.6;
      await until(()=>c.first && b.el.paused);
      await sleep(120);
      return {ids,startPlaying:a.playing-t,startSignal:a.firstAt-t,nextPlaying:b.playing-n,
        nextSignal:b.firstAt-n,autoPlayingVsEnd:b.end==null?null:c.playing-b.end,
        autoSignalGap:c.first-b.last,ended:!!b.end};
    };
  `},bundle:true,write:false,define:{'process.env.NODE_ENV':'"production"'}
}).outputFiles[0].contents;
(async()=>{
  const browser=await chromium.launch({channel:'chrome',args:['--autoplay-policy=no-user-gesture-required']});
  try {
    const page=await browser.newPage();
    page.on('pageerror',console.error);
    await page.route('**/*',route=>{
      const req=route.request(),url=new URL(req.url());
      if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:'<div id="root"></div><script src="/hook.js"></script>'});
      if(url.pathname==='/hook.js')return route.fulfill({contentType:'application/javascript',body:Buffer.from(bundle)});
      if(!url.pathname.startsWith('/audio/'))return route.abort();
      const file=files[Number(url.pathname.slice(7))];
      const range=req.headers().range?.match(/bytes=(\d+)-(\d*)/);
      const start=Number(range?.[1]||0),end=Math.min(file.length-1,Number(range?.[2]||file.length-1));
      return route.fulfill({status:range?206:200,body:file.subarray(start,end+1),contentType:'audio/mp4',
        headers:{'Accept-Ranges':'bytes','Cache-Control':'no-store','Content-Length':String(end-start+1),...(range?{'Content-Range':'bytes '+start+'-'+end+'/'+file.length}:{})}});
    });
    const results=[];
    for(let i=0;i<files.length*2;i++){
      await page.goto('http://127.0.0.1:39120/',{waitUntil:'domcontentloaded',timeout:8500});
      await page.waitForFunction(()=>window.p,null,{timeout:5000});
      if(!i)await page.evaluate(n=>window.seed(n),files.length);
      const row=await page.evaluate(ids=>window.measure(ids),[0,1,2].map(n=>(i+n)%files.length));
      results.push(row);console.error(row);
    }
    console.log(JSON.stringify({version:browser.version(),results},null,2));
  } finally {await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});
