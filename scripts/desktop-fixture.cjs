const {contextBridge}=require('electron')
const track={id:'ya:1',artist:'Lotus Music',title:'The Night We Met (Live Session)',duration:190,source:'yandex',artwork:'',addedAt:1}
const api={getData:async()=>({...JSON.parse(process.argv.find(a=>a.startsWith('--fixture=')).slice(10)),tracks:[track],recentIds:[track.id],recentTracks:[track],likedIds:[track.id]}),getCacheInfo:async()=>({files:0,bytes:0}),getCachedIds:async()=>[],onToast:()=>()=>{},onTrayToggle:()=>()=>{},onBeforeExit:()=>()=>{},onImportProgress:()=>()=>{},resolveStream:()=>new Promise(()=>{})}
for(const k of 'setData getStorageInfo cacheCover artistPhoto setZoom applySystemSettings overlayWindow discordRpc trends similarArtists getLyrics saveOnExit prefetchStream search'.split(' '))api[k]=async()=>null
contextBridge.exposeInMainWorld('api',api)
