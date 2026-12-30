const {app,BrowserWindow,ipcMain,session}=require('electron');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'LotusQA-'));
app.setPath('userData',root);
app.disableHardwareAcceleration();
app.on('window-all-closed',()=>{});
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const track={id:'ya:1',artist:'Aurora',title:'Northern Lights',duration:158,source:'yandex',artwork:'',addedAt:1};
const fixture={profile:{nickname:'QA',role:'developer'},settings:{theme:'dark',fontSize:16},tracks:[track],likedIds:[track.id],recentIds:[track.id],playlists:[{id:'p',name:'Aurora',trackIds:[track.id]}],stats:{minutesListened:91,totalPlays:17,artistSeconds:{Aurora:5460},trackPlays:{'ya:1':17},dailyPlays:{}}};
for(let n=0;n<30;n++){
 const d=new Date();d.setDate(d.getDate()-n);
 fixture.stats.dailyPlays[[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')]=n%5;
}
const file=path.join(root,'vibecloud-data.json');
const original=JSON.stringify({activeAccountId:'qa',accounts:{qa:{data:fixture}}});
fs.writeFileSync(file,original);
app.whenReady().then(async()=>{
 const store=await import('../dist-electron/services/store.js');
 assert.equal(store.storePath(),file);
 const data=store.getData();
 assert.equal(data.profile.role,'developer');
 assert.equal(data.settings.fontSize,16);
 assert.equal(data.stats.secondsListened,5460);
 assert.deepEqual(data.playlists,fixture.playlists);
 assert.deepEqual(data.likedIds,fixture.likedIds);
 assert.deepEqual(store.getData(),data);
 assert.equal(fs.readFileSync(file+'.before-2.0.bak','utf8'),original);
 console.log('Migration OK');
 ipcMain.handle('data:get',()=>data);
 ipcMain.handle('data:set',(_,value)=>store.setData(value));
 let saved=false;
 ipcMain.on('data:exit',(event,value)=>{store.setData(value);saved=true;event.returnValue=true});
 for(const [key,value] of Object.entries({'storage:info':{},'cache:info':{},'cover:cache':'','artist:photo':'','app:systemSettings':true,'similar:artists':{artists:[],tracks:[]},'releases:fresh':[],'search:query':{results:[]},'cache:cachedIds':[]}))ipcMain.handle(key,()=>value);
 session.defaultSession.webRequest.onBeforeRequest({urls:['https://*/*','http://*/*']},(_,cb)=>cb({cancel:true}));
 const win=new BrowserWindow({width:1366,height:825,show:false,frame:false,webPreferences:{preload:path.resolve('dist-electron/preload.cjs'),backgroundThrottling:false}});
 const wc=win.webContents;
 wc.on('console-message',(_,d)=>{if(d.level==='error')console.log(d.message)});
 const js=code=>wc.executeJavaScript(code);
 const click=async selector=>{await js('document.querySelector('+JSON.stringify(selector)+').click()');await delay(400)};
 const snap=async name=>{
   const pic=await wc.capturePage();
   fs.writeFileSync(path.join('release-press',name+'.png'),pic.toPNG());
 };
 console.log(root);
 await win.loadFile('dist/index.html');await delay(1500);
 assert(await js("!!document.querySelector('.hero-v2')"));
 await snap('home');
 await click('.print-switch button:last-child');await delay(1300);await snap('flower');
 await click('.print-switch button:last-child');await delay(1300);await snap('orbit');
 await click('.press-head nav button:nth-child(2)');await snap('library');
 await click('.press-head nav button:first-child');
 win.setSize(1040,680);await delay(1100);await snap('small');
 await click('[data-wave-settings]');await snap('tags');
 await click('[data-wave-settings]');
 await click('.press-search');await snap('search');
 await js("document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))");
 
 await click('.listening-link');
 await snap('stats');
 for(const [i,n] of [7,14,30].entries()){
   await click('.period-tabs button:nth-child('+(i+1)+')');
   assert.equal(await js("document.querySelectorAll('.bars-v2 button').length"),n);
 }
 win.setSize(1040,680);
 await click('.press-head nav button:nth-child(2)');
 await click('.collection-grid button');
 assert(await js("document.body.innerText.includes('Northern Lights')"));
 await snap('likes');
 win.close();await delay(300);
 assert(saved);
 assert.equal(store.getData().profile.role,'developer');
 console.log('Electron navigation, graph, liked songs and exit save OK');
 app.exit(0);
}).catch(err=>{console.error(err);app.exit(1)});
setTimeout(()=>app.exit(2),50000);