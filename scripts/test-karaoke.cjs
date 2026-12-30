const assert = require('node:assert/strict');
const {buildSync} = require('esbuild');
const mod = {exports:{}};
const code = buildSync({
  stdin:{contents:
    "export {lyricRows,parseLrc,findActiveLine} from './src/components/LyricsModal';"+
    "export {cleanPlain} from './electron/services/lyricText';"+
    "export {watchForeground} from './src/foreground';",resolveDir:process.cwd()},
  define:{'import.meta.env.LOTUS_DESKTOP':'true'},bundle:true,format:'cjs',platform:'node',
  write:false,packages:'external',jsx:'automatic',loader:{'.png':'dataurl','.svg':'dataurl'}
}).outputFiles[0].text;
global.window = Object.assign(new EventTarget(),{matchMedia:()=>({matches:false})});
new Function('module','exports','require',code)(mod,mod.exports,require('./require-renderer.cjs'));
const {parseLrc,findActiveLine,cleanPlain,watchForeground}=mod.exports;
const raw=[
  '17 ContributorsTranslationsEnglish','[Текст песни «come home»]','[Интро]',
  'A, ONDA ONDA, ха, чё? (ONDA)','[Куплет]','[Куплет 1: cowboyclicker]',
  'Эти глаза, в моей памяти горят','[Bridge]','[Оутро]','[Outro: Guest]',
  '6 Contributors','[Текст песни «  »]','[Интро: cowboyclicker]',
  '[Pre-Chorus] I live for radio (oh)','[Припев]','My favorite cover','You might also like'
];
assert.deepEqual(cleanPlain(raw.join('\r\n')).split('\n'),[raw[3],raw[6],'I live for radio (oh)','My favorite cover']);
const lines=parseLrc('[offset:100]\n[00:01.00][Intro]\n[00:03.10][00:13.10]Hello (oh)\n[00:03.10]Hello (oh)\n[00:05][Bridge]\n[00:08.10]Again');
assert.deepEqual(lines,[{time:3,text:'Hello (oh)'},{time:8,text:'Again'},{time:13,text:'Hello (oh)'}]);
assert.deepEqual([0,3,7,8,90,4].map(t=>findActiveLine(lines,t)),[-1,0,0,1,2,0]);
const rows=mod.exports.lyricRows(null,'[Intro]\nFirst\nSecond');
assert.equal(rows.timed,false);
assert.deepEqual(rows.lines.map(r=>r.text),['First','Second']);
assert.equal(findActiveLine(mod.exports.lyricRows('[00:23.50]Verse',null).lines,23.49),-1);
let focused=true;
global.document=Object.assign(new EventTarget(),{hidden:false,hasFocus:()=>focused});
const states=[];
const stop=watchForeground(on=>states.push(on));
focused=false;window.dispatchEvent(new Event('blur'));
document.hidden=true;focused=true;window.dispatchEvent(new Event('focus'));
document.hidden=false;document.dispatchEvent(new Event('visibilitychange'));
stop();window.dispatchEvent(new Event('focus'));
assert.deepEqual(states,[true,false,false,true]);
console.log('Plain and synchronized lyrics, seeking and focus lifecycle OK');

