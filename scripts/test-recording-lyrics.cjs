// Isolated browser profile, synthetic timestamps and provider responses only.
const {chromium}=require('playwright-core');
const {buildSync}=require('esbuild');
const assert=require('node:assert/strict');
const code=buildSync({stdin:{resolveDir:process.cwd(),loader:'tsx',contents: `
  import React,{useState} from 'react';
  import {createRoot} from 'react-dom/client';
  import {LyricsOptions} from './src/components/LyricsOptions';
  import {lyricRows} from './src/lyricRows';
  import {rankCatalog} from './src/catalogSearch';
  import {useRecordingLyrics,clearLyricAnswers} from './src/recordingLyrics';
  const base={artist:'Test',title:'Demo',duration:180};
  const items=rankCatalog('demo',[[{...base,id:'sc:1',source:'soundcloud'},{...base,id:'yt:2',source:'youtube',album:'Collection',duration:184},{...base,id:'yt:3',duration:185},{...base,id:'yt:4',duration:0}]]);
  Object.assign(window,{items,clearLyricAnswers,lyricRows,__TAURI_INTERNALS__:{},calls:0,api:{
    async getLyrics(track,source){
      window.calls++;
      if(location.search==='?word'){
        if(source==='NetEase')return {source,duration:181,yrc:'[5180,7700](5180,360,0)A (7700,500,0)slow (10600,400,0)song'};
        if(source==='LRCLIB')return {source,duration:180,synced:'[00:05.18]A slow song'};
      }
      if(source==='LRCLIB')return {source,synced:'[00:02.00][00:22.00]<00:02.00>ab <00:03.00>cd<00:04.00>',duration:180};
      if(source==='Genius')return {source,plain:'AB\\nCD'};
      return {};
    }
  }});
  function App(){
    const [id,select]=useState('sc:1');
    const l=useRecordingLyrics(items[0],id,true);
    const parsed=lyricRows(l.selected?.synced,l.selected?.plain,180,l.prefs.estimate);
    Object.assign(window,{l,parsed,id});
    return <LyricsOptions key={id} track={items[0]} library={l} level={parsed.level} player={{candidateId:id,selectRecording:v=>select(v.id)}} ru={true}/>;
  }
  createRoot(document.getElementById('root')).render(<App/>);
`},bundle:true,jsx:'automatic',write:false,define:{'process.env.NODE_ENV':'"production"'}}).outputFiles[0].text;
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try{
    const page=await browser.newPage();
    page.setDefaultTimeout(5000);
    page.on('pageerror',console.error);
    await page.route('**/*',r=>r.fulfill({contentType:'text/html',body:'<div id="root"></div>'}));
    await page.goto('http://127.0.0.1:53277/');
    const start=async()=>{
      await page.addScriptTag({content:code});
      await page.waitForFunction(()=>window.l&&!window.l.loading);
      await page.locator('[aria-expanded]').click();
    };
    await start();
    assert.equal(await page.evaluate(()=>lyricRows('[00:02]A\n[00:04]\n[00:10]B',null).lines[0].end),4);
    assert.deepEqual(await page.evaluate(()=>[items.length,items[0].versions.length,items[0].album,parsed.level,parsed.lines[1].parts.map(p=>p.time),parsed.lines[1].end]),[3,1,'Collection','word',[22,23],24]);
    await page.getByText('Genius',{exact:true}).click();
    assert.equal(await page.evaluate(()=>parsed.timed),false);
    await page.getByRole('checkbox').check();
    assert.equal(await page.evaluate(()=>parsed.level),'estimated');
    const xml='<tt xmlns="http://www.w3.org/ns/ttml" xmlns:ttm="http://www.w3.org/ns/ttml#metadata"><body><div><p begin="00:00:02.000" end="4s"><span begin="2s" end="2.3s">A</span><span begin="3s" end="3.5s">B</span><span ttm:role="x-bg"><span begin="3s" end="4s">C</span></span></p></div></body></tt>';
    await page.locator('input[type=file]').setInputFiles({name:'demo.ttml',mimeType:'application/xml',buffer:Buffer.from(xml)});
    await page.waitForFunction(()=>parsed.level==='syllable');
    assert.deepEqual(await page.evaluate(()=>[parsed.lines[0].parts[0].end,parsed.lines[0].backing[0].text]),[2.3,'C']);
    await page.getByText('+100',{exact:true}).click();
    await page.waitForFunction(()=>l.offset===100);
    await page.getByText(/▷ YouTube/).click();
    await page.waitForFunction(()=>id==='yt:2'&&!l.loading);
    assert.deepEqual(await page.evaluate(()=>[l.offset,parsed.level]),[0,'word']);
    await page.reload();await start();
    assert.deepEqual(await page.evaluate(()=>[calls,l.offset,parsed.level]),[0,100,'syllable']);
    await page.evaluate(()=>clearLyricAnswers());
    await page.reload();await start();
    assert.deepEqual(await page.evaluate(()=>[calls,l.offset,parsed.level]),[4,100,'syllable']);
    await page.evaluate(()=>clearLyricAnswers());
    await page.goto('http://127.0.0.1:53277/?word');
    await start();
    await page.getByText('Автовыбор',{exact:true}).click();
    await page.waitForFunction(()=>l.selected?.source==='NetEase');
    assert.deepEqual(await page.evaluate(()=>[parsed.level,parsed.lines[0].parts.map(p=>[p.time,Math.round(p.end*1000)])]),['word',[[5.18,5540],[7.7,8200],[10.6,11000]]]);
    console.log('PASS grouped versions, repeated LRC, plain/estimated, TTML, background vocals, per-recording offsets, offline reload and clear');
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

