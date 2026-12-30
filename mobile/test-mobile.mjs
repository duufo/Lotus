import {buildSync} from 'esbuild';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
// Use one React instance for shared renderer components, motion and icons.
import renderer from '../scripts/require-renderer.cjs';
const React=renderer('react'), {renderToStaticMarkup}=renderer('react-dom/server');
const req=createRequire(import.meta.url);
function bundle(file,initial=[],mock={}){
 const code=buildSync({entryPoints:[file],platform:'node',bundle:true,format:'cjs',packages:'external',
   jsx:'automatic',write:false,define:{'import.meta.env':'{}'},loader:{'.css':'empty','.svg':'dataurl','.png':'dataurl'}}).outputFiles[0].text;
 let i=0;
 const mod={exports:{}};
 const react={...React,useState:value=>React.useState(i<initial.length?initial[i++]:value)};
 new Function('module','exports','require',code)(mod,mod.exports,key=>key==='react'?react:mock[key]??renderer(key));
 return mod.exports;
}
const {defaultData:data}=bundle('generated/defaults.ts');
assert.equal(data.profile.role,'user');
const page=(name,props,state=[])=>renderToStaticMarkup(React.createElement(bundle('../src/mobile/'+name+'.tsx',state)[name],props));
assert(page('PhoneNav',{view:'settings',profile:data.profile}).includes('aria-label="Профиль"'));
const nav=page('PhoneNav',{view:'home'});
assert.equal(nav.match(/<button/g).length,4);
for(const name of ['house','library-big','search','settings'])assert(nav.includes('data-lucide="'+name+'"'),name);
globalThis.window=Object.assign(new EventTarget(),{lotusNative:{}});
const profile={data,settings:data.settings,storageInfo:{cache:{bytes:0}}};
const settings=(id,detail=true)=>renderToStaticMarkup(React.createElement(bundle('../src/views/SettingsView.tsx',[id,detail]).SettingsView,profile));
const menu=settings('general',false);
const artCatalog=req('../src/profile/collectibles.json');
const decorated={...data.profile,look:{ornament:artCatalog.find(x=>x.kind==='ornament').id,frame:artCatalog.find(x=>x.kind==='frame').id}};
assert(page('PhoneNav',{view:'settings',profile:decorated}).includes('lp-ornament'));
assert(page('PhoneProfile',{...profile,data:{...data,profile:decorated}}).includes('lp-frame'));
assert(menu.includes('Интерфейс')&&menu.includes('Вкус')&&!menu.includes('Редактировать профиль'));
for(const [id,title] of [['appearance','AMOLED'],['interface','Свайпы в плеере'],['audio','Сведение треков'],['player','Стиль плеера'],['proxy','SOCKS5'],['general','Медиатека'],['tone','Темп трека'],['stats','Закреплённые плейлисты']]){
 const html=settings(id); assert(html.includes(title),id+' missing '+title);
 assert(!html.includes('Карточки и поверхности')&&!html.includes('Цвет фона интерфейса'));
}
assert(!settings('audio').includes('Источники звука'))
const sheet=page('PhoneSearch',{query:'',source:'yandex'},[true]);
for(const name of ['SoundCloud','YouTube Music','Spotify','Яндекс Музыка','Apple Music','Альбомы','Артисты'])assert(sheet.includes(name));
const current={id:'local:1',artist:'Artist',title:'Title',duration:120,source:'local',artwork:''};
const player={current,queue:[current],progress:.5,currentTime:60,index:0,repeat:'off'};
const props={player,settings:data.settings};
assert(page('PhonePlayer',props).includes('ph-mini'));
assert(page('PhonePlayer',{...props,player:{...player,loading:true}}).includes('aria-busy="true"'));
assert(!page('PhonePlayer',{...props,settings:{...data.settings,phoneShowArtist:false}}).includes('ph-portrait'));
assert(page('PhonePlayer',{...props,player:{...player,current:{...current,artistPhoto:'https://example.org/face.jpg'}}}).includes('https://example.org/face.jpg'));
const preview=page('PlayerStudio',{settings:data.settings,track:current});
for(const label of ['Минимал','Постер','Поток','Чистый','Материал','Обложка','Стиль плеера','Вид','Ползунок','Управление','Title'])assert(preview.includes(label),label);
assert(!preview.includes('Внешний вид')&&!preview.includes('Воспроизведение'));
assert.equal(preview.match(/class="sim-player"/g)?.length,6);
assert(settings('general').includes('Прозрачность'));
const edge={...data.settings,phoneCover:'edge',phoneStyle:'compact',phonePlates:'glass'};
assert(!page('PlayerStudio',{settings:edge}).includes('Форма'));
const full=page('PhonePlayer',{...props,settings:edge},['art']);
assert(full.includes('data-cover="edge"')&&full.includes('data-plates="glass"'));
const longQueue=page('PhonePlayer',{...props,player:{...player,queue:Array(2000).fill(current)}},['queue']);
assert.equal(longQueue.match(/class="ph-item"/g).length,36);
const ring=page('PhonePlayer',{...props,settings:{...data.settings,miniModes:['ring']}});
assert(ring.includes('data-ring="true"')&&!ring.includes('<em')&&!ring.includes('<i style="width:50%'));
assert(ring.includes('pathLength="100"')&&ring.includes('rx="13.5"')&&ring.includes('ph-portrait'));
assert(page('PhonePlayer',{...props,settings:{...data.settings,miniModes:['ring'],miniRound:true}}).includes('rx="21.5"'));
const fill=page('PhonePlayer',{...props,settings:{...data.settings,miniModes:['line','fill']}});
assert(fill.includes('<em style="width:50%')&&fill.includes('<i style="width:50%'));
const lyrics=bundle('../src/components/LyricsModal.tsx').parseLrc('[00:01]a\n[00:30]b\n[01:00]c\n[01:00]c');
assert.equal(lyrics.length,3);
assert(page('PhonePlayer',props,['lyrics']).includes('ph-lyrics'));
const renderLyrics=(synced,plain='')=>page('PhoneLyrics',{...props,track:current,idle:true},[{synced,plain}]);
assert.equal(renderLyrics('[00:01]a\n[00:30]b\n[01:00]c\n[01:00]c').match(/data-row=/g).length,3);
const plainLyrics=renderLyrics('','Обычный текст');
assert(plainLyrics.includes('class="blur-text"'));
assert.equal(plainLyrics.replace(/<[^>]+>/g,''),'Обычный текст');
assert(renderLyrics('').includes('Текст пока недоступен'));
await import('./test-lyrics.mjs');
assert(page('PhonePlayer',props,['queue']).includes('ph-queue'));
console.log('Phone UI, profile, settings, sheets, LRC, cover fallback and queue OK');
let calls=0;
const cap={registerPlugin:()=>({request:opts=>cap.CapacitorHttp.request(opts)}),CapacitorHttp:{async request({url}){
 calls++;
 if(url==='https://m.soundcloud.com/')return {status:200,data:JSON.stringify({client_id:'a'.repeat(32)})};
 if(url.startsWith('https://api-v2.soundcloud.com/'))assert.equal(new URL(url).searchParams.get('client_id'),'a'.repeat(32));
 const song={id:7,title:'Title',user:{username:'Artist'},duration:120000,media:{transcodings:[{format:{protocol:'hls'},url:'https://api-v2.soundcloud.com/hls'}]}};
 if(url.includes('search/tracks'))return {status:200,data:{collection:[song]}};
 if(url.includes('tracks/7'))return {status:200,data:song};
 if(url.includes('/hls'))return {status:200,data:{url:'https://example.org/track.m3u8'}};
 if(url.includes('/resolve'))return {status:200,data:{title:'Set',tracks:[song]}};
 if(url.includes('itunes.apple.com'))return {status:200,data:{results:[{trackId:7,artistName:'Artist',trackName:'Title',trackTimeMillis:120000}]}};
 throw Error('unexpected URL '+url);
}}};
globalThis.window.Capacitor={nativePromise:(id,method,opts)=>cap.CapacitorHttp.request(opts)};
const catalog=bundle('catalog.ts',[],{'@capacitor/core':cap});
catalog.configureCatalog({});
const apple=await catalog.search('Title','itunes');
assert.equal(apple.results[0].source,'itunes');

const selected=(await catalog.search('Title','soundcloud')).results[0];
const [a,b]=await Promise.all([catalog.resolve(selected),catalog.resolve(selected)]);
assert.equal(a.url,b.url);assert.equal(calls,5);assert(a.hls);
for(const source of ['itunes','youtube','spotify','yandex']){
 const resolved=await catalog.resolve({...apple.results[0],source,id:source+':1',duration:120});
 assert.equal(resolved.url,a.url);
 assert.match(resolved.via,/SoundCloud/);
}
const ya={...apple.results[0],source:'yandex'};
assert.equal((await catalog.resolve({...ya,id:'ya:missing',duration:1})).url,a.url);
assert.equal((await catalog.resolve({...ya,id:'ya:collab',artist:'Artist, Guest',duration:121})).url,a.url);
await assert.rejects(catalog.resolve({...ya,id:'ya:wrong',artist:'Artist, Guest',duration:138}));
await assert.rejects(catalog.resolve({...apple.results[0],artist:'Other Artist'}),/недоступна на проверенных/);
// A slow first service must not prevent a verified fallback from starting.
const normalRequest=cap.CapacitorHttp.request;
let release;
cap.CapacitorHttp.request=opts=>opts.url==='https://music.youtube.com/'?new Promise(done=>{release=done}):normalRequest(opts);
try{
 const track={...ya,id:'ya:slow',duration:120};
 const result=await Promise.race([catalog.resolve(track,'high',false,'youtube'),new Promise((_,fail)=>setTimeout(()=>fail(Error('fallback timeout')),2000))]);
 assert.equal(result.url,a.url);
}finally{
 release?.({status:503,data:''});
 cap.CapacitorHttp.request=normalRequest;
}
const list=await catalog.importLink('https://soundcloud.com/artist/sets/test',()=>{});
assert.equal(list.tracks[0].id,'sc:7');
await assert.rejects(catalog.importLink('https://example.org/bad',()=>{}));
console.log('Catalog fixtures, exact matching, HLS, import and request coalescing OK');

for(const avatarShape of ['circle','squircle']){
 const html=page('PhoneProfile',{...profile,data:{...data,profile:{...data.profile,avatarShape}}});
 // Legacy shapes migrate to the current circular avatar.
 assert.match(html,/avatar-frame[^>]*>\s*<span[^>]+rounded-full/);
}

const firstRequest=calls;
const filtered=await catalog.search('Title','all',['itunes']);
assert.equal(calls,firstRequest+1);
assert.deepEqual(filtered.results.map(t=>t.source),['itunes']);
const originalRequest=cap.CapacitorHttp.request;
let probeOK=true;
const clients=[];
cap.CapacitorHttp.request=async opts=>{
 if(opts.url==='https://music.youtube.com/')return {status:200,data:'{"VISITOR_DATA":"test-visitor"}'};
 if(opts.url.includes('/youtubei/v1/player')){
  const {videoId,context}=JSON.parse(opts.data);
  clients.push(context.client.clientName);
  assert.equal(context.client.visitorData,'test-visitor');
  assert.equal(opts.headers['user-agent'],context.client.userAgent);
  if(context.client.clientName==='IOS')return {status:403,data:''};
  return {status:200,data:{playabilityStatus:{status:'OK'},videoDetails:{videoId},
   streamingData:{adaptiveFormats:[{mimeType:'audio/mp4',url:'https://test.googlevideo.com/audio'}]}}};
 }
 if(opts.probe)return {status:probeOK?206:403,playable:probeOK};
 return originalRequest(opts);
};
const yt={...apple.results[0],source:'youtube',id:'yt:ABCDEFGHIJK',duration:120};
const direct=await catalog.resolve(yt);
assert.equal(direct.via,'YouTube Music');
assert.deepEqual(clients,['IOS','ANDROID']);
assert.equal(direct.headers['X-Goog-Visitor-Id'],'test-visitor');
assert.equal((await catalog.resolve(yt,'high',false,'soundcloud',true)).url,a.url);
probeOK=false;
assert.equal((await catalog.resolve({...yt,id:'yt:12345678901'})).url,a.url);
console.log('YouTube client, CDN refusal and playback fallback OK');
const visited=[];
cap.CapacitorHttp.request=async opts=>{visited.push(opts.url);throw Error('Network failed')};
const blocked=await catalog.search('Title','spotify');
assert.equal(blocked.results.length,0);
assert(visited.length===1&&visited[0].startsWith('https://open.spotify.com/'));
const routes=[];
const modes=[];
globalThis.window.Capacitor={nativePromise:async(id,method,opts)=>{
 if(method==='route'){routes.push(opts);return}
 modes.push(opts.mode);return {status:200,data:'ok'};
}};
const net=bundle('http.ts');
await net.applyRoute({mode:'system'});
assert.equal(await (await net.nativeFetch('https://api-v2.soundcloud.com/test')).text(),'ok');
assert.deepEqual(modes,[undefined]);
await net.applyRoute({mode:'socks5',host:'localhost',port:1234});
assert.deepEqual(routes.map(x=>x.mode),['system','socks5']);
console.log('System and manual network routes OK');
