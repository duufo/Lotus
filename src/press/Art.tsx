import {useContext,type ComponentProps} from 'react';
import {HalftoneWave} from '../components/HalftoneWave';
import {Design} from './Press';
import {useT} from '../i18n';

// Draw the print on a tiny monochrome plate, then typeset its luminance in glyphs.
export function drawPlate(scene:number) {
 const canvas=document.createElement('canvas');
 canvas.width=500;canvas.height=360;
 const c=canvas.getContext('2d')!;
 c.translate(250,180);
 const path=(d:string,ink='#fff',stroke=0)=>{
  const p=new Path2D(d);
  if(stroke){c.lineWidth=stroke;c.strokeStyle=ink;c.stroke(p)}
  else{c.fillStyle=ink;c.fill(p)}
 };
 const oval=(x:number,y:number,w:number,h:number,angle=0,color='#fff')=>{
  c.beginPath();c.ellipse(x,y,w,h,angle,0,Math.PI*2);c.fillStyle=color;c.fill()
 };
 if(scene===0){
  c.rotate(-.16);
  for(const sign of [-1,1]){
   c.save();c.scale(sign,.93);
   path('M4 13 Q40 -63 141 -114 Q182 -137 225 -139 Q231 -134 218 -106 L214 -87 Q206 -80 207 -69 L198 -59 Q199 -49 187 -42 Q186 -31 174 -27 Q170 -15 158 -12 Q150 0 138 0 Q133 9 119 11 Q147 20 141 35 Q153 51 139 61 Q147 76 129 83 Q130 99 114 99 Q108 108 105 130 L90 157 L94 108 Q82 122 73 111 Q54 120 47 103 Q26 103 20 86 Q11 73 4 25Z','#999');
   path('M12 9 Q58 -71 152 -111 Q181 -127 216 -131 Q193 -67 120 -12 L55 10Z');
   path('M10 15 Q26 90 55 95 Q103 95 129 45 L111 15Z','#eee');
   path('M14 11 Q126 -29 148 -79 L160 -101 Q115 -103 75 -67 Q153 -130 222 -134 Q175 -43 126 -15 L112 5Z','#242424');
   path('M7 14 Q46 -50 107 -79 Q122 -78 103 -58 Q83 -28 7 14');
   path('M18 10 Q84 -21 117 -55 Q108 -16 18 10');
   path('M8 16 Q71 -2 124 -3 Q90 12 8 16');
   for(let j=0;j<7;j++){
    const a=j/6;
    oval(208-81*a,-122+110*a,7+2*Math.cos(j),3.7,-.85);
    oval(158-49*a,-99+69*a,13-5*a,6,-.65);
    oval(220-73*a,-117+110*a,3,2,-1);
   }
   for(let j=0;j<8;j++){
    const a=j*.195+.13;
    const x=18+106*Math.cos(a),y=14+81*Math.sin(a);
    path('M10 18 Q61 28 '+x+' '+y,'#555',3);
    oval(x,y,10,7,a,'#343434');oval(x+2,y,5,4,a);
    oval(x+8*Math.cos(a),y+9*Math.sin(a),5,3,a);
   }
   path('M5 8 Q39 -32 75 -60 M7 11 Q84 -31 97 -67 M12 14 L121 7 M16 19 Q46 45 80 46 M15 20 L78 85 M14 22 L41 91','#555',2.6);
   path('M2 -9 Q7 -44 39 -71','#fff',2.1);oval(40,-72,5,2,-.8);
   c.restore()
  }
  oval(0,21,6,47,0,'#444');oval(0,8,4,26);oval(0,-12,6,6);
 }else if(scene===1){
  for(let i=0;i<9;i++){
   c.rotate(Math.PI*2/9);
   c.save();c.scale(i%2?.72:1,i%3?.94:1.04);
   path('M0 0 Q-72 -50 -15 -137 Q-4 -162 6 -139 Q53 -89 32 -47Z','#ddd');
   for(let j=-4;j<=4;j++)path('M0 0 Q'+j*14+' -93 0 -141','#444',2.5);
   c.restore()
  }
  oval(0,0,32,32,0,'#111');
  for(let i=0;i<75;i++)oval(Math.cos(i*2.4)*Math.sqrt(i)*3.3,Math.sin(i*2.4)*Math.sqrt(i)*3.3,2.4,2.4);
 }else{
  c.rotate(-.32);
  const grad=c.createRadialGradient(-64,-60,10,-44,-68,192);
  grad.addColorStop(0,'#fff');grad.addColorStop(.58,'#888');grad.addColorStop(1,'#111');
  c.beginPath();c.arc(0,0,115,0,7);c.fillStyle=grad;c.fill();
  c.save();c.clip();for(let j=-12;j<=12;j++)path('M-132 '+j*10+' q125 55 264 0','#333',2+(j%4));c.restore();
  for(let i=0;i<11;i++){c.beginPath();c.ellipse(0,0,150+i*8,29+i*2,0,-.8,Math.PI+.8);c.lineWidth=2+(i%3);c.strokeStyle=i===6?'#000':'#fff';c.stroke()}
 }
 return canvas;
}

export function plate(scene:number) {
 const pixels=drawPlate(scene).getContext('2d')!.getImageData(0,0,500,360).data;
 const dots=[];
 for(let y=2;y<358;y+=6)for(let x=2;x<498;x+=5){
  let l=0;
  for(let dy=-2;dy<3;dy++)for(let dx=-2;dx<3;dx++){
   const k=((y+dy)*500+x+dx)*4;
   l+=pixels[k]*pixels[k+3]/(255*255*25)
  }
  if(l>.08)dots.push({x:x-250,y:y-180,l,seed:Math.random()})
 }
 return dots
}

export function Print(props:ComponentProps<typeof HalftoneWave>){
 const prefs=useContext(Design);
 return <div className="print-film" aria-hidden="true"><div className="print-target">
 <HalftoneWave {...props} plate={plate} prefs={prefs}/>
 </div></div>
}
