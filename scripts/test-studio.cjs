const fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),{chromium}=require('playwright-core');
const root=path.resolve('dist');
const data=require(path.resolve('src-tauri/src-defaults.json'));
data.settings={...data.settings,language:'ru',animations:'none'};
data.tracks=Array.from({length:42},(_,i)=>({id:'s'+i,title:'Signal '+i,artist:'Lotus Studio',genre:['rock','alternative','rap','pop','electronic','dance','ambient','classical','metal','soul','indie','soundtrack','folk'][i%13],duration:123,source:'itunes',artwork:'',addedAt:0}));
data.likedIds=data.tracks.map(t=>t.id);
data.profile.nickname='Lotus';
const src=require('esbuild').buildSync({stdin:{resolveDir:process.cwd(),loader:'tsx',contents:`
import React from 'react';import {createRoot} from 'react-dom/client';
import {TonePanel} from './src/components/TonePanel';
import {Artists} from './src/press/Discovery';
import {WaveTuner} from './src/components/WaveTuner';
function Sample(){
const [settings,save]=React.useState(window.data.settings);
window.eq=settings;
const change=p=>save(s=>({...s,...p}));
return <div className="lotus-window" data-press="true" data-studio="true" style={{height:'100vh',background:'#0a0a0c',color:'white'}}>
{location.hash==='#eq'?<div className="tone-layer"><section><TonePanel settings={settings} onChange={change}/></section></div>:location.hash==='#wave'?<div className="hero-v2"><div className="mt-auto"><WaveTuner data={window.data} value={{vibe:'flow',language:'any'}} ru={true} label="Настроить" motion={false} apply={()=>{}}/></div></div>:<Artists name="Lotus Studio" back={()=>{}} change={change} data={window.data} play={()=>{}} like={()=>{}}/>}
</div>}
createRoot(document.getElementById('root')).render(<Sample/>)
`},define:{'process.env.NODE_ENV':'"production"'},bundle:true,loader:{'.png':'dataurl','.svg':'dataurl','.webp':'dataurl','.css':'empty'},write:false}).outputFiles[0].text;
(async()=>{
const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']});
try{
const page=await browser.newPage({viewport:{width:1240,height:940}});
page.on('pageerror',e=>console.log(e.message.slice(0,170)));
page.setDefaultTimeout(5000);
await page.route('**/*',r=>r.fulfill({body:'<div id="root"></div>',contentType:'text/html'}));
for(const mode of ['eq','wave','artist','check']){
 await page.goto('http://127.0.0.1:4268/'+mode+'#'+mode);
 await page.evaluate(({data,mode})=>{
 window.data=data;window.api={getArtistPhoto:async()=>'',search:async()=>({results:mode==='check'?[{...data.tracks[0],source:'soundcloud',verifiedProfile:'https://soundcloud.com/lotus',followers:13}]:[]}),getSimilarArtists:async()=>({artists:[]}),bio:async()=>({text:'Описание исполнителя. '.repeat(24),url:'https://ru.wikipedia.org/wiki/Test'})}
 },{data,mode});
 await page.addStyleTag({content:fs.readFileSync('dist/assets/'+fs.readdirSync('dist/assets').find(f=>/^index-.*css$/.test(f)),'utf8')});
 await page.addScriptTag({content:src});
 const click=label=>page.getByText(label,{exact:true}).first().click();
 if(mode==='eq'){
 await click('Hi-Fi');await page.waitForTimeout(600);
 assert.equal(await page.evaluate(()=>window.eq.eqBands[1]),1.5);
 await page.locator('.tone-layer section').screenshot({path:'docs/equalizer.png'});
 await click('Жанры');await click('Рок');await click('Мои');await page.locator('.eq-save input').fill('Preset');await click('Сохранить');await click('Сбросить');await click('Preset');
 await page.getByRole('switch').click();assert.equal(await page.evaluate(()=>window.eq.eqEnabled),false);await page.getByRole('switch').click();
 assert.equal(await page.evaluate(()=>window.eq.eqBands[0]),4);
 }else if(mode==='wave'){
 await page.locator('[data-wave-settings]').click();await page.locator('dialog').screenshot({path:'docs/wave.png'});
 assert.equal(await page.locator('.wave-object').count(),14)
 }else{
 await click('Показать всё');await click('Свернуть');
 assert.equal(await page.locator('.artist-copy h1 a').count(),mode==='check'?1:0);
 assert.equal(await page.locator('.artist-hero [data-artist]').count(),0);
 }
 console.log(mode+' OK')
}
}finally{await browser.close()}
})().catch(e=>{console.error(e.message.slice(0,500));process.exitCode=1})
