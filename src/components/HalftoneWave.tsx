import {watchForeground} from '../foreground';
import {createMetaBalls} from './MetaBalls';
import {usePicture} from '../press/Gallery';
import { useEffect, useRef, useState } from 'react';

/* ---- Компактный 2D simplex noise (Gustavson), детерминированный ---- */
const GRAD = [[1, 1], [-1, 1], [1, -1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]] as const;
const PERM = new Uint8Array(512);
{
  const base = new Uint8Array(256);
  for (let index = 0; index < 256; index += 1) base[index] = index;
  let seed = 1337;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let index = 255; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    [base[index], base[swap]] = [base[swap]!, base[index]!];
  }
  for (let index = 0; index < 512; index += 1) PERM[index] = base[index & 255]!;
}
const F2 = 0.5 * (Math.sqrt(3) - 1);
const G2 = (3 - Math.sqrt(3)) / 6;

function noise2(x: number, y: number): number {
  const skew = (x + y) * F2;
  const i = Math.floor(x + skew);
  const j = Math.floor(y + skew);
  const unskew = (i + j) * G2;
  const x0 = x - (i - unskew);
  const y0 = y - (j - unskew);
  const i1 = x0 > y0 ? 1 : 0;
  const j1 = x0 > y0 ? 0 : 1;
  const x1 = x0 - i1 + G2;
  const y1 = y0 - j1 + G2;
  const x2 = x0 - 1 + 2 * G2;
  const y2 = y0 - 1 + 2 * G2;
  const ii = i & 255;
  const jj = j & 255;

  const corner = (gx: number, gy: number, dx: number, dy: number): number => {
    const attenuation = 0.5 - dx * dx - dy * dy;
    if (attenuation <= 0) return 0;
    const gradient = GRAD[PERM[gx + PERM[gy]]! % 8]!;
    return attenuation * attenuation * attenuation * (gradient[0] * dx + gradient[1] * dy);
  };

  return 70 * (
    corner(ii, jj, x0, y0)
    + corner(ii + i1, jj + j1, x1, y1)
    + corner(ii + 1, jj + 1, x2, y2)
  );
}

function fbm(x: number, y: number, time: number): number {
  return noise2(x + time * 0.35, y - time * 0.22) * 0.65
    + noise2(x * 2.1 - time * 0.28, y * 2.1 + time * 0.31) * 0.35;
}

/**
 * Полутоновая матрица точек: органический «блоб» из белых точек разного диаметра,
 * живущий на шуме. Реагирует на воспроизведение и на позицию курсора (параллакс с инерцией).
 */
export function HalftoneWave({
  artwork, getAnalyser, prefs, plate, printScene=0,
  active,
  animate = true,
  pointerRef,
  className,
}: {
  artwork?:string;
  prefs?:Partial<import('../types').Settings>;
  printScene?:number;
  plate?:(image:number)=>{x:number;y:number;l:number;seed:number}[];
  getAnalyser?:()=>AnalyserNode|null;
  active: boolean;
  animate?: boolean;
  pointerRef: { current: { x: number; y: number } };
  className?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isLiquid=!!plate && (prefs?.orbStyle ?? 'metaballs')==='metaballs';
  const photo=useRef<Uint8ClampedArray|null>(null);
  useEffect(()=>{
    photo.current=null;
    if(isLiquid||!artwork)return;
    const image=new Image();
    image.crossOrigin='anonymous';
    image.onload=()=>{
      const sampler=document.createElement('canvas');
      sampler.width=sampler.height=64;
      const ctx=sampler.getContext('2d');
      if(!ctx)return;
      try{
        const side=Math.min(image.width,image.height);
        ctx.drawImage(image,(image.width-side)/2,(image.height-side)/2,side,side,0,0,64,64);
        photo.current=ctx.getImageData(0,0,64,64).data;
      }catch{photo.current=null}
    };
    image.src=artwork;
    return ()=>{image.onload=null};
  },[artwork,isLiquid]);
  const [selected,select]=useState('');
  const picture=usePicture(isLiquid?'':selected);
  const source=isLiquid?undefined:selected?picture:prefs?.waveImage;
  const refresh=useRef(()=>{});
  const gif=useRef<{next:()=>void,canvas:HTMLCanvasElement}|null>(null);
  const custom=useRef<HTMLImageElement|null>(null);
  useEffect(()=>{
    custom.current=null;
    if(!source)return;
    const image=new Image();image.onload=()=>{custom.current=image;refresh.current()};image.src=source;
    const Decoder=(window as any).ImageDecoder;
    if(!Decoder||!(selected.endsWith('.gif')||source.startsWith('data:image/gif')))return ()=>{image.onload=null};
    let decoder:any,disposed=false,busy=false,index=0,due=0;
    const frame=document.createElement('canvas');
    const next=async()=>{
      if(disposed||busy||performance.now()<due)return;
      busy=true;
      try{
        const {image:bitmap}=await decoder.decode({frameIndex:index});
        try{
          if(disposed)return;
          const ratio=Math.min(1,512/Math.max(bitmap.displayWidth,bitmap.displayHeight));
          const w=Math.max(1,Math.round(bitmap.displayWidth*ratio)),h=Math.max(1,Math.round(bitmap.displayHeight*ratio));
          if(frame.width!==w||frame.height!==h){frame.width=w;frame.height=h}
          const ctx=frame.getContext('2d')!;ctx.clearRect(0,0,w,h);ctx.drawImage(bitmap,0,0,w,h);
          due=performance.now()+(bitmap.duration||100000)/1000;
          index=(index+1)%decoder.tracks.selectedTrack.frameCount;
          gif.current={canvas:frame,next};
        }finally{bitmap.close()}
      }catch{gif.current=null}finally{busy=false}
    };
    void (async()=>{
      const data=await (await fetch(source)).arrayBuffer();
      if(disposed)return;
      decoder=new Decoder({type:'image/gif',data});
      await decoder.completed;await next();
    })().catch(()=>{});
    return ()=>{image.onload=null;disposed=true;gif.current=null;decoder?.close()}
  },[source,selected]);
  const activeRef = useRef(active);
  activeRef.current = active;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext('2d');
    const family = getComputedStyle(canvas).fontFamily;
    if (!context) return;

    const dpr = Math.min(1.25, window.devicePixelRatio || 1);
    let width = 0;
    let height = 0;
    let frame = 0;

    const side=64, count=side*side;
    const liquid=isLiquid ? createMetaBalls() : null;
    let elapsed=plate?(animate?0:4):0, time=0, cycle=-1, last=performance.now();
    let offsetX=0,offsetY=0;
    const clamp=(n:number)=>Math.max(0,Math.min(1,n));
    const smooth=(n:number)=>clamp(n)**2*(3-2*clamp(n));
    // Each dot has a permanent position on the disk, a flight path and a destination.
    const dots=Array.from({length:liquid?0:count},(_,i)=>{
      const x=((i%side)+.5)/side*2-1,y=(Math.floor(i/side)+.5)/side*2-1;
      const u=x*Math.sqrt(1-y*y*.5),v=y*Math.sqrt(1-x*x*.5);
      const seed=Math.sin(i*37.77)*9753;
      return {u,v,r:Math.hypot(u,v),delay:(seed-Math.floor(seed))*.65,
        bend:Math.sin(i*4.793)*.21,x:0,y:0,tone:1};
    });
    const levels=new Float32Array(17);
    let bins=new Uint8Array(0),beat=0;
    const designs=['notes','bars','record','headphones','heart','cassette','ribbon','speaker'] as const;
    let shape:typeof designs[number]|'print'|'art'='notes';
    const gallery=[...(prefs?.waveImage?['']:[]),...prefs?.waveGallery||[]];
    let cursor=0,lastSecond=-1;
    const program=['butterfly','text','clock','notes','flower','bars','planet','art','record','headphones','star','heart','cassette','ribbon','diamond','speaker'].filter(id=>!prefs?.waveDisabled?.includes(id));
    if(gallery.length&&!prefs?.waveDisabled?.includes('custom')){
      for(let index=0;index<=program.length;index+=4){
        program.splice(index,0,'custom');
        if(gallery.length===1)break;
      }
    }
    const phone=!!window.lotusNative;
    // Older phone styles keep their original idle-only behavior.
    if(phone&&!liquid&&!gallery.length&&!prefs?.waveDisabled&&!prefs?.waveSeconds&&!prefs?.waveText)program.splice(0,program.length,'');
    const sampler=document.createElement('canvas');sampler.width=sampler.height=64;
    let sampled=-1;
    const seconds=prefs?.waveSeconds??8;
    let nextShape=0;
    let illustration=0,mode="";
    function assign(seq:number){
      const allowed=program.filter(id=>id!=='art'||photo.current);
      const pick=plate?allowed[seq%allowed.length]:'';
      mode=pick||'';if(plate&&!pick)return;
      if(pick==='clock'||pick==='text'){
        shape='art';
        lastSecond=Math.floor(Date.now()/1000);
        const label=pick==='clock'?new Date().toTimeString().slice(0,8):prefs?.waveText?.trim()||'LOTUS!';
        const c=document.createElement('canvas');c.width=180;c.height=64;
        const pen=c.getContext('2d')!;
        pen.font=(pick==='clock'?'bold 36px ':'900 48px ')+family;
        pen.textBaseline='middle';pen.textAlign='center';
        const scale=Math.min(1,174/pen.measureText(label).width);
        pen.translate(90,32);pen.scale(scale,Math.max(scale,.48));pen.fillText(label,0,0);
        const mask=pen.getImageData(0,0,180,64).data;
        const lit:number[]=[];
        for(let i=3;i<mask.length;i+=4)if(mask[i]>96)lit.push(i>>2);
        dots.forEach((dot,i)=>{
          const index=lit[Math.floor(i*Math.max(1,lit.length/dots.length))]??0;
          dot.x=(index%180-90)/60;dot.y=(Math.floor(index/180)-32)/60;
          dot.tone=i<lit.length?1:0;
        });
        return;
      }
      if(pick==='custom'&&!custom.current){mode='';return}
      if(plate&&['butterfly','flower','planet'].includes(pick)){
        shape='print';
        illustration=['butterfly','flower','planet'].indexOf(pick);
        const mask=plate(illustration);
        dots.forEach((dot,i)=>{
          const pixel=mask[i%mask.length];
          dot.x=pixel.x/163;dot.y=pixel.y/163;
          dot.tone=i<mask.length?pixel.l:0;
        });
        return;
      }
      let pixels=(plate?pick==='art':seq%3===2)?photo.current:null;
      if(plate&&pick==='custom'&&custom.current){
        const src=custom.current,ctx=sampler.getContext('2d',{willReadFrequently:true})!;
        const factor=64/Math.max(src.naturalWidth,src.naturalHeight);
        const w=src.naturalWidth*factor,h=src.naturalHeight*factor;
        ctx.clearRect(0,0,64,64);gif.current?.next();ctx.drawImage(gif.current?.canvas||src,(64-w)/2,(64-h)/2,w,h);
        pixels=ctx.getImageData(0,0,64,64).data;sampled=elapsed;
      }
      shape=pixels?'art':plate?(pick as typeof designs[number]):designs[nextShape++%designs.length];
      if(pixels){
        // Stretch the luminance range and sharpen edges before halftoning.
        const grey=new Float32Array(count);
        for(let i=0;i<count;i++){
          const k=4*i;
          grey[i]=(.213*pixels[k]+.715*pixels[k+1]+.072*pixels[k+2])*pixels[k+3]/255;
        }
        const sorted=grey.slice().sort(),low=sorted[60],range=Math.max(32,sorted[count-61]-low);
        dots.forEach((dot,i)=>{
          const x=i%side,y=Math.floor(i/side),c=grey[i];
          const local=((x?grey[i-1]:c)+(x<side-1?grey[i+1]:c)+(grey[i-side]??c)+(grey[i+side]??c))/4;
          dot.x=(x+.5)/side*2-1;dot.y=(y+.5)/side*2-1;
          dot.tone=.025+.975*clamp((c+.85*(c-local)-low)/range);
        });
        return;
      }
      const points:Array<[number,number,number]>=[];

      for(let j=-96;j<=96;j++)for(let i=-144;i<=144;i++){
        const a=i/96,b=j/96,r=Math.hypot(a,b);
        let tone=0;
        if(pick==='star')tone=Math.abs(r-(.62+.23*Math.cos(Math.atan2(b,a)*5)))<.075?1:0;
        else if(pick==='diamond')tone=Math.abs(Math.abs(a)+Math.abs(b)-.89)<.075||Math.abs(r-.32)<.06?1:0;
        else if(shape==='notes'){
          const top=-.74-a*.18;
          const note=Math.min(Math.hypot((a+.5)*.8,b-.65),Math.hypot((a-.36)*.8,b-.45));
          const beam=a>=-.37&&a<=.58&&b>top&&b<top+.23;
          const stem=(Math.abs(a+.31)<.063||Math.abs(a-.52)<.063)&&b>top&&b<.48-.23*a;
          if(beam||stem||note<.24)tone=1;
        }else if(shape==='bars'){
          const k=Math.round(a*6);
          if(Math.abs(k)<=8&&Math.abs(a*6-k)<.34&&Math.abs(b)<.89)tone=1-.33*Math.abs(b);
        }else if(shape==='headphones'){
          const cup=Math.hypot((Math.abs(a)-.77)*1.7,b-.34);
          if((b<.12&&r>.78&&r<.93)||cup<.39||(Math.abs(a)>.49&&Math.abs(a)<.6&&b>.02&&b<.69))tone=1;
        }else if(shape==='heart'){
          const x=a*1.14,y=-b*1.35+.17;
          const f=(x*x+y*y-1)**3-x*x*y*y*y;
          if(f<=0)tone=.4+.6*Math.exp(f*8);
        }else if(shape==='cassette'){
          const reel=Math.hypot(Math.abs(a)-.56,b+.08);
          const edge=Math.max(Math.abs(a)/1.23,Math.abs(b)/.77);
          if(edge<1&&(edge>.91||Math.abs(reel-.23)<.048||
             (Math.abs(a)<.24&&Math.abs(b+.08)<.14)||(b>.42&&Math.abs(a)<.61+b*.25)))tone=.88;
        }else if(shape==='ribbon'){
          if(Math.abs(a)<1.43&&Math.abs(b)<.28)tone=1-Math.abs(b)*2;
        }else if(shape==='speaker'){
          const cone=Math.hypot(a,b-.26),tweeter=Math.hypot(a,b+.56);
          const border=Math.max(Math.abs(a)/.67,Math.abs(b)/.95);
          if((border<1&&border>.91)||Math.abs(cone-.48)<.065||cone<.195||Math.abs(tweeter-.16)<.045)tone=1;
        }else if(r<1&&r>.08){
          tone=r<.31?1:.18+.43*Math.cos(r*42)**2+.38*Math.cos(Math.atan2(b,a)+.6)**8;
        }
        if(tone){
          points.push([a,b,tone]);
        }
      }
      dots.forEach((dot,i)=>{
        const k=Math.floor((i+.5)*points.length/count);
        [dot.x,dot.y,dot.tone]=points[k];
      });
    }
    function resize(){
      width=canvas!.clientWidth;height=canvas!.clientHeight;
      if(canvas!.width===Math.round(width*dpr)&&canvas!.height===Math.round(height*dpr)&&cycle>=0)return;
      canvas!.width=Math.round(width*dpr);canvas!.height=Math.round(height*dpr);
      context!.setTransform(dpr,0,0,dpr,0,0);
      if(!animate)draw();
    }
    function draw(){
      if(!visible||!inView)return;
      if(animate)frame=requestAnimationFrame(draw);
      const now=performance.now();
      if(animate&&now-last<1000/36)return;
      const dt=Math.min(.12,(now-last)/1000);
      last=now;elapsed+=dt;time+=dt*(activeRef.current?1.05:.62);
      const seq=Math.floor(elapsed/seconds),phase=elapsed%seconds;
      if(!liquid){
        if((!mode&&custom.current&&program.includes('custom')||mode==='custom'&&gif.current&&elapsed-sampled>.07)&&seq===cycle)assign(seq);
        if(mode==='clock'&&lastSecond!==Math.floor(Date.now()/1000))assign(seq);
        if(seq!==cycle){
          cycle=seq;
          const choices=program.filter(id=>id!=='art'||photo.current);
          if(plate&&choices[seq%choices.length]==='custom'){
            const id=gallery[cursor++%gallery.length];
            if(id!==currentId){currentId=id;custom.current=null;select(id)}
          }
          assign(seq);
        }
      }
      const ease=1-Math.exp(-5*dt);
      offsetX+=(pointerRef.current.x*25-offsetX)*ease;
      offsetY+=(pointerRef.current.y*13-offsetY)*ease;
      const cx=width*(plate?.5:.53)+offsetX,cy=height/2+offsetY;
      const unit=Math.min(height*(plate?.455:.427),width*(plate?.303:.265)),size=unit/side*((prefs?.waveSize??100)/100);
      const node=activeRef.current?getAnalyser?.():null;
      if(node){
        if(bins.length!==node.frequencyBinCount)bins=new Uint8Array(node.frequencyBinCount);
        node.getByteFrequencyData(bins);
      }
      let bass=0;
      for(let k=0;k<levels.length;k++){
        let peak=0;
        if(node){
          const low=Math.floor(2*Math.pow(300,k/17)),high=Math.ceil(2*Math.pow(300,(k+1)/17));
          for(let n=low;n<Math.min(high,bins.length);n++)peak=Math.max(peak,bins[n]/255);
        }
        const drift=.5+.24*Math.cos(k*1.72+elapsed*4)+.21*Math.sin(k*.7-elapsed*6);
        const value=node?.context.state==='running'?peak*.85+drift*.15:drift;
        levels[k]+=(value-levels[k])*(1-Math.exp(-dt*(value>levels[k]?28:7)));
        if(k<4)bass+=levels[k]/4;
      }
      beat=bass;
      const angle=elapsed*1.85,cos=Math.cos(angle),sin=Math.sin(angle);
      const ctx=context!;
      ctx.clearRect(0,0,width,height);ctx.fillStyle='#fff';
      if(plate){
        ctx.font='bold '+Math.max(5,unit*.048)+'px '+family;
        ctx.textAlign='center';ctx.textBaseline='middle';
      }
      if(!size)return;
      if(liquid){
        liquid.update(time,beat,offsetX/25,offsetY/13);
        liquid.paint(ctx,cx,cy,unit*Math.min(1.02,(prefs?.waveSize??100)/100));
        return;
      }
      for(const dot of dots){
        const {u,v,r,delay}=dot;
        const t=plate&&!mode?0:animate?smooth((phase-1.25-delay)/1.65)*smooth((seconds-phase-delay)/1.65):plate?1:0;
        const d=Math.max(.4,r);
        const edge=plate?1:.93+.32*fbm(u/d*.87,v/d*.87,time);
        let sx=plate?0:u*edge*(1.46+.12*Math.cos(time)),sy=v*edge;
        if(plate){
          const z=Math.sqrt(Math.max(0,1-r*r));
          const phi=Math.atan2(v,u)+time*.35+.32*z;
          const radius=r*(.95+.045*Math.cos(time*2.4+z*6)+beat*.065);
          sx=radius*Math.cos(phi);sy=radius*Math.sin(phi);
          if(phone&&!mode){
            const jitter=(delay-.325)*.36;
            sx=sx*(1.13+jitter)+dot.bend*.31;
            sy=sy*(.83+jitter)+.14*Math.sin(3*sx+time*2)+dot.bend*.46;
          }
          if(prefs?.orbStyle==='torus'){
            sx=(.76+.26*Math.cos(r*7+time))*Math.cos(phi);
            sy=.55*(.76+.26*Math.cos(r*7+time))*Math.sin(phi)+.23*Math.sin(r*7+time);
          }else if(prefs?.orbStyle==='ripple'){
            sx*=1.35;sy=sy*.6+.22*Math.sin(6*sx+time*3);
          }
        }
        const a=dot.x,b=dot.y;
        let tx=a,ty=b,lightTarget=dot.tone;
        if(t>0){
          switch(shape){
            case 'print': {
              if(illustration===0){
                tx*=.96+.04*Math.cos(elapsed*3)+.046*beat;
                ty+=.045*Math.sin(elapsed*3+Math.abs(a)*1.3);
              }else if(illustration===1){
                const spin=elapsed*.069;
                tx=a*Math.cos(spin)-b*Math.sin(spin);ty=b*Math.cos(spin)+a*Math.sin(spin);
              }else ty+=.027*Math.sin(elapsed*2+a);
              break;
            }
            case 'record':
              tx=a*cos-b*sin;ty=a*sin+b*cos;
              break;
            case 'bars':
              ty=b*(.13+.92*levels[Math.round(a*6)+8]);
              break;
            case 'notes':
              ty+=.092*Math.sin(elapsed*4+2*a);tx+=.045*Math.sin(elapsed*3+b);
              break;
            case 'headphones':
              tx*=1+(.022*Math.sin(elapsed*6)+beat*.05)*smooth(b+.6);
              ty+=.035*Math.sin(elapsed*3);
              break;
            case 'heart': {
              const pulse=.88+.09*beat+.045*Math.cos(elapsed*7);
              tx*=pulse;ty*=pulse;break;
            }
            case 'cassette': {
              const hub=Math.sign(a)*.56,rx=a-hub,ry=b+.08;
              if(Math.hypot(rx,ry)<.3){
                tx=hub+rx*cos-ry*sin;ty=ry*cos+rx*sin-.08;
                lightTarget*=.66+.34*Math.cos(6*Math.atan2(ry,rx));
              }
              break;
            }
            case 'ribbon':
              ty+=.44*Math.sin(a*4+elapsed*3)+.19*Math.sin(a*7-elapsed*4);
              break;
            case 'speaker':
              if(Math.hypot(a,b-.26)<.56){
                const scale=.87+.23*beat+.04*Math.sin(elapsed*9);
                tx*=scale;ty=.26+(b-.26)*scale;
              }
              break;
            case 'art':
              tx+=.014*Math.sin(elapsed*2+b*3);
              ty+=.012*Math.cos(elapsed*2+a*3);
          }
          // Keep the entire field floating, even at full assembly or in silence.
          tx+=.028*Math.sin(elapsed*2.1);
          ty+=.023*Math.cos(elapsed*1.7);
        }
        const dx=tx-sx,dy=ty-sy;
        const bend=4*t*(1-t)*dot.bend;
        const x=cx+unit*(sx+dx*t-bend*dy),y=cy+unit*(sy+dy*t+bend*dx);
        const light=(1-t)*(plate?.44+.49*Math.cos(8*r-time)**2:.03+.97*smooth((1-r)/.55))+t*lightTarget;
        ctx.globalAlpha=.16+.84*Math.sqrt(light);
        if(shape==='print'&&t>.1){
          const morph=smooth((t-.1)/.75);
          const glow=Math.max(0,Math.cos(a*4+b*3-elapsed*1.6))**18;
          ctx.globalAlpha=morph*(lightTarget?Math.min(1,.28+.76*lightTarget+.32*glow):0);
          if(ctx.globalAlpha>0)ctx.fillText('.:+*x%#@'[Math.min(7,Math.floor(lightTarget*5.6+delay*2.7+glow))],x,y);
          if(morph===1)continue;
          ctx.globalAlpha=1-morph;
        }
        ctx.beginPath();
        ctx.arc(x,y,size*(phone && !mode ? .42+delay*1.35 : 1.05-.12*t)*Math.sqrt(light),0,Math.PI*2);
        ctx.fill();
      }
    }
    let currentId=selected;
    refresh.current=()=>{if(!animate)draw()};
    const tick=!animate&&plate&&!liquid?setInterval(()=>{if(mode==='clock')draw()},1000):undefined;
    let inView=true,visible=false;
    const visibility=plate&&animate?new IntersectionObserver(([entry])=>{
      inView=entry.isIntersecting;
      cancelAnimationFrame(frame);
      if(inView&&visible)frame=requestAnimationFrame(draw);
    }):null;
    visibility?.observe(canvas);
    resize();
    const observer=new ResizeObserver(resize);observer.observe(canvas);
    const stop=watchForeground(active=>{
      visible=active;
      cancelAnimationFrame(frame);
      if(active&&inView)draw();
    });
    return ()=>{stop();clearInterval(tick);refresh.current=()=>{};visibility?.disconnect();observer.disconnect();cancelAnimationFrame(frame)};
  },[isLiquid,prefs?.fontFamily,pointerRef,animate,getAnalyser,plate,printScene,prefs?.orbStyle,prefs?.waveSize,prefs?.waveSeconds,prefs?.waveDisabled?.join(','),prefs?.waveImage,prefs?.waveText,prefs?.waveGallery?.join(',')]);
  return <canvas ref={canvasRef} className={className} aria-hidden="true" />;
}
