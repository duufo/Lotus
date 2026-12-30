// Run after the web build, with Chrome and playwright-core.
const {chromium}=require('playwright-core');
const {buildSync}=require('esbuild');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const bundle=buildSync({stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`
  import React from 'react';
  import {createRoot} from 'react-dom/client';
  import {LyricsModal} from './src/components/LyricsModal';
  const track={id:'test',title:'Karaoke',artist:'Lotus',duration:65,source:'local',artwork:''};
  window.__TAURI_INTERNALS__={};
  window.api={getArtistPhoto:async()=>null,getLyrics:async(_,name)=>name==='LRCLIB'?{source:name,synced:'[00:00]One two three four\\n[00:04]Now the light fills this long line slowly as the words wrap\\n[00:10]Last line\\n[00:31.16]Blue green yellow and white\\n[00:35.47]\\n[00:37.76]Another line\\n[00:45.18]A slow song\\n[00:53.03]Then again'}:{}};
  const root=createRoot(document.getElementById('root'));
  const settings={language:'ru',karaokeSpectrum:'off',karaokeHideVolume:true,karaokeHideRails:false};
  window.show=(at,playing=false)=>{
    window.position=at;
    const player={isPlaying:playing,current:track,queue:[track],readPosition:()=>window.position,volume:.5};
    root.render(<LyricsModal settings={settings} track={track} currentTime={at} duration={65} player={player}/>);
  };
  show(.6);
`},define:{'import.meta.env.LOTUS_DESKTOP':'true','process.env.NODE_ENV':'"production"'},bundle:true,jsx:'automatic',write:false,loader:{'.png':'dataurl','.svg':'dataurl','.css':'empty'}}).outputFiles[0].text;
(async()=>{
  const browser=await chromium.launch({channel:'chrome'});
  try{
    const page=await browser.newPage({viewport:{width:1200,height:760}});
    page.setDefaultTimeout(4000);
    page.on('pageerror',console.error);
    await page.route('**/*',r=>r.request().url().endsWith('/qa')?r.fulfill({contentType:'text/html',body:'<body class="desktop-ui"><div id="root"></div></body>'}):r.abort());
    await page.goto('http://127.0.0.1:53277/qa');
    for(const file of fs.readdirSync('dist/assets').filter(f=>f.endsWith('.css')))await page.addStyleTag({path:'dist/assets/'+file});
    await page.addScriptTag({content:bundle});
    const line=page.locator('.song-words [data-active=true]');
    await line.locator('.sync-part[data-state=live]').waitFor();
    assert.equal(await line.locator('[data-state=past]').count(),1);
    const strip=page.locator('.lyrics-strip');
    const box=await strip.boundingBox();
    assert(box.height<=36&&Math.abs(box.x+box.width/2-600)<1&&box.y===0);
    await page.evaluate(()=>show(3.75));
    await page.waitForFunction(()=>document.querySelectorAll('.sync-part[data-state=past]').length===4);
    await page.evaluate(()=>show(4.3,true));
    await page.waitForFunction(()=>document.querySelector('[data-line="1"][data-active=true]'));
    await page.evaluate(()=>window.position=7.6);
    await page.waitForFunction(()=>document.querySelectorAll('.sync-part[data-state=past]').length>=4);
    await page.waitForTimeout(700);
    if(process.env.LOTUS_SWEEP_PREVIEW)await page.screenshot({path:process.env.LOTUS_SWEEP_PREVIEW});
    await page.evaluate(()=>window.position=9.05);
    await page.waitForFunction(()=>document.querySelector('.sync-part:last-child[data-state=live]'));
    assert(await line.evaluate(el=>{
      const tokens=el.querySelectorAll('.sync-part');
      return tokens[tokens.length-1].getBoundingClientRect().top>tokens[0].getBoundingClientRect().top;
    }));
    // Same time window and number of letters as the reported LRC case.
    await page.evaluate(()=>show(34));
    await page.waitForFunction(()=>document.querySelector('[data-line="3"][data-active=true] .sync-part:last-child[data-state=past]'));
    await page.evaluate(()=>show(35.6));
    await page.waitForFunction(()=>!document.querySelector('.sync-part'));
    await page.evaluate(()=>show(32.4));
    await page.waitForFunction(()=>document.querySelector('.sync-part[data-state=future]'));
    await strip.locator('button').last().click();
    await page.getByText('+0.1 с',{exact:true}).waitFor();
    await strip.locator('[aria-expanded]').click();
    await page.locator('.lyrics-popup').getByText('По строкам').waitFor();
    await page.getByText('Конец фразы здесь').click();
    await page.waitForFunction(()=>document.querySelector('.sync-part:last-child[data-state=past]'));
    await page.evaluate(()=>show(31.95));
    await page.waitForFunction(()=>document.querySelector('.sync-part[data-state=future]'));
    await page.evaluate(()=>show(34));
    await page.waitForFunction(()=>document.querySelector('.sync-part:last-child[data-state=past]'));
    if(process.env.LOTUS_SWEEP_PREVIEW){
      await page.addStyleTag({content:'.karaoke-bg{background:linear-gradient(140deg,#a8babc,#143f3c 48%,#54423c)!important}.karaoke-artwork{display:none!important}'});
      await page.waitForTimeout(600);
      await page.screenshot({path:process.env.LOTUS_SWEEP_PREVIEW});
    }
    await page.reload();
    for(const file of fs.readdirSync('dist/assets').filter(f=>f.endsWith('.css')))await page.addStyleTag({path:'dist/assets/'+file});
    await page.addScriptTag({content:bundle});
    await page.getByText('+0.1 с',{exact:true}).waitFor();
    await page.evaluate(()=>show(32.5));
    await page.waitForFunction(()=>document.querySelector('[data-line="3"][data-active=true] .sync-part:last-child[data-state=past]'));
    await strip.locator('[aria-expanded]').click();
    await page.getByText(/↺/).click();
    await page.evaluate(()=>show(32.4));
    await page.waitForFunction(()=>document.querySelector('.sync-part[data-state=future]'));
    await page.keyboard.press('Escape');
    await page.locator('.lyrics-popup').waitFor({state:'detached'});
    // Three short words spanning 7.85 s, followed by another line.
    await page.evaluate(()=>show(46.1));
    await page.waitForFunction(()=>document.querySelector('[data-line="5"][data-active=true] .sync-part[data-state=past]'));
    const stages=()=>line.locator('.sync-part').evaluateAll(nodes=>nodes.map(n=>n.dataset.state));
    assert.deepEqual(await stages(),['past','future','future']);
    await page.evaluate(()=>show(47.45));
    await page.waitForTimeout(80);
    assert.deepEqual(await stages(),['past','future','future']);
    await page.evaluate(()=>show(49.2));
    await page.waitForFunction(()=>document.querySelectorAll('.sync-part[data-state=past]').length===2);
    assert.deepEqual(await stages(),['past','past','future']);
    console.log('PASS line-only LRC fill, paused seek, playback clock, centered toolbar, quick timing and menu');
  }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1});

