import {lyricLine} from '../../electron/services/lyricText';

type Cue={text:string;start:number;end:number};
export type Phrase={time:number;cues:Cue[];enhanced:boolean};

function seconds(stamp:RegExpMatchArray){
  return Number(stamp[1])*60+Number(stamp[2])+Number('0.'+(stamp[3]||0));
}

// Preserve enhanced LRC boundaries, including empty markers for vocal rests.
// Untimed runs are divided by glyph count, never by the screen width.
export function phrases(raw:string,duration:number):Phrase[]{
  const offset=Number(raw.match(/\[offset:\s*([+-]?\d+)\]/i)?.[1]??0)/1000;
  const rows:{time:number;body:string;shift:number}[]=[];
  const seen=new Set<string>();
  for(const row of raw.split(/\r?\n/)){
    const tags=[...row.matchAll(/\[(\d+):(\d\d)(?:[.:](\d{1,3}))?\]/g)];
    if(!tags.length)continue;
    const body=lyricLine(row);
    for(const tag of tags){
      const time=Math.max(0,seconds(tag)-offset);
      const key=time+'|'+body;
      if(seen.has(key))continue;
      seen.add(key);
      rows.push({time,body,shift:seconds(tag)-seconds(tags[0])-offset});
    }
  }
  rows.sort((a,b)=>a.time-b.time);
  const result:Phrase[]=[];
  rows.forEach(({time,body,shift},i)=>{
    if(!body)return;
    const marks=[...body.matchAll(/<(\d+):(\d\d)(?:[.:](\d{1,3}))?>/g)];
    const limit=rows[i+1]?.time??(duration>time?duration:time+5);
    const cues:Cue[]=[];
    let cursor=0,start=time,space=false;
    function segment(end:number,text:string){
      const words=text.match(/\S+/gu)??[];
      const length=words.reduce((sum,w)=>sum+Array.from(w).length,0);
      let count=0;
      words.forEach((word,n)=>{
        const at=start+(end-start)*count/length;
        count+=Array.from(word).length;
        const gap=cues.length&&(n||space||/^\s/.test(text));
        cues.push({text:(gap?' ':'')+word,start:at,end:start+(end-start)*count/length});
      });
      if(text)space=/\s$/.test(text);
      start=end;
    }
    for(const mark of marks){
      segment(Math.max(start,Math.min(limit,seconds(mark)+shift)),body.slice(cursor,mark.index));
      cursor=mark.index!+mark[0].length;
    }
    segment(Math.max(limit,start),body.slice(cursor));
    if(cues.length)result.push({time,cues,enhanced:!!marks.length});
  });
  return result;
}

export function phraseAt(rows:Phrase[],position:number){
  let low=0,high=rows.length;
  while(low<high){
    const mid=(low+high)>>>1;
    if(rows[mid].time<=position)low=mid+1;else high=mid;
  }
  return low-1;
}

export function fillAt(cue:Cue,position:number){
  return position<cue.start?0:position>=cue.end?1:(position-cue.start)/(cue.end-cue.start);
}
