// No WebView, external APIs or user profile required.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {buildSync,transformSync} = require('esbuild');
const read = f => fs.readFileSync(f,'utf8');
const mod = {exports:{}};
new Function('module','exports',buildSync({entryPoints:['src/tauriBridge.ts'],bundle:true,format:'cjs',write:false}).outputFiles[0].text)(mod,mod.exports);
const {installTauriBridge} = mod.exports;
const tick = () => new Promise(resolve=>setImmediate(resolve));

async function test(){
  const electron={api:{existing:true},__TAURI_INTERNALS__:{}};
  const phone={lotusNative:{},__TAURI_INTERNALS__:{}};
  installTauriBridge(electron);
  installTauriBridge(phone);
  assert.deepEqual(electron.api,{existing:true});
  assert.equal(phone.api,undefined);
  const calls=[],events=new Map();
  let unblock;
  const host={
    addEventListener(){},
    __TAURI_INTERNALS__:{async invoke(name,args) {
      calls.push([name,args]);
      if(name==='search'){
        const fallback=args.source==='spotify'&&args.services.includes('yandex');
        const source=fallback?'yandex':args.source;
        return {results:[{source,id:source+':1',artist:'Test',title:'Song',duration:210}],
          errors:fallback?{spotify:'Показаны треки из Яндекс Музыки.'}:{}};
      }
      if(name==='set_data' && args.data.id===1)await new Promise(resolve=>unblock=resolve);
    }},
    __TAURI__:{event:{async listen(name,cb){events.set(name,cb);return ()=>events.delete(name)}}}
  };
  installTauriBridge(host);
  await tick();
  const api=host.api;
  const methods=[...read('electron/preload.cjs').split("exposeInMainWorld('api', {")[1].replace(/\.\.\.\(process\.platform === 'linux'[\s\S]*?\} : \{\}\),/,'').matchAll(/(?:^\s*|,)(\w+)\s*:\s*(?:\([^)]*\)|\w+)\s*=>/gm)].map(m=>m[1]);
  assert(methods.length>=33);
  for(const key of methods)assert.equal(typeof api[key],'function',key);
  assert.equal(calls[0][0],'bridge_ready');
  const failed=await api.search('Song','spotify',['spotify','yandex']);
  assert.equal(failed.results[0].source,'yandex');
  assert.match(failed.errors.spotify,/Яндекс/);
  // An alternate result must not poison the native Spotify cache.
  const recovered=await api.search('Song','spotify',['spotify']);
  assert.equal(recovered.results[0].source,'spotify');
  assert.deepEqual(recovered.errors,{});
  const localHit=await api.search('Test Song','spotify',['spotify','yandex']);
  assert.equal(localHit.results[0].source,'spotify');
  assert.match(localHit.errors.spotify,/Яндекс/);
  await api.search('Test','all',['spotify','yandex']);
  assert(calls.slice(-2).every(([name,args])=>name==='search'&&args.services.length===1&&args.services[0]===args.source));
  const url = 'https://soundcloud.com/artist/song';
  await api.importLink(url);
  assert.deepEqual(calls.at(-1),['import_link',{url}]);
  host.location = {pathname:'/beta'};
  await api.importLink(url);
  assert.deepEqual(calls.at(-1),['beta_import',{url}]);
  host.location.pathname = '/';
  const track={id:'sc:12'};
  await api.resolveStream(track,'soundcloud','high',true);
  assert.deepEqual(calls.at(-1),['resolve_stream',{track,priority:'soundcloud',quality:'high',retry:true}]);
  await api.prefetchStream(track,'youtube','medium');
  assert.deepEqual(calls.at(-1),['prefetch_stream',{track,priority:'youtube',quality:'medium'}]);
  assert(!calls.some(([name])=>name==='cache_track'));
  let received;
  const stop=api.onToast(value=>received=value);
  events.get('toast')({payload:'ok'});
  assert.equal(received,'ok');
  stop();await tick();assert(!events.has('toast'));
  const save=api.setData({id:1});
  api.onBeforeExit(()=>({id:2}));
  events.get('lotus:close-requested')({});
  await tick();
  assert.equal(calls.at(-1)[1].data.id,1);
  unblock();await save;await tick();
  assert.deepEqual(calls.slice(-2),[['set_data',{data:{id:2}}],['finish_exit',undefined]]);
  const defaults=read('electron/services/store.ts');
  const code=defaults.slice(defaults.indexOf('export const defaultSettings'),defaults.indexOf('interface LegacyAccount')).replaceAll('export const','const');
  const expected=Function(transformSync(code+';return defaultData;',{loader:'ts'}).code)();
  expected.profile.createdAt=0;
  expected.recentTracks=[];
  assert.deepEqual(JSON.parse(read('src-tauri/src-defaults.json')),expected);
  console.log('Bridge OK:',methods.length,'Electron methods, platform guards, IPC, events, exit queue and defaults');
}
test().catch(error=>{console.error(error);process.exitCode=1});
