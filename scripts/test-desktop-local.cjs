const assert = require('node:assert/strict')
const {buildSync} = require('esbuild')
const React = require('react')
const {renderToStaticMarkup} = require('react-dom/server')
function load(name) {
  const bundle = buildSync({
    entryPoints:['src/desktop/'+name],bundle:true,format:'cjs',platform:'node',
    packages:'external',jsx:'automatic',write:false,loader:{'.svg':'dataurl','.png':'dataurl'}
  })
  const mod={exports:{}}
  new Function('module','exports','require',bundle.outputFiles[0].text)(mod,mod.exports,require('./require-renderer.cjs'))
  return mod.exports
}
const {bindings,actions,geometry,defaults,place}=load('options.ts')
assert.equal(new Set(Object.values(bindings())).size,actions.length)
const migrated=bindings({next:'KeyL',play:''})
assert.equal(migrated.like,'')
assert.equal(migrated.next,'KeyL')
assert.equal(migrated.play,'')
for(const [x,expected] of [[-.5,0],[.03,0],[.455,.5],[.52,.5],[.94,.94],[.99,1],[2,1]]){
  assert.equal(place(x,true),expected)
  assert.equal(place(x,false),Math.min(1,Math.max(0,x)))
}
for(const scale of [70,100,150]){
  const o={...defaults,scale}
  const [w,h]=geometry(o,false),[largeW,largeH]=geometry(o,true)
  assert.equal(w,largeW)
  assert.equal(h,Math.round((o.height+28)*scale/100))
  assert.equal(largeH,h)
  assert.equal(geometry({...o,lyrics:false})[1],Math.round(o.height*scale/100))
  const [sw,sh]=geometry({...o,x:0,y:.5})
  assert(sw<sh && sw===Math.round(Math.max(72,o.height)*scale/100))
  assert.deepEqual(geometry({...o,x:1,y:.5,vertical:false}),[w,h])
}
const {Card}=load('Remote.tsx')
const s={o:{...defaults,enabled:true,background:'#100012',opacity:30},title:'Example',artist:'Artist',art:'',line:'Current line',time:30,duration:90,playing:true,liked:true,muted:false,volume:.4,shuffle:false,repeat:'one',light:true}
const card=props=>renderToStaticMarkup(React.createElement(Card,{s,...props}))
const mini=card({large:false})
assert(mini.includes('Current line')&&mini.includes('oc-meter')&&mini.includes('scaleX(0.333'))
assert(card({large:false,s:{...s,line:''}}).includes('Artist'))
assert(!mini.includes('om-controls'))
assert(mini.includes('data-action="like"')&&mini.includes('data-action="next"'))
const side=card({large:false,s:{...s,o:{...s.o,x:0,y:.5,buttons:['play','prev','next','mute']}}})
assert(side.includes('data-side="true"')&&side.includes('scaleY(0.333'))
for(const action of ['play','next','prev','mute'])assert(side.includes('data-action="'+action+'"'))
assert(!side.includes('data-action="like"'))
const tray=card({large:true,tray:true})
for(const action of ['overlay','restore','exit','shuffle','repeat','prev','play','next','mute','like'])assert(tray.includes('data-action="'+action+'"'))
assert(tray.includes('Artist')&&!tray.includes('Current line'))
assert(tray.includes('data-light="true"')&&!tray.includes('#100012'))
console.log('PASS desktop bindings, placement, compact, vertical, lyrics fallback and tray theme')


const {timedParts,lineWindow}=load('../components/SyncedLine.tsx')
const parsed=timedParts('[00:02.00]<00:02.00>North <00:02.50>Sea<00:03.50>',.1,1.9,'North Sea')
assert.deepEqual(parsed,{parts:[{time:1.9,text:'North '},{time:2.4,text:'Sea',end:3.4}],end:3.4})
assert.equal(lineWindow([{time:1.9,text:'North Sea',...parsed}],0,5).end,3.4)
assert.equal(lineWindow([{time:1,text:'A'},{time:4,text:'B'}],0,6).end,4)
assert.deepEqual(timedParts('<00:04.0>A<00:03.0>B',0,4,'AB'),{})
const breakLine=timedParts('<00:05.18>A <00:05.60><00:08.00>B<00:09.00>',0,5.18,'A B')
assert.equal(breakLine.parts[0].end,5.6)
assert.equal(breakLine.parts[1].time,8)
const {playsLabel,artistTracks}=load('../components/ArtistActions.tsx')
assert.equal(playsLabel(108200),'108K прослушиваний')
assert.equal(playsLabel(undefined),'')
assert.equal(artistTracks([{artist:'A',title:'Song'},{artist:'A',title:'Song',plays:42},{artist:'AA',title:'Other'}],'a')[0].plays,42)
console.log('PASS enhanced LRC boundaries, offset, plain fallback, artist counts and ranking')
