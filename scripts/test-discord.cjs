const assert=require('node:assert/strict')
const mod={exports:{}}
const code=require('esbuild').buildSync({entryPoints:['src/desktop/discord.ts'],bundle:true,format:'cjs',write:false}).outputFiles[0].text
new Function('module','exports',code)(mod,mod.exports)
const {activity,rpcDefaults}=mod.exports
const t={artist:'Artist',title:'Song',source:'youtube',sourceUrl:'https://www.youtube.com/watch?v=abcdefghijk',artwork:'https://example.org/cover.jpg',artistPhoto:'https://example.org/artist.jpg'}
const get=(o={},playing=true,track=t)=>activity({...rpcDefaults,...o},track,playing,20,180,2)
assert.equal(get().type,2)
assert.equal(get().timestamps.end-get().timestamps.start,90000)
assert.equal(get().assets.large_image,t.artwork)
assert.equal(get().assets.small_image,t.artistPhoto)
assert.equal(get({cover:false,photo:false}).assets,undefined)
assert.equal(get({timeline:false}).timestamps,undefined)
assert.equal(get({pause:false},false),null)
assert.equal(get({},false).timestamps,undefined)
assert.match(get({},false).details,/⏸/)
assert.equal(get({format:'title'}).status_display_type,2)
assert.equal(get({listen:false}).buttons,undefined)
assert.equal(get({download:true,url:'https://example.org/lotus'}).buttons.length,2)
assert.equal(get({},true,{...t,source:'local'}).buttons,undefined)
assert.equal(get({},true,{...t,sourceUrl:'file:///test'}).buttons,undefined)
assert.equal(get({},true,null),null)
console.log('Discord activity checks passed')
