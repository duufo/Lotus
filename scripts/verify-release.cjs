const {chromium}=require('playwright-core')
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const out=path.resolve('release-playback/2.6.3/checks')
fs.mkdirSync(out,{recursive:true})
const data=require('../src-tauri/src-defaults.json')
const now=Date.now()
data.tracks=Array.from({length:6},(_,i)=>({id:'local:'+i,artist:['North Sea','Avalon','Cobalt','June'][i%4],title:['Harbour','Lighthouse','Sunrise','Amber','Light Trails','Fall'][i],duration:123+i,album:'Record '+(i+1),source:'local',artwork:'',addedAt:1}))
data.recentTracks=data.tracks
data.recentIds=data.tracks.map(t=>t.id)
data.likedIds=data.recentIds
data.stats.trackPlays=Object.fromEntries(data.recentIds.map((id,i)=>[id,10-i]))
data.stats.artistSeconds={'North Sea':3425,Avalon:1600,Cobalt:400,June:250}
data.stats.secondsListened=5675
data.stats.totalPlays=45
data.stats.dailyPlays=Object.fromEntries([5,2,6,9,2,1,7,3,7,3].map((n,i)=>{const d=new Date(); d.setDate(d.getDate()-i);return [[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-'),n]}))
data.profile.nickname='Nocturne'
data.profile.banner='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800"><defs><linearGradient id="a" x2="0" y2="1"><stop stop-color="#487ed9"/><stop offset="1" stop-color="#112244"/></linearGradient></defs><rect width="600" height="800" fill="url(#a)"/><circle cx="440" cy="210" r="95" fill="#fcdeb8"/><path d="M0 420L230 174L420 430L600 290V800H0Z" fill="#233d67"/></svg>')
data.profile.createdAt=Date.UTC(2025,9,10)
data.profile.username='night'
data.profile.bio='Электроника и инди'
data.playlists=[{id:'p',name:'Вечер',trackIds:data.recentIds}]
async function run(){
 const browser=await chromium.launch({channel:'chrome'})
 try{
 for(const phone of [false]){
 const root=path.resolve(phone?'mobile/dist':'dist')
 const page=await browser.newPage({viewport:phone?{width:390,height:844}:{width:1210,height:800}})
 page.setDefaultTimeout(9500)
 const errors=[]
 page.on('pageerror',e=>{errors.push(e.message);console.log(e.message)})
 page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,125))})
 await page.route('**/*',route=>{
  const u=new URL(route.request().url()),file=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':decodeURIComponent(u.pathname)))
  if(u.host==='127.0.0.1:5173')return route.continue()
  if(u.host==='localhost:4268'&&file.startsWith(root+path.sep)&&fs.existsSync(file))return route.fulfill({path:file})
  return route.abort()
 })
 await page.addInitScript(({data,phone})=>{
  if(phone){
   Object.defineProperty(window,'indexedDB',{value:null})
   if(!localStorage.getItem('lotus.library'))localStorage.setItem('lotus.library',JSON.stringify(data))
   window.Capacitor={nativePromise:async(_,m)=>m==='request'?{status:404,data:''}:{files:[],value:null},addListener:()=>({remove(){}})}
  }else{
   window.__TAURI_INTERNALS__={}
   window.api=new Proxy({getData:async()=>data,setData:async d=>window.saved=d,getArtistPhoto:async()=>'',getSimilarArtists:async()=>({artists:[]}),getStorageInfo:async()=>({cache:{bytes:0}}),search:async()=>({results:[],errors:{}}),getCachedIds:async()=>[],trends:async()=>[],onImportProgress:()=>()=>{},onToast:()=>()=>{},onTrayToggle:()=>()=>{},onBeforeExit:()=>()=>{}},{get:(o,k)=>o[k]??(async()=>undefined)})
  }
 },{data,phone})
 const shot=async n=>{await page.waitForTimeout(500);await page.screenshot({path:path.join(out,n+'.png')})}
 await page.goto('http://localhost:4268/')
 await page.locator('[data-profile-trigger]:visible').first().click()
 await shot('inspect')
 console.log((await page.locator('body').innerText()).slice(0,200))
 await page.waitForSelector('.desk-nick',{timeout:6000})
 await shot('preview')
 await page.locator('.desk-nick').click()
 await page.getByLabel('Имя',{exact:true}).fill('Дуфа фурящих')
 await shot('name-input')
 await page.getByText('Шрифт',{exact:true}).click()
 await page.getByLabel('Pacifico',{exact:true}).click()
 await shot('preview-font')
 const fontReport=await page.locator('.name-wheel button').evaluateAll(async buttons=>Promise.all(buttons.map(async b=>{
  const style=getComputedStyle(b.firstChild)
  const family=b.getAttribute('aria-label')
  const loaded=await document.fonts.load(style.fontWeight+' 24px "'+family+'"','Ёж Fox')
  return [family,style.fontFamily,loaded.length]
 })))
 console.log('fonts',fontReport.length)
 for(const [family,css,n] of fontReport)assert(css.includes(family)&&n>=2,[family,css,n].join(' '))
 await page.getByText('Эффект',{exact:true}).click()
 const items=page.locator('.name-wheel.effect button')
 for(const button of await items.all()){
   await button.evaluate(b=>b.click())
   await page.waitForTimeout(410)
   assert.equal(await button.getAttribute('aria-pressed'),'true',await button.getAttribute('aria-label'))
 }
 console.log('effects',await items.count())
 await page.getByLabel('Свечение',{exact:true}).evaluate(b=>b.click())
 await page.waitForTimeout(850)
 await page.locator('.portrait-save').click()
 await shot('glow')
 await page.locator('.desk-nick').click()
 
 await page.setViewportSize({width:1040,height:680})
 await page.locator('.portrait-tools').getByText('Украшение').click()
 assert.equal(await page.locator('.ornaments button').filter({hasText:/^(Искры|Корона|Облака|Луна|Сердца|Листья)$/}).count(),0)
 await page.locator('.ornaments button').nth(3).click()
 await shot('preview-ornament')
 await page.locator('.portrait-save').click()
 await page.waitForSelector('.desk-person .lp-ornament')
 await shot('preview-small')
 await page.locator('.desk-stat-head button').click()
 await page.waitForSelector('.settings-item')
 assert.equal(await page.locator('.settings-item').filter({hasText:/Профиль/}).count(),0)
 
 await page.locator('.settings-item').filter({hasText:'О приложении'}).click()
 await page.waitForSelector('[data-panel=about]')
 console.log(await page.locator('[data-panel=about]').innerText())
 await shot('version')
 assert.equal(await page.locator('[data-panel=about]').getByText('2.6.3',{exact:true}).count(),1)
 assert.deepEqual(errors,[])
 await page.close()
 }
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})

