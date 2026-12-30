const {chromium}=require('playwright-core');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const out=process.env.TEMP;
const data=require('../src-tauri/src-defaults.json');
const tracks=Array.from({length:6},(_,i)=>({id:'sc:'+i,artist:'North Sea',title:['Harbour','Lighthouse','Sunrise','Amber','Light Trails','Fall'][i],duration:123+i,album:'Record '+(i+1),plays:108020-i*10510,source:'soundcloud',artwork:'',addedAt:1}));
async function run(){
 const browser=await chromium.launch({channel:'chrome',args:['--autoplay-policy=no-user-gesture-required']});
 try{
 const page=await browser.newPage({viewport:{width:1280,height:800}});
 page.setDefaultTimeout(12000);
 const errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
 page.on('console',m=>{if(m.type()==='error')console.error(m.text().slice(0,170))});
 await page.route('**/*',route=>{
   const url=new URL(route.request().url());
   if(url.host!=='localhost:4268')return route.abort();
   const file=path.resolve('dist','.'+(url.pathname==='/'?'/index.html':decodeURIComponent(url.pathname)));
   if(file.startsWith(path.resolve('dist')+path.sep)&&fs.existsSync(file))return route.fulfill({path:file});
   return route.fulfill({status:404});
 });
 await page.addInitScript(({data,tracks})=>{
   window.__TAURI_INTERNALS__={};
   const empty={bytes:0,files:0};
   const pcm=new Uint8Array(44+8000*30),header=new DataView(pcm.buffer);
   const tag=(i,t)=>pcm.set(new TextEncoder().encode(t),i);
   tag(0,'RIFF');tag(8,'WAVEfmt ');tag(36,'data');
   for(const [i,n] of [[4,pcm.length-8],[16,16],[24,8000],[28,8000],[40,pcm.length-44]])header.setUint32(i,n,true);
   for(const [i,n] of [[20,1],[22,1],[32,1],[34,8]])header.setUint16(i,n,true);
   pcm.fill(128,44);
   window.Audio=class extends Audio{
     constructor(){super();this.addEventListener('playing',()=>window.didPlay=(window.didPlay||0)+1)}
   };
   window.api=new Proxy({
    getData:async()=>data,setData:async d=>window.saved=d,
    getStorageInfo:async()=>({total:0,cache:empty,downloads:empty,other:empty,artwork:empty}),
    getCacheInfo:async()=>empty,getArtistPhoto:async()=>'',getSimilarArtists:async()=>({artists:[]}),
    search:async()=>({results:tracks,errors:{}}),
    getCachedIds:async()=>[],trends:async()=>[],bio:async()=>null,resolveStream:async t=>{window.selected=t.id;return {url:URL.createObjectURL(new Blob([pcm],{type:'audio/wav'})),via:'QA',alternates:[],cached:true,cors:true}},
    getLyrics:async()=>({synced:'[00:00.00]<00:00.00>North <00:05.00>Sea<00:09.00>\n[00:09.00]Second line',source:'test',plain:null}),
    prefetchStream:async()=>undefined,onToast:()=>()=>{},onTrayToggle:()=>()=>{},onBeforeExit:()=>()=>{}
   },{get:(obj,key)=>obj[key]??(async()=>undefined)});
 },{data,tracks});
 const shot=async n=>page.screenshot({path:path.join(out,'lotus-'+n+'.png')});
 await page.goto('http://localhost:4268/');
 await page.waitForSelector('.lotus-window');
 await page.waitForTimeout(900);
 await page.keyboard.press('Control+k');
 await page.locator('.search-field input').fill('North Sea');
 await page.waitForSelector('.search-performer');
 await page.waitForTimeout(400);
 await page.locator('.artist-profile-link').hover();
 assert.equal(await page.locator('.artist-profile-link').evaluate(el=>getComputedStyle(el).textDecorationLine),'none');
 assert.equal(await page.locator('.search-scroll [role=button]').count(),4);
 await shot('search');
 await page.locator('.search-performer .artist-actions button').last().click();
 await page.locator('.search-scroll [role=button]').first().click();
 await page.waitForFunction(()=>window.didPlay===1);
 await page.waitForFunction(()=>window.saved?.settings?.savedArtists?.includes('North Sea'));
 assert.equal(await page.locator('.search-records button').count(),6);
 assert(await page.locator('.lotus-search.is-open').count());
 await page.mouse.click(4,350);
 assert(await page.locator('.lotus-search.is-open').count());
 await page.locator('.artist-profile-link').click();
 await page.waitForSelector('.artist-song');
 await page.waitForTimeout(550);
 await shot('artist');
 assert((await page.locator('.artist-song').first().innerText()).includes('108K'));
 await page.locator('.artist-listen').click();
 await page.waitForFunction(()=>window.didPlay>=2);
 await page.keyboard.press('t');
 await page.waitForSelector('.song-words .sync-part[data-state=live]');
 assert.equal(await page.locator('.song-words .sync-part').count(),2);
 await page.waitForTimeout(800);
 await shot('lyrics');
 assert.equal(await page.locator('.song-console h2').evaluate(el=>getComputedStyle(el).textAlign),'center');
 await page.keyboard.press('Escape');
 await page.waitForSelector('.song-words',{state:'hidden'});
 assert(await page.locator('.artist-song').count());
 await page.keyboard.press('Alt+2');
 await page.locator('.library-screen').getByText('Исполнители',{exact:true}).first().click();
 await page.waitForSelector('.saved-artist');
 await page.evaluate(()=>window.selected=null);
 await page.locator('.saved-artist>button:last-child').first().click();
 await page.waitForFunction(()=>window.selected==='sc:0');
 await page.locator('.mini-title').first().click();
 await page.waitForSelector('.now-row[aria-current] .track-status .eq-bar');
 await page.waitForTimeout(500);
 await shot('queue');
 assert.equal(await page.locator('.now-row[aria-current]').evaluate(el=>getComputedStyle(el).backgroundColor),'rgba(0, 0, 0, 0)');
 assert.equal(await page.locator('.now-info [role=radiogroup]').count(),0);
 await page.locator('.queue-heading button').click();
 await page.waitForSelector('.bits-mix .tone-panel');
 await page.keyboard.press('Escape');
 await page.waitForSelector('.now-row .track-status img');
 await page.keyboard.press('Escape');
 await page.waitForSelector('.now-view',{state:'hidden'});
 await page.keyboard.press('Control+,');
 await page.waitForSelector('.settings-item');
 await page.locator('.settings-item').filter({hasText:'Общее'}).first().click();
 await page.waitForTimeout(500);
 await shot('settings');
 assert.equal(await page.locator('.settings-item[aria-current]').evaluate(el=>getComputedStyle(el).backgroundColor),'rgba(0, 0, 0, 0)');
 assert.notEqual(await page.locator('.settings-work').evaluate(el=>getComputedStyle(el).backgroundColor),'rgba(0, 0, 0, 0)');
 await page.goto('http://localhost:4268/#overlay');
 await page.reload();
 await page.waitForTimeout(300);
 const defaults=require('esbuild').buildSync({entryPoints:['src/desktop/options.ts'],platform:'node',bundle:true,format:'cjs',write:false}).outputFiles[0].text;
 const opts={exports:{}};
 new Function('module','exports',defaults)(opts,opts.exports);
 for(const side of [false,true]){
   const o={...opts.exports.defaults,x:1,y:side?.5:0};
   const [width,height]=opts.exports.geometry(o);
   await page.setViewportSize({width,height});
   await page.evaluate(o=>{
     const channel=new BroadcastChannel('lotus-mini-v1');
     channel.postMessage({state:{o,title:'Evening',artist:'North Sea',art:'',line:'Through the city lights',row:{time:0,end:6,text:'Through the city lights'},time:2,duration:12,playing:false,liked:true}});
     channel.close();
   },o);
   await page.waitForSelector('.oc-shell');
   await page.waitForTimeout(560);
   await shot(side?'vertical':'compact');
   assert.equal(await page.locator('.oc-actions button:visible').count(),4);
   assert.equal(await page.locator('.sync-part[data-state=live]').count(),1);
 }
 assert.deepEqual(errors,[]);
 console.log('Search persistence, profile, counts, saved artist playback, settings OK');
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
