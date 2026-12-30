import {useLayoutEffect,useRef} from 'react';

export type TimedPart={text:string;time:number;end?:number};
export type LyricRow={time:number;text:string;parts?:TimedPart[];end?:number;fillEnd?:number;restAfter?:boolean;backing?:LyricRow[]};

// Enhanced LRC boundaries can split a word. Keep the spaces in the source.
export function timedParts(raw:string,offset:number,start:number,text:string){
  const tags=[...raw.matchAll(/<(\d+):(\d{2})(?:\.(\d{1,3}))?>/g)];
  if(!tags.length)return {};
  const time=(m:RegExpMatchArray)=>Number(m[1])*60+Number(m[2])+Number('0.'+(m[3]||0))-offset;
  const parts:TimedPart[]=[];
  const prefix=raw.slice(0,tags[0].index).replace(/\[[^\]]+\]/g,'').trimStart();
  if(prefix.trim())parts.push({text:prefix,time:start});
  for(const [i,m] of tags.entries()){
    const chunk=raw.slice(m.index!+m[0].length,tags[i+1]?.index);
    const at=time(m);
    if(at<(parts.at(-1)?.time??start)-.02)return {};
    if(chunk.trim())parts.push({text:chunk,time:at});
    else if(parts.length){
      // A time marker followed by silence closes the preceding word.
      const last=parts[parts.length-1];
      if(at>last.time&&last.end==null)last.end=at;
      last.text+=chunk;
    }
  }
  if(!parts.length||parts.map(p=>p.text).join('').replace(/\s+/g,' ').trim()!==text)return {};
  const tail=time(tags[tags.length-1]);
  return {parts,end:tail>parts[parts.length-1].time?tail:undefined};
}

export type FillMarks=Record<string,number>;
export const markKey=(line:LyricRow)=>JSON.stringify([Math.round(line.time*1000),line.text]);

// Keep the line active during the rest after the vocal. Only estimate the
// visual fill when the source has no timed words or explicit ending.
export function lineWindow(lines:LyricRow[],i:number,total:number,marks?:FillMarks){
  const line=lines[i];
  if(!line)return;
  const end=line.end??lines[i+1]?.time??(total>line.time?total:line.time+4);
  if(line.parts?.length)return {...line,end};
  const marked=marks?.[markKey(line)];
  const span=Math.max(0,end-line.time);
  const letters=Array.from(line.text.replace(/[^\p{L}\p{N}]/gu,''));
  const units=letters.reduce((n,c)=>n+(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(c)?2.4:1),0);
  const phrase=Math.max(.85,.26+units*.105);
  // A sparse multi-word phrase leaves room for rests between attacks.
  // Never stretch the last lyric into the outro, or across an explicit rest.
  const words=line.text.match(/\S+\s*/gu)??[];
  if(marked==null&&line.end==null&&lines[i+1]&&words.length>=2&&words.length<=6&&
     span>=4.5&&span<=12&&span/words.length>=1.15&&span>phrase*2.6){
    const step=span/words.length;
    const sweep=words.map((text,index)=>{
      const time=line.time+step*index;
      const voice=Math.max(.35,Array.from(text.trim()).length*.14);
      return {text,time,end:time+Math.min(step*.8,voice)};
    });
    return {...line,end,parts:sweep};
  }
  const auto=line.end!=null&&!line.restAfter?line.end:line.time+Math.min(span*.9,phrase);
  const fillEnd=marked!=null&&marked>line.time?Math.min(marked,end):auto;
  return {...line,end,fillEnd};
}

export function SyncedLine({row,position,playing,motion=true,rate=1,read,compact=false}:{
  row:LyricRow;position:number;playing:boolean;motion?:boolean;rate?:number;read?:()=>number;compact?:boolean
}){
  const ref=useRef<HTMLSpanElement>(null);
  const reader=useRef(read);
  reader.current=read;
  const anchor=useRef({position,at:performance.now()});
  if(position!==anchor.current.position||!playing)anchor.current={position,at:performance.now()};
  const end=row.fillEnd??row.end??row.time+4;
  // A line-only LRC has no word timestamps. Approximate the visual sweep only,
  // leaving the provider's timing level and source data unchanged.
  const words=row.text.match(/\S+\s*/gu)??[row.text];
  const weights=words.map(word=>Math.max(1,Array.from(word.trim()).length));
  const length=weights.reduce((sum,n)=>sum+n,0);
  let cursor=0;
  const parts:TimedPart[]=row.parts??words.map((text,i)=>{
    const time=row.time+(end-row.time)*cursor/length;
    cursor+=weights[i];
    return {text,time};
  });
  useLayoutEffect(()=>{
    const node=ref.current;
    if(!node)return;
    const tokens=Array.from(node.children) as HTMLElement[];
    let frame=0,last=-1,travel=0;
    const paint=()=>{
      const base=anchor.current;
      const t=reader.current?.()??(base.position+(playing?Math.min(.3,(performance.now()-base.at)/1000)*rate:0));
      let active=0;
      for(let i=0;i<tokens.length;i++){
        const token=tokens[i],part=parts[i];
        const windowEnd=part.end??parts[i+1]?.time??end;
        const span=windowEnd-part.time;
        // Start-only enhanced LRC: finish short words before long gaps.
        const duration=Math.max(.02,row.parts&&part.end==null&&span>1.3
          ?Math.min(span,Math.max(.55,Array.from(part.text.trim()).length*.18)):span);
        const ratio=Math.min(1,Math.max(0,(t-part.time)/duration));
        const stage=ratio===1?'past':ratio>0?'live':'future';
        if(token.dataset.state!==stage)token.dataset.state=stage;
        if(stage==='live')token.style.setProperty('--fill',(ratio*100).toFixed(1)+'%');
        if(t>=part.time)active=i;
      }
      if(compact&&last!==active&&node.parentElement){
        const width=node.parentElement.clientWidth;
        const word=tokens[active];
        travel=Math.max(0,Math.min(node.scrollWidth-width,word.offsetLeft+word.offsetWidth/2-width/2));
        node.style.transform='translateX('+-travel+'px)';
        last=active;
      }
      if(playing&&motion)frame=requestAnimationFrame(paint);
    };
    paint();
    return ()=>cancelAnimationFrame(frame);
  },[row.text,row.time,row.parts,end,playing,motion,rate,compact,playing&&motion?0:position]);
  return <span ref={ref} className="sync-line" data-compact={compact} data-motion={motion}>{parts.map((p,i)=>
    <span key={i} className="sync-part">{p.text}</span>)}</span>
}
