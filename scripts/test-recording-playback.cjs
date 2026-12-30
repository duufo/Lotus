// Run via the ignored Rust local_recording_player test with LOTUS_QA_FILES.
const {chromium}=require('playwright-core');
const {buildSync}=require('esbuild');
const assert=require('node:assert/strict');
const urls=JSON.parse(process.env.LOTUS_QA_URLS);
const code=buildSync({stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`
  import React from 'react';
  import {createRoot} from 'react-dom/client';
  import {usePlayer} from './src/hooks/usePlayer';
  const tracks=window.urls.map((_,index)=>({id:String(index),title:'Local '+index,artist:'QA',source:'local',duration:0}));
  const resolveStream=async track=>({url:window.urls[+track.id],via:'Local',cors:true,cached:true,alternates:[]});
  window.api={resolveStream,prefetchStream:resolveStream,logAudioError:console.error};
  window.tracks=tracks;
  window.decks=[];
  window.Audio=class extends Audio{constructor(){super();window.decks.push(this)}};
  function App(){
    window.p=usePlayer(()=>{},console.error,{gapless:true,autoplay:true,normalizeVolume:false,crossfade:false,priority:'soundcloud',quality:'high',eqBass:0,eqVocal:0,eqTreble:0});
    return null;
  }
  createRoot(document.getElementById('root')).render(<App/>);
`},define:{'process.env.NODE_ENV':'"production"'},bundle:true,write:false}).outputFiles[0].text;
(async()=>{
  assert(urls.length>0);
  const browser=await chromium.launch({channel:'chrome',args:['--autoplay-policy=no-user-gesture-required','--mute-audio']});
  try{
    const page=await browser.newPage();
    page.setDefaultTimeout(9000);
    page.on('pageerror',console.error);
    page.on('console',m=>{if(m.type()==='error')console.error(m.text())});
    await page.route('**/*',route=>{
      const url=route.request().url();
      if(url===new URL(urls[0]).origin+'/qa')return route.fulfill({contentType:'text/html',body:'<div id="root"></div>'});
      return urls.includes(url)?route.continue():route.abort();
    });
    await page.goto(new URL(urls[0]).origin+'/qa');
    await page.evaluate(list=>window.urls=list,urls);
    await page.addScriptTag({content:code});
    await page.waitForFunction(()=>window.p);
    for(let i=0;i<urls.length;i++){
      await page.evaluate(i=>p.playTrack(tracks[i],tracks,i),i);
      await page.waitForFunction(i=>p.index===i&&p.isPlaying&&p.duration>1&&p.readPosition()>.25,i);
      const duration=await page.evaluate(()=>p.duration);
      await page.evaluate(()=>p.seek(.55));
      await page.waitForFunction(()=>p.readPosition()>p.duration*.54&&decks.some(d=>!d.paused&&!d.seeking&&d.readyState>=3));
      const position=await page.evaluate(()=>p.readPosition());
      await page.waitForFunction(pos=>p.readPosition()>pos+.25,position);
      await page.evaluate(()=>p.toggle());
      await page.waitForFunction(()=>!p.isPlaying);
      console.log('Recording',i+1,'duration',duration.toFixed(2),'seek',position.toFixed(2),'pause OK');
    }
  }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});

