import fs from 'node:fs';
import {deflateSync,crc32} from 'node:zlib';
// The launcher mark uses a separate pixel grid at small sizes.
const mark=[
'        +        ',
'       /#/       ',
'      /###/      ',
'  +   ## ##   +  ',
'  ##  ##  #  ##  ',
'  ### ##  # ###  ',
'  +## ## ## ##+  ',
'+  ## +###+ ##  +',
'##  ## ### ##  ##',
'###  ## # ##  ###',
' +### +# #+ ###+ ',
'   +#### ####+   ',
];
const glyphs={'#':[10,31,10,31,10],'+':[0,4,14,4,0],'/':[1,2,4,8,16]};
function u32(v){const b=Buffer.alloc(4);b.writeUInt32BE(v);return b}
function chunk(type,data){const a=Buffer.concat([Buffer.from(type),data]);return Buffer.concat([u32(data.length),a,u32(crc32(a))])}
function render(size){
 const data=Buffer.alloc(size*(4*size+1));
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const u=(x+.5)/size,v=(y+.5)/size;
  if(Math.hypot(Math.max(0,Math.abs(u-.5)-.28),Math.max(0,Math.abs(v-.5)-.28))>.22)continue;
  const X=(u-.5)*19+8.5,Y=(v-.5)*19+6;
  const ch=mark[Math.floor(Y)]?.[Math.floor(X)];
  const lit=ch&&ch!==' '&&(size<92||glyphs[ch][Math.floor(Y%1*6)]&(16>>Math.floor(X%1*6)));
  data.writeUInt32BE(lit?0xfafafaff:0x101012ff,y*(4*size+1)+4*x+1);
 }
 return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',Buffer.concat([u32(size),u32(size),Buffer.from([8,6,0,0,0])])),chunk('IDAT',deflateSync(data)),chunk('IEND',Buffer.alloc(0))]);
}
const sizes=[16,24,32,40,48,64,128,256];
const header=Buffer.alloc(6+16*sizes.length);
header[2]=1;header[4]=sizes.length;
let offset=header.length;
const images=sizes.map((size,i)=>{
 const b=render(size),at=6+i*16;
 header[at]=header[at+1]=size%256;header[at+4]=1;header[at+6]=32;
 header.writeUInt32LE(b.length,at+8);header.writeUInt32LE(offset,at+12);offset+=b.length;return b
});
fs.writeFileSync('build/icon.ico',Buffer.concat([header,...images]));
fs.writeFileSync('build/lotus.png',render(512));
fs.writeFileSync('src/assets/lotus.png',render(192));
fs.writeFileSync('src/assets/lotus-small.png',render(76));
