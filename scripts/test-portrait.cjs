const {chromium}=require('playwright-core')
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const out=path.resolve('release-playback/2.6.3')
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
data.profile.createdAt=Date.UTC(2025,9,10)
data.profile.username='night'
data.profile.bio='Электроника и инди'
data.playlists=[{id:'p',name:'Вечер',trackIds:data.recentIds}]
async function run(){
 const browser=await chromium.launch({channel:'chrome'})
 try{
 for(const phone of [true]){
 const root=path.resolve(phone?'mobile/dist':'dist')
 const page=await browser.newPage({viewport:phone?{width:390,height:844}:{width:1210,height:800}})
 page.setDefaultTimeout(7500)
 const errors=[]
 page.on('pageerror',e=>{errors.push(e.message);console.log(e.message)})
 await page.route('**/*',route=>{
  const u=new URL(route.request().url()),file=path.resolve(root,'.'+(u.pathname==='/'?'/index.html':decodeURIComponent(u.pathname)))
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
   window.api=new Proxy({getData:async()=>data,setData:async d=>window.saved=d,getArtistPhoto:async()=>'',getSimilarArtists:async()=>({artists:[]}),getStorageInfo:async()=>({cache:{bytes:0}}),search:async()=>({results:[],errors:{}}),getCachedIds:async()=>[],trends:async()=>[],onToast:()=>()=>{},onTrayToggle:()=>()=>{},onBeforeExit:()=>()=>{}},{get:(o,k)=>o[k]??(async()=>undefined)})
  }
 },{data,phone})
 const shot=async n=>{await page.waitForTimeout(500);await page.screenshot({path:path.join(out,n+'.png')})}
 await page.goto('http://localhost:4268/')
 await page.waitForSelector('.home-v2')
 if(!phone){
  await page.locator('.listening-link').click()
  await page.waitForSelector('.ls-grid')
  await shot('desktop')
  await page.keyboard.press('Control+,')
  await page.locator('.settings-item').filter({hasText:'Статистика'}).click()
  await page.waitForSelector('.ls-grid')
  await page.locator('.settings-work .ls-pin').click()
  await page.locator('.settings-work .ls-row').filter({hasText:'Вечер'}).click()
  await page.locator('.settings-work .ls-pin').click()
  await shot('stats')
  await page.waitForFunction(()=>window.saved?.profile.pins?.includes('p'))
 }else{
  await shot('home')
  assert.equal(await page.locator('.recent-v2 .rounded-row').count(),4)
  assert(await page.locator('.phone-releases button').count())
  await page.locator('.phone-releases').scrollIntoViewIfNeeded()
  await shot('releases')
  await page.locator('[data-tab=settings]').click()
  await shot('settings')
  for(const [name,id] of [['Общее','general'],['Вид','appearance'],['Мини-плеер','mini'],['Плеер','player'],['Вкус','taste'],['Аудио','audio'],['Хранилище','storage']]){
    await page.locator('.settings-item').getByText(name,{exact:true}).first().click()
    await page.waitForSelector('.settings-work')
    if(id==='audio'){
      const sw=page.locator('.audio-panel [role=switch]').first()
      const old=await sw.getAttribute('aria-checked')
      await sw.click()
      await page.waitForSelector('.audio-panel [role=switch][aria-checked="'+(old!=='true')+'"]')
      assert.notEqual(await sw.getAttribute('aria-checked'),old)
    }
    if(id==='audio')await page.locator('.settings-work').evaluate(el=>el.scrollTop=0)
    if(id==='storage'){
      await page.locator('.storage-panel header button').click()
      await page.waitForSelector('.storage-line small')
    }
    await shot(id)
    if(id==='appearance'){
      await page.locator('details.ph-group').last().scrollIntoViewIfNeeded()
      await shot('panels')
    }
    await page.locator('.studio-back').click()
  }
  assert.equal(await page.locator('.settings-item').filter({hasText:/профиль/i}).count(),0)
  await page.locator('.settings-person button').first().click()
  await shot('portrait')
  await page.locator('.portrait-save').click()
  await page.locator('.portrait-align button').nth(1).click()
  await shot('editing')
  await page.locator('.portrait-name h1 button').click()
  await page.getByLabel('Имя',{exact:true}).fill('Дуфа фурящих')
  await page.getByText('Шрифт',{exact:true}).click()
  await page.getByLabel('Pacifico',{exact:true}).click()
  await shot('fonts')
  assert.match(await page.locator('.name-wheel [aria-pressed=true] span').evaluate(e=>getComputedStyle(e).fontFamily),/Pacifico/)
  await page.getByText('Цвет',{exact:true}).click()
  await page.getByLabel('#ff7614',{exact:true}).click()
  await shot('ink')
  await page.getByText('Готово',{exact:true}).click()
  await page.locator('.portrait-avatar').click()
  await page.locator('.portrait-choices input[type=file]').setInputFiles(path.join(out,'home.png'))
  await page.waitForSelector('.crop-circle')
  await page.getByLabel('Масштаб').fill('1.2')
  await shot('crop')
  await page.locator('.crop-screen').getByText('Готово').click()
  await page.waitForSelector('.portrait-sky img')
  await page.getByText('Украшение',{exact:true}).click()
  await page.locator('.ornaments button').nth(1).click()
  await page.waitForSelector('.portrait-stage>.portrait-avatar .lp-ornament')
  await shot('ornaments')
  await page.locator('.ornaments').evaluate(el=>el.scrollTop=650)
  assert.equal(await page.locator('.portrait').evaluate(el=>el.scrollTop),0)
  await page.getByText('Готово',{exact:true}).click()
  await page.setViewportSize({width:340,height:740})
  await page.locator('.portrait-align button').last().click()
  await page.waitForTimeout(600)
  const pos=await page.locator('.portrait-avatar').boundingBox()
  assert(pos.x>190)
  await page.locator('.portrait-align button').nth(1).click()
  await page.setViewportSize({width:390,height:844})
  await page.locator('.portrait-save').click()
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('lotus.library')).profile.alignment==='center')
  await page.reload()
  await page.waitForSelector('.home-v2')
  await page.locator('[data-tab=settings]').click()
  await page.locator('.settings-person button').first().click()
  await page.waitForSelector('.portrait-avatar .lp-ornament')
  assert.equal(await page.locator('.portrait-name h1 button').innerText(),'Дуфа фурящих')
  await page.waitForSelector('.portrait-sky img')
  await page.locator('.profile-lists').scrollIntoViewIfNeeded()
  await shot('profile-library')
  await page.locator('.profile-lists button').first().click()
  await page.waitForSelector('.profile-back')
  await page.locator('.profile-back').click()
  await page.getByText('Статистика',{exact:true}).first().click()
  await page.waitForSelector('.ls-grid')
  await shot('mobile-stats')
  await page.evaluate(tracks=>{
    window.api.search=async()=>({results:tracks.map((t,i)=>({...t,source:["soundcloud","youtube","yandex","itunes"][i%4]})),errors:{}})
    window.api.getSimilarArtists=async()=>({artists:[]})
    window.api.getArtistPhoto=async()=>''
  },data.tracks)
  await page.locator('[data-tab=search]').click()
  await shot('search-start')
  await page.locator('.ph-search input').first().fill('North Sea')
  await page.waitForSelector('.ph-discovered')
  await page.locator('.ph-discovered .artist-actions button').last().click()
  await page.waitForSelector('.ph-discovered .artist-actions button:last-child[aria-pressed=true]')
  await page.evaluate(()=>{document.documentElement.style.setProperty('--cutout-top','52px');document.querySelector('.ph-search').scrollTop=0})
  await shot('mobile-search')
  await page.setViewportSize({width:340,height:740})
  await shot('narrow')
  const box=await page.locator('.ph-line').first().boundingBox()
  assert((await page.locator('.ph-filters').boundingBox()).y>=box.y+box.height)
  await page.locator('[data-tab=library]').click()
  await page.locator('.lotus-lib-switch').getByText('Исполнители').click()
  await page.waitForSelector('.saved-artist')
  await page.locator('.saved-artist button[title="North Sea"]').click()
  await page.locator('.spot').getByRole('button',{name:'Слушать'}).waitFor()
  await shot('mobile-artist')
 }
 assert.deepEqual(errors,[])
 await page.close()
 }
 }finally{await browser.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1})
