const assert = require('node:assert/strict')
const {buildSync} = require('esbuild')
const js=buildSync({entryPoints:['src/profile/catalog.ts'],bundle:true,format:'cjs',platform:'node',write:false}).outputFiles[0].text
const mod={exports:{}}
new Function('module','exports',js)(mod,mod.exports)
const {byId,catalog,surprise,kinds,palettes}=mod.exports
assert.deepEqual(kinds,['ornament','frame','effect','nameplate'])
assert.equal(catalog.length,1509)
assert(catalog.every(item=>item.id.startsWith('nitro-')))
const original={avatar:'photo',banner:'banner',look:{alpha:77},collection:{favorites:['fav'],sets:[{name:'personal'}]}}
let p=original
for(let i=0;i<100;i++){
 const next=surprise(p)
 for(const kind of kinds){
   assert.equal(byId.get(next.look[kind]).kind,kind)
   assert.notEqual(p.look[kind],next.look[kind])
 }
 assert.equal(next.avatar,original.avatar)
 assert.equal(next.banner,original.banner)
 assert.equal(next.look.alpha,77)
 assert.deepEqual(next.collection.sets,original.collection.sets)
 assert.deepEqual(next.collection.favorites,original.collection.favorites)
 assert(next.collection.recent.length<=100)
 p=next
}
assert.deepEqual(original.look,{alpha:77})
console.log('100 surprise selections OK')

assert.equal(palettes.length,12)
assert.deepEqual(palettes.find(row=>row[0]==='Шторм'),['Шторм','#255152','#102852','#74fcff'])
const frames=catalog.filter(i=>i.kind==='frame')
assert.equal(frames.length,78)
for(const frame of frames){
  for(const layer of frame.media){
    assert.equal(layer.height,require('node:fs').readFileSync('collectibles/'+layer.file).readUInt32BE(20))
    assert(['top','bottom','full'].includes(layer.position))
  }
}
console.log('Frame geometry and palettes OK')
