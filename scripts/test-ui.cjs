const fs=require('node:fs');
global.window=Object.assign(new EventTarget(),{api:{},matchMedia:()=>Object.assign(new EventTarget(),{matches:false})});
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
assert.equal(data.settings.orbStyle,'metaballs');
assert.equal(data.settings.coverStyle,'square');
assert.equal(data.settings.deck,'normal');
function component(file,props,state=[]){
  const code=buildSync({entryPoints:['src/'+file+'.tsx'],bundle:true,format:'cjs',platform:'node',packages:'external',jsx:'automatic',write:false,define:{'import.meta.env.LOTUS_DESKTOP':'true'},loader:{'.css':'empty','.svg':'dataurl','.png':'dataurl'}}).outputFiles[0].text;
  let i=0;
  const mod=evaluate(code,{...React,useState:v=>React.useState(file==='views/StatisticsView'?v===14?state[0]:v:i<state.length?state[i++]:v)});
  return render(React.createElement(mod[file.split('/').pop()],props));
}
const dock=component('components/MiniPlayer',{player:{current:track,queue:[track],progress:.3,volume:.5,index:0,currentTime:54},settings:{...data.settings,miniWidth:87,miniButtons:{sleep:false,queue:true}}});
assert(dock.includes('87%')&&!dock.includes('Таймер сна')&&dock.includes('Сейчас играет'));
assert(dock.includes('volume-wake') && dock.includes('aria-valuetext="50%"'));
const bitsNav=component('components/Sidebar',{view:'stats',profile:data.profile});
for (const name of ['house','play','search','library-big','chart-column','settings']) {
  assert(bitsNav.includes('data-lucide="'+name+'"'), 'Missing navigation icon '+name);
}
assert(dock.includes('data-lucide="play"') && dock.includes('data-lucide="skip-forward"'));
assert.equal((bitsNav.match(/aria-current="page"/g)||[]).length,1);
assert.equal((bitsNav.match(/<button/g)||[]).length,9); // Logo, seven rail buttons and the full profile action
assert(bitsNav.includes('popover="auto"') && bitsNav.includes('lp-open-profile'));
for(const [miniLayout,mode] of [['classic','line'],['capsule','ring'],['island','fill'],['vinyl','ring']]){
  const html=component('components/MiniPlayer',{
    player:{current:track,repeat:'one',progress:.25,volume:.5,sleepMode:'off'},
    settings:{...data.settings,miniLayout,miniWidth:45,miniHeight:80,miniBlur:false,miniModes:[mode],miniButtons:{sleep:false}}
  });
  assert(html.includes('data-lucide="repeat-1"'), 'Repeat-one icon missing in '+miniLayout);
  assert(html.includes('data-layout="'+miniLayout+'"') && html.includes('width:45%'));
  assert(html.includes('bits-seek bits-'+mode) && html.includes('aria-valuenow="25"'));
  assert(!html.includes('Таймер сна') && html.includes('volume-wake'));
}
const glassDock=component('components/MiniPlayer',{
  player:{current:track,queue:[track],progress:.25,volume:.5,sleepMode:'off'},
  settings:{...data.settings,miniBlur:true,miniFill:'blur',surfaceBlur:14}
});
assert(glassDock.includes('mini-backdrop') && !glassDock.includes('data-glass-stage'));
assert(glassDock.includes('blur(14px) saturate(160%)') && glassDock.includes('translateZ(0)'));
const muted=component('components/MiniPlayer',{player:{current:track,queue:[track],progress:.3,volume:.5,muted:true,index:0,currentTime:54},settings:{...data.settings,wakeBars:18,wakeColor:'#12ab34'}});
assert.equal(muted.match(/class="wake-slider__bar"/g)?.length,18);
assert(muted.includes('aria-valuetext="0%"') && muted.includes('--ws-fill:#12ab34'));
const orb=component('press/Studio',{tab:'orb',data,change:()=>{}});
assert(orb.includes('aria-pressed="true">Meta Balls</button>'));
const orbit=component('press/Studio',{tab:'orb',data:{...data,settings:{...data.settings,orbStyle:'torus'}},change:()=>{}});
assert(orbit.includes('aria-pressed="false">Meta Balls</button>'));
const search=component('components/SearchOverlay',{open:true,query:'',source:'all',likedIds:[]});
assert(search.includes('iTunes (Apple Music)'));
assert(component('components/SourceBadge',{source:'youtube',compact:true}).includes('data:image/svg+xml'));
assert(!component('components/SearchOverlay',{open:true,query:'',source:'all',likedIds:[],hiddenSources:['itunes']}).includes('iTunes (Apple Music)'));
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
for(const [category,sub,text] of [['taste','view','Оттенки вкуса'],['general','view','Язык'],['hotkeys','view','Назад на 5 секунд'],['overlay','view','Положение на экране'],['tone','view','Темп трека'],['karaoke','view','Размытие соседних строк'],['mini','view','Винил'],['mini','view','Вокруг обложки'],['mini','view','Закруглённый'],['appearance','view','Плотность списка'],['stats','view','14 дней'],['proxy','view','SOCKS5'],['player','view','Под обложку'],['player','view','Пластинка']]){
  const html=component('views/SettingsView',{data,settings:data.settings,storageInfo:{}},[category,sub]);
  assert(html.includes(text)&&html.includes('Разработчик'),text);
  if(category==='general')assert(!html.includes('dt-keys'))
}
const profile=component('views/ProfileView',{data});
for(const label of ['Баннер','Фото профиля','desk-nick','Статистика','Разработчик'])assert(profile.includes(label),label);
console.log('SSR OK: search, library and filters, four layouts and legacy migration, customization, statistics, developer badge');
const {dayKey}=evaluate(transformSync(fs.readFileSync('src/listening.ts','utf8'),{loader:'ts',format:'cjs'}).code);
Object.assign(data.stats,{totalPlays:13,secondsListened:3660,trackPlays:{[track.id]:13},artistSeconds:{Artist:3660},dailyPlays:{[dayKey()]:13}});
for(const period of [7,14,30]){
  const stats=component('views/StatisticsView',{data},[period]);
  assert(stats.includes('QA Song')&&stats.includes('1 ч 1 мин')&&stats.includes('13 за период'));
  assert.equal(stats.match(/aria-pressed=/g).length,period+3);
}
assert(component('views/SettingsView',{data,settings:data.settings,storageInfo:{}},['about','view']).includes(require('../package.json').version));
const home=component('views/HomeView',{data,waveTags:{vibe:'flow',language:'any'}});
assert(home.includes('QA Song')&&home.includes('<canvas'));
const player={current:track,queue:[track,{...track,id:'2',title:'Second'}],progress:.2,volume:.6,index:0,currentTime:36,duration:180,isPlaying:true};
const full=component('components/FullPlayer',{player,settings:data.settings,liked:true,likedIds:data.likedIds});
assert(full.includes('QA Song')&&full.includes('Second')&&full.includes('spectrum')&&full.includes('<canvas'));
console.log('SSR OK: version, home, full player and queue, 7/14/30-day stats');

const studioSettings={...data.settings,miniModes:['fill','line','ring']};
const studioPanel=initialCategory=>component('views/SettingsView',{
  initialCategory,data:{...data,settings:studioSettings},settings:studioSettings,storageInfo:{}
});
const mix=studioPanel('tone');
assert.equal((mix.match(/aria-orientation="vertical"/g)||[]).length,10);
assert(mix.includes('min="0.5"')&&mix.includes('max="2"')&&mix.includes('step="0.01"'));
const model=studioPanel('mini');
assert(model.includes('bits-ring')&&model.includes('bits-line')&&model.includes('bits-bench'));
assert.equal((model.match(/aria-label="Скрыть · /g)||[]).length,15);
const scene=component('components/FullPlayer',{player,settings:studioSettings,likedIds:[],studio:{active:false,light:false,color:'#888888'}});
assert(scene.includes('bits-scene')&&scene.includes('bits-time')&&!scene.includes('inline-lyrics')&&scene.includes('Second')&&scene.includes('data-side="left"')&&scene.includes('data-deck="big"'));
assert(!full.includes('bits-scene')&&!full.includes('bits-time'));
console.log('SSR OK: desktop studio, 10 bands, tempo, mini preview, player controls');

assert(bitsNav.includes('data-gooey-index="6"') && bitsNav.includes('lotus-goo'));
for (const tab of ['player','karaoke']) {
  const panel=studioPanel(tab);
  assert(!panel.includes('bits-jump')&&!panel.includes('bits-composition'));
  assert(panel.includes('data-proof="'+tab+'"')&&panel.includes('lotus-dots'));
  assert(panel.includes('proof-times')&&panel.includes('proof-keys'));
  if(tab==='karaoke')assert(panel.includes('role="radiogroup"')&&panel.includes('proof-lyrics'));
}
assert(!scene.includes('data-glass-stage')&&!scene.includes('data-glass')&&scene.includes('role="group"')&&scene.includes('transport-v2'));
assert(model.includes('bits-toggle')&&model.includes('role="switch"'));
const alerts=component('components/ToastStack',{toasts:[{id:1,text:'Ошибка',type:'error'},{id:2,text:'Сохранено',type:'success'}]});
assert.equal((alerts.match(/Закрыть уведомление/g)||[]).length,2);
assert.equal((alerts.match(/toast-sheet/g)||[]).length,2);
assert(alerts.includes('Ошибка')&&alerts.includes('Сохранено'));
console.log('SSR OK: React Bits navigation, glass, previews, radio group, switches and toast dismissal');


