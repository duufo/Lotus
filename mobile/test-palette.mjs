import assert from 'node:assert/strict';
import {buildSync} from 'esbuild';
import {fileURLToPath} from 'node:url';
const entry=fileURLToPath(new URL('../src/mobile/palette.ts',import.meta.url));
const code=buildSync({entryPoints:[entry],bundle:true,format:'esm',write:false}).outputFiles[0].text;
const {currentPalette,scheme,presets,contrast}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
assert.equal(new Set(presets.map(p=>p.id)).size,20);
const legacy=currentPalette({accentColor:'#4400FF',backgroundColor:'#010203',theme:'dark'});
assert.equal(legacy.page,'#010203');
assert.equal(legacy.accent,'#4400FF');
const saved={id:'custom',accent:'#ffffff',page:'#ffffff',light:false,name:'Custom'};
assert.deepEqual(currentPalette({phoneColors:[saved],phonePalette:'custom'}),saved);
for(const p of [...presets,legacy,saved]){
 for(const light of [false,true]){
  const c=scheme(p,light);
  for(const background of [c.page,c.panel]){
   for(const color of [c.accent,c.dim,c.ink])assert(contrast(background,color)>=4.5,p.name+' '+color+' on '+background);
  }
  assert(contrast(c.onAccent,c.accent)>=4.5,p.name);
 }
}
console.log('20 palettes in both modes, saved and legacy theme contrast passed');
