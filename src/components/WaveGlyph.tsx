import {useEffect,useRef} from 'react';
import type {WaveStyleId} from '../wave';

// A small implicit surface per style. The depth field is composited before
// lighting so that lobes join continuously, including at self-intersections.
const pigments={
 auto:[202,214,233],rap:[238,151,68],alt:[171,125,236],heavy:[146,169,193],
 rock:[232,97,74],indie:[157,196,110],quiet:[127,177,226],dance:[226,112,189],
 electro:[66,186,225],soul:[76,190,168],pop:[247,138,159],folk:[211,143,97],
 score:[225,188,112],piano:[220,206,188]
} as const;
type Kind=keyof typeof pigments & (WaveStyleId|'auto');
const {sin,cos,sqrt,max,min,PI}=Math;
const N=96,TAU=2*PI;
type Blob=(x:number,y:number,z:number,r:number)=>void;

function sculpt(kind:Kind,t:number,blob:Blob){
 const loop=(n:number,point:(u:number,i:number)=>void)=>{
  for(let i=0;i<n;i++)point(TAU*i/n,i);
 };
 switch(kind){
  case 'auto':
   blob(0,0,0,.61);
   loop(7,u=>blob(.48*cos(u),.44*sin(u),.26*sin(2*u+t),.29+.12*sin(3*u+t)));
   break;
  case 'rap':
   loop(72,u=>{const r=.49+.14*cos(3*u+t);blob(r*cos(u),r*sin(u),.38*sin(3*u+t),.23+.065*sin(3*u-t))});
   break;
  case 'alt':
   loop(118,u=>{const r=.52+.21*cos(3*u);blob(r*cos(2*u),r*sin(2*u),.33*sin(3*u),.125+.025*cos(6*u+t))});
   break;
  case 'rock':
   blob(0,0,0,.38);
   loop(11,u=>{for(let j=0;j<12;j++){
    const d=j/12,r=.25+d*(.48+.12*sin(4*u+t));
    blob(r*cos(u+.19*d),r*sin(u+.19*d),.42*sin(4*u+t)*d,.175*(1-d)+.02);
   }});
   break;
  case 'indie':
   loop(5,u=>loop(22,v=>{
    const d=.41+.29*cos(v),k=u+.22*sin(v);
    blob(d*cos(k),d*sin(k),.24*sin(v+t+u),.16+.065*cos(v));
   }));
   break;
  case 'heavy':
   for(const axis of [0,1,2])loop(48,u=>{
    const x=.62*cos(u),y=.62*sin(u),r=.145+.05*sin(4*u+t);
    if(axis===0)blob(x,y,0,r);else if(axis===1)blob(0,x,y,r);else blob(y,0,x,r);
   });
   break;
  case 'quiet':
   loop(3,(u,i)=>blob(.49*cos(u),.45*sin(u),.22*sin(t+u),.32+.09*sin(t+i*2)));
   blob(.12*sin(t),0,.14,.33);
   break;
  case 'electro':
   for(let j=-2;j<=2;j++)loop(40,u=>{
    const r=.57-.055*j*j+.055*sin(3*u+j+t);
    blob(r*cos(u),.285*j+.085*sin(2*u+t+j),r*sin(u),.095);
   });
   break;
  case 'dance':
   loop(120,u=>{const r=.5+.19*cos(5*u+t);
    blob(r*cos(u),r*sin(u),.26*sin(5*u+t),.12+.05*(1+sin(5*u+t)));
   });
   break;
  case 'score':
   loop(96,u=>{const r=.28+.058*u;blob(r*cos(2*u),r*sin(2*u),.19*(u-PI),.075+.028*u)});
   break;
  case 'folk':
   loop(8,u=>loop(14,v=>{const a=u+.45*cos(v),r=.48+.21*cos(v);
    blob(r*cos(a),r*sin(a),.31*sin(v+u+t),.12+.05*sin(v));
   }));
   break;
  case 'pop':
   loop(12,(u,i)=>{const a=i*2.4,r=.64*sqrt(i/12);
    blob(r*cos(a),r*sin(a),.34*cos(3*u+t),.2+.08*sin(4*u-t))});
   break;
  case 'soul':
   loop(90,u=>blob(.65*cos(u),.42*sin(2*u+t*.36),.48*sin(u),.17+.08*sin(2*u+t)));
   break;
  case 'piano':
   for(let j=0;j<7;j++)loop(16,u=>{
    const a=j*.33+t*.22,x=.45*cos(u);
    blob(x*cos(a),.2*(j-3)+.09*sin(u),x*sin(a),.13);
   });
 }
}

function renderer(canvas:HTMLCanvasElement,kind:Kind){
 const ctx=canvas.getContext('2d')!;
 const image=ctx.createImageData(N,N),pixels=image.data,depth=new Float32Array(N*N);
 const color=pigments[kind],phase=Object.keys(pigments).indexOf(kind)*.73;
 return (t:number)=>{
  depth.fill(-100);pixels.fill(0);
  const a=.23*t+phase,b=.36+.23*sin(t*.51+phase),c=.29*sin(t*.39+phase);
  const ca=cos(a),sa=sin(a),cb=cos(b),sb=sin(b),cc=cos(c),sc=sin(c);
  sculpt(kind,t,(x,y,z,r)=>{
    const u=x*cc+z*sc,v=z*cc-x*sc,w=y*cb-v*sb;
    const px=48+45*(u*ca-w*sa),py=48+45*(u*sa+w*ca),pz=45*(v*cb+y*sb),radius=r*45;
    for(let j=max(1,Math.ceil(py-radius));j<=min(N-2,py+radius);j++){
     const rr=radius*radius-(j-py)**2;
     const span=sqrt(rr);
     for(let i=max(1,Math.ceil(px-span));i<=min(N-2,px+span);i++){
      const index=j*N+i,front=pz+sqrt(max(0,rr-(i-px)**2)),prev=depth[index];
      const blend=max(0,1-Math.abs(front-prev)/3.2);
      depth[index]=max(prev,front)+.8*blend*blend;
     }
    }
  });
  for(let j=1;j<N-1;j++)for(let i=1;i<N-1;i++){
   const k=j*N+i,z=depth[k];if(z===-100)continue;
   const x=(depth[k-1]-depth[k+1])*.5,y=(depth[k-N]-depth[k+N])*.5;
   const inv=1/sqrt(x*x+y*y+1);
   const soft=max(0,(-.48*x-.64*y+.6)*inv),rim=(1-inv)**2;
   const spec=max(0,(-.28*x-.41*y+.865)*inv)**22;
   const light=(.29+.78*soft+.38*rim)*(.87+z*.007);
   const shine=156*spec+58*rim+max(0,(.72*x+.61*y+.32)*inv)**6*74;
   for(let h=0;h<3;h++)pixels[k*4+h]=color[h]*light+shine;
   pixels[k*4+3]=255;
  }
  ctx.putImageData(image,0,0);
 };
}

export function WaveGlyph({kind}:{kind:Kind}){
 const ref=useRef<HTMLCanvasElement>(null);
 useEffect(()=>{
  const canvas=ref.current!,button=canvas.closest('button')!;
  const draw=renderer(canvas,kind);
  const media=matchMedia('(prefers-reduced-motion: reduce)');
  let frame=0,last=0,visible=false;
  const tick=(now:number)=>{
   const active=button.matches(':hover,:focus-visible,[aria-pressed=true]');
   if(now-last>(active?35:115)){last=now;draw(now*.00078)}
   frame=requestAnimationFrame(tick);
  };
  const sync=()=>{
   cancelAnimationFrame(frame);
   if(visible&&!media.matches&&canvas.closest('[data-animate=true]'))frame=requestAnimationFrame(tick);
  };
  draw(0);
  const observer=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;sync()});
  observer.observe(canvas);media.addEventListener('change',sync);
  return ()=>{observer.disconnect();cancelAnimationFrame(frame);media.removeEventListener('change',sync)};
 },[kind]);
 return <canvas className="wave-object" ref={ref} width={N} height={N} aria-hidden="true"/>;
}
