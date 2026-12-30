// Motion subscribes to window resize and media changes when a browser is present.
global.window=Object.assign(new EventTarget(),{matchMedia:()=>Object.assign(new EventTarget(),{matches:false})});
const fs=require('node:fs');
const React=require('react');
const assert=require('node:assert/strict');
const render=require('react-dom/server').renderToStaticMarkup;
const {buildSync,transformSync}=require('esbuild');

function evaluate(code,react=React) {
  const m={exports:{}};
  new Function('module','exports','require',code)(m,m.exports,key=>key==='react'?react:require('./require-renderer.cjs')(key));
  return m.exports;
}
const source=fs.readFileSync('electron/services/store.ts','utf8');
const defaults=source.slice(source.indexOf('export const defaultSettings'),source.indexOf('interface LegacyAccount'));
const data=evaluate(transformSync(defaults+'\nexport default defaultData',{loader:'ts',format:'cjs'}).code).default;
const track={id:'ya:1',title:'QA Song',artist:'Artist',album:'Album',duration:180,source:'yandex',artwork:'',addedAt:1};
Object.assign(data,{tracks:[track],likedIds:[track.id],recentTracks:[track],playlists:[{id:'p',name:'QA List',trackIds:[track.id]}]});
data.profile.role='developer';
function component(file,props,state=[]){
  const code=buildSync({define:{'import.meta.env.LOTUS_DESKTOP':'true'},entryPoints:['src/'+file+'.tsx'],bundle:true,format:'cjs',platform:'node',packages:'external',jsx:'automatic',write:false,loader:{'.svg':'dataurl','.png':'dataurl'}}).outputFiles[0].text;
  let i=0;
  const mod=evaluate(code,{...React,useState:v=>React.useState(file==='views/StatisticsView'?(v===14?state[0]:v):i<state.length?state[i++]:v)});
  return render(React.createElement(mod[file.split('/').pop()],props));
}
const dock=component('components/MiniPlayer',{player:{current:track,queue:[track],progress:.3,volume:.5,index:0,currentTime:54},settings:{...data.settings,miniWidth:87,miniButtons:{sleep:false,queue:true}}});
assert(dock.includes('87%')&&!dock.includes('Таймер сна')&&dock.includes('Сейчас играет'));
const search=component('components/SearchOverlay',{open:true,query:'',source:'all',likedIds:[]});
assert(search.includes('iTunes (Apple Music)'));
const badge=component('components/SourceBadge',{source:'itunes',compact:true});
assert(badge.includes('data:image/svg+xml')&&badge.includes('Apple Music'));
assert(search.includes('Что включить?')&&search.includes('island-bar')&&!search.includes('bg-black/45'));
for(const [state,text] of [[[0],'QA List'],[[1,'likes'],'Слушать'],[[2],'Album'],[[3],'Artist'],[[1,'p'],'QA Song']]){
  assert(component('views/LibraryView',{data},[false,false,...state]).includes(text),text);
}
for(const miniLayout of ['classic','island','vinyl','studio','capsule']){
  const html=component('components/MiniPlayer',{player:{current:track,queue:[track],progress:.2,volume:.6,index:0,currentTime:36},settings:{...data.settings,miniLayout},eq:{preset:'flat'}});
  assert(html.includes('data-layout="'+(miniLayout==='studio'?'classic':miniLayout)+'"'));
  assert(!html.includes('<canvas') && html.includes('bits-seek') && html.includes('mini-backdrop'));
}
for(const [category,sub,text] of [['taste','view','Оттенки вкуса'],['profile','view','Фото и фон'],['profile','view','Мои комплекты'],['general','view','Язык интерфейса'],['hotkeys','view','Вернуть стандартные сочетания'],['tone','view','Темп трека'],['karaoke','view','Размытие соседних строк'],['mini','view','Винил'],['mini','view','Вокруг обложки'],['mini','view','Закруглённый'],['appearance','view','Плотность списка'],['stats','view','14 дней'],['proxy','view','SOCKS5'],['player','view','Под обложку'],['player','view','Пластинка']]){
  const html=component('views/SettingsView',{data,settings:data.settings,storageInfo:{}},[category,sub]);
  assert(html.includes(text)&&html.includes('Разработчик'),text);
  if (['appearance','player','karaoke','mini'].includes(category)) {
    assert(html.includes('lotus-dots'), 'DotGrid missing on ' + category);
  }
}
console.log('SSR OK: search, library and filters, four layouts and legacy migration, customization, statistics, developer badge');
const {dayKey}=evaluate(transformSync(fs.readFileSync('src/listening.ts','utf8'),{loader:'ts',format:'cjs'}).code);
Object.assign(data.stats,{totalPlays:13,secondsListened:3660,trackPlays:{[track.id]:13},artistSeconds:{Artist:3660},dailyPlays:{[dayKey()]:13}});
for(const period of [7,14,30]){
  const stats=component('views/StatisticsView',{data},[period]);
  assert(stats.includes('Закреплённые плейлисты')&&stats.includes('ls-chip'));
  assert(stats.includes('QA Song')&&stats.includes('1 ч 1 мин')&&stats.includes('13 за период'));
  assert.equal(stats.match(/aria-pressed=/g).length,period+3);
}
assert(component('views/SettingsView',{data,settings:data.settings,storageInfo:{}},['about','view']).includes(require('../package.json').version));
const home=component('views/HomeView',{data,waveTags:{vibe:'flow',language:'any'}});
assert.equal(home.match(/class="case-play"/g)?.length,5);assert(home.includes('print-film'));assert(home.includes('QA Song')&&home.includes('<canvas'));
const player={current:track,queue:[track,{...track,id:'2',title:'Second'}],progress:.2,volume:.6,index:0,currentTime:36,duration:180,isPlaying:true};
const full=component('components/FullPlayer',{player,settings:data.settings,liked:true,likedIds:data.likedIds});
assert(full.includes('matrix'));assert(full.includes('QA Song')&&full.includes('Second')&&full.includes('spectrum')&&full.includes('<canvas'));
console.log('SSR OK: version, home, full player and queue, 7/14/30-day stats');

assert.equal(data.settings.accentColor,'#FFFFFF');
assert(!home.includes('print-switch')&&!home.includes('print-photo')&&!home.includes('<form'));
assert(home.includes('В чартах')&&home.includes('data-artist="Artist"'));
const studio=(tab,coverStyle)=>component('press/Studio',{tab,data:{...data,settings:{...data.settings,coverStyle,decals:[{src:'sticker.gif',x:10,y:15,size:25,angle:0}]}}});
for(const miniLayout of ['classic','island','vinyl','studio','capsule']){
  const settings={...data.settings,miniLayout,coverStyle:'cassette',miniRound:miniLayout==='island'};
  const mini=component('components/MiniPlayer',{player,settings,eq:{preset:'flat'}});
  const preview=component('components/DeskPreview',{data:{...data,settings},tab:'mini'});
  assert(!mini.includes('lotus-tape')&&!preview.includes('lotus-tape'),miniLayout);
  assert(mini.includes('data-layout="'+(miniLayout==='studio'?'classic':miniLayout)+'"')&&mini.includes('data-round="'+settings.miniRound+'"'));
  assert(component('components/FullPlayer',{player,settings,liked:true,likedIds:data.likedIds}).includes('lotus-tape'));
}
for(const surfaceStyle of ['solid','glass','material']){
  const settings={...data.settings,surfaceStyle};
  const ui=component('views/SettingsView',{data:{...data,settings},settings,storageInfo:{}},['appearance','view']);
  assert(!ui.includes('surface-list')&&!ui.includes('Карточки и поверхности'));
}
console.log('Retired surfaces and independent mini covers OK');
assert(studio('cover','case').includes('sticker.gif'));
assert(!studio('cover','square').includes('Скорость вращения'));
assert(studio('cover','vinyl').includes('Скорость вращения'));
assert(studio('orb').includes('Бабочка')&&studio('orb').includes('Ромб'));
assert(studio('find').includes('Непрозрачность'));
console.log('United OK: studio, mix art, charts, artist links');

assert(studio('cover','square').includes('Паспарту'));
assert(studio('find').includes('Терминал')&&studio('find').includes('Список результатов'));
assert(component('views/ProfileView',{data}).includes('Разработчик'));
assert(!component('views/ProfileView',{data:{...data,profile:{...data.profile,role:'user'}}}).includes('Разработчик'));
const many=Array.from({length:2000},(_,i)=>({...track,id:'test'+i}));
const large=component('views/LibraryView',{data:{...data,tracks:many}});
assert.equal((large.match(/track-enter lift/g)||[]).length,60);
console.log('Studio and role checks OK; 2000 tracks -> 60 initial rows');

for (const tab of ['cover', 'orb', 'find']) {
  assert(studio(tab).includes('lotus-dots'), 'DotGrid missing on ' + tab);
}
const picker=component('components/PlaylistModal',{mode:'add',playlists:data.playlists});
assert(picker.includes('role="listbox"') && picker.includes('QA List'));
const orb=studio('orb');
assert(orb.includes('LOTUS!')&&orb.includes('Часы')&&orb.includes('multiple=""'));
assert(!component('views/ProfileView',{data}).includes('Личные данные'));
const englishData={...data,settings:{...data.settings,language:'en',waveText:'HELLO!',searchRadius:32,resultRadius:11}};
const tabHtml=tab=>component('press/Studio',{tab,data:englishData});
assert(tabHtml('orb').includes('HELLO!')&&tabHtml('orb').includes('Clock'));
const findHtml=tabHtml('find');
assert(findHtml.includes('Search bar')&&findHtml.includes('Results list')&&findHtml.includes('value="32"')&&findHtml.includes('value="11"'));
const generalEn=component('views/SettingsView',{data:englishData,settings:englishData.settings,storageInfo:{}},['general','view']);
for(const label of ['Hotkeys','Launch at startup','Minimize to tray','Resource saving','Search settings'])assert(generalEn.includes(label),label);
assert(!generalEn.includes('Горячие клавиши'));
const keysHtml=component('views/SettingsView',{data,settings:data.settings,storageInfo:{}},['hotkeys','view']);
assert(keysHtml.includes('dt-keys') && keysHtml.includes('dt-reset') && keysHtml.includes('Показать / скрыть оверлей'));
assert(component('views/SettingsView',{data,settings:data.settings,storageInfo:{}},['taste','view']).includes('taste-console'));
console.log('Sphere, profile, radii, mixer and English controls OK');

