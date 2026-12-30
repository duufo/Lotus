// Read-only profile snapshot, isolated browser, no external traffic, silent WAV. Run after build:web with Chrome and playwright-core installed.
const {chromium}=require('playwright-core');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve('dist');
const d=JSON.parse(fs.readFileSync(process.argv[2],'utf8')).data;
const data=require(path.resolve('src-tauri/src-defaults.json'));
for(const k of ['tracks','likedIds','recentTracks','recentIds','waveLast','waveScores','waveCooldown','playlists','stats'])data[k]=d[k]??data[k];
data.settings={...data.settings,language:'ru',animations:'none',hiddenSources:d.settings.hiddenSources,hiddenWave:d.settings.hiddenWave,tasteBoosts:d.settings.tasteBoosts};
data.profile.nickname='Test';
data.profile.username='test';
const length=48000*2*24,b=Buffer.alloc(44+length);
b.write('RIFF');b.writeUInt32LE(length+36,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(48000,24);b.writeUInt32LE(96000,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write('data',36);b.writeUInt32LE(length,40);
(async()=>{
 const browser=await chromium.launch({channel:'chrome',args:['--autoplay-policy=no-user-gesture-required','--mute-audio']});
 try{
 const page=await browser.newPage({viewport:{width:1380,height:840}});
 page.setDefaultTimeout(10000);
 const errors=[];
 page.on('pageerror',e=>{errors.push(e.message);console.log(e.message.slice(0,100))});
 await page.route('**/*',route=>{
   const u=new URL(route.request().url()),file=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':decodeURIComponent(u.pathname)));
   if(u.host!=='127.0.0.1:4268')return route.abort();
   if(u.pathname.startsWith('/audio/'))return route.fulfill({body:b,contentType:'audio/wav'});
   if(file.startsWith(root+path.sep)&&fs.existsSync(file))return route.fulfill({path:file});
   return route.abort();
 });
 await page.addInitScript(data=>{
   window.__TAURI_INTERNALS__={};
   let id=0;
   const stream=async()=>({url:location.origin+'/audio/'+(++id),via:'test',alternates:[],cached:false,cors:true});
   window.api=new Proxy({resolveStream:stream,prefetchStream:stream,getData:async()=>data,setData:async d=>window.saved=d,getArtistPhoto:async()=>'',getSimilarArtists:async()=>({artists:[]}),getStorageInfo:async()=>({cache:{bytes:0}}),search:async()=>({results:[],errors:{}}),getCachedIds:async()=>[],trends:async()=>[],onImportProgress:()=>()=>{},onToast:()=>()=>{},onTrayToggle:()=>()=>{},onBeforeExit:()=>()=>{}},{get:(o,k)=>o[k]??(async()=>undefined)});
 },data);
 await page.goto('http://127.0.0.1:4268/');
 const button=page.locator('.hero-v2 button[aria-label="Слушать"]');
 await button.click();
 await page.waitForFunction(()=>window.saved?.waveEvents?.length===1);
 const pause=page.locator('.hero-v2 button[aria-label="Пауза"]');
 await pause.click();
 await button.click();
 await pause.waitFor();
 await page.waitForTimeout(500);
 assert.equal(await page.evaluate(()=>window.saved.waveEvents.length),1);
 console.log('Start and resume in place OK');
 for(let i=2;i<=22;i++){
   await page.getByRole('button',{name:'Следующий трек',exact:true}).first().click();
   await page.waitForFunction(n=>window.saved.waveEvents.length>=n,i);
 }
 const stats=await page.evaluate(()=>({unique:new Set(window.saved.waveEvents.map(e=>e.key)).size,skips:window.saved.waveEvents.filter(e=>e.outcome==='skipped').length}));
 console.log(stats);
 assert.equal(stats.unique,22);assert.equal(stats.skips,21);
 await page.locator('[data-wave-settings]').click();
 const panel=page.locator('[data-wave-popover]');
 await panel.waitFor();
 await page.waitForTimeout(300);
 if(process.env.WAVE_PREVIEW)await panel.screenshot({path:process.env.WAVE_PREVIEW});
 await panel.getByRole('button',{name:/Электроника/}).click();
 await panel.getByRole('button',{name:/Свежее/}).click();
 assert((await panel.innerText()).includes('70%'));
 await panel.getByRole('button',{name:'Слушать'}).click();
 await page.waitForFunction(()=>window.saved?.wavePrefs?.familiarity==='discover'&&window.saved.waveEvents.length>=23);
 assert.equal(await page.evaluate(()=>window.saved?.wavePrefs?.style),'electro');
 console.log('Tuner and restart OK');assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message.slice(0,450));process.exitCode=1})