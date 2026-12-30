import {useEffect,useRef} from 'react';
import {hz} from '../tone';

export function ResponsePlot({bands,animate,analyser}:{bands:number[];animate:boolean;analyser?:()=>AnalyserNode|null}){
 const ref=useRef<HTMLCanvasElement>(null);
 const current=useRef(bands);
 const key=bands.join(',');
 useEffect(()=>{
  const canvas=ref.current!,ctx=canvas.getContext('2d');
  if(!ctx||typeof OfflineAudioContext==='undefined')return;
  const rate=analyser?.()?.context.sampleRate??48000;
  const graph=new OfflineAudioContext(1,1,rate);
  const filters=hz.map((freq,i)=>{
   const f=graph.createBiquadFilter();
   f.type=i===0?'lowshelf':i===9?'highshelf':'peaking';
   f.frequency.value=Math.min(freq,rate*.47);
   f.Q.value=1.35;
   return f;
  });
  const points=181;
  const freq=Float32Array.from({length:points},(_,i)=>32*500**(i/(points-1)));
  const mag=new Float32Array(points),phase=new Float32Array(points),curve=new Float32Array(points);
  let frame=0,last=-100,fft=new Uint8Array(0);
  const render=(now:number)=>{
   if(now-last<32){frame=requestAnimationFrame(render);return}
   last=now;
   const w=canvas.clientWidth,h=canvas.clientHeight,scale=Math.min(devicePixelRatio,2);
   if(!w||!h)return;
   canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
   ctx.scale(scale,scale);
   const x=(i:number)=>w*(.05+.9*i/(points-1));
   const y=(db:number)=>h*(.5-db/32);
   const source=animate?analyser?.():null;
   if(source){
    if(fft.length!==source.frequencyBinCount)fft=new Uint8Array(source.frequencyBinCount);
    source.getByteFrequencyData(fft);
    ctx.fillStyle='rgba(153,196,255,.21)';
    for(let i=0;i<points;i+=3){
     const idx=Math.round(freq[i]*source.fftSize/source.context.sampleRate);
     const bar=h*.85*(fft[idx]??0)/255;
     ctx.fillRect(x(i),h-bar,Math.max(1,w/90),bar);
    }
   }
   ctx.lineWidth=1;
   for(const db of [-12,0,12]){
    ctx.strokeStyle=db===0?'#ffffff36':'#ffffff1c';
    ctx.beginPath();ctx.moveTo(0,y(db));ctx.lineTo(w,y(db));ctx.stroke();
   }
   curve.fill(0);
   let moving=false;
   current.current=bands.map((v,i)=>{
    const delta=v-current.current[i];
    if(!animate||Math.abs(delta)<.035)return v;
    moving=true;return current.current[i]+.38*delta;
   });
   filters.forEach((f,i)=>{
    f.gain.value=current.current[i];
    f.getFrequencyResponse(freq,mag,phase);
    for(let j=0;j<points;j++)curve[j]+=20*Math.log10(Math.max(.0001,mag[j]));
   });
   ctx.beginPath();
   curve.forEach((v,i)=>ctx.lineTo(x(i),y(v)));
   ctx.strokeStyle='#c1e3ff';ctx.lineWidth=2;ctx.stroke();
   ctx.lineTo(x(points-1),h);ctx.lineTo(x(0),h);ctx.closePath();
   const g=ctx.createLinearGradient(0,0,0,h);g.addColorStop(0,'#89bfff88');g.addColorStop(1,'#73abff03');ctx.fillStyle=g;ctx.fill();
   ctx.fillStyle='#fff';
   for(let i=0;i<points;i+=20){ctx.beginPath();ctx.arc(x(i),y(curve[i]),2.6,0,Math.PI*2);ctx.fill()}
   if(moving||source)frame=requestAnimationFrame(render);
  };
  const observer=new ResizeObserver(()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(render)});
  observer.observe(canvas);
  return ()=>{observer.disconnect();cancelAnimationFrame(frame)};
 },[key,animate,analyser]);
 return <canvas className="eq-plot" ref={ref} aria-label="Частотная характеристика эквалайзера" role="img"/>;
}
