import type {LyricRow,TimedPart} from './components/SyncedLine';

// TTML media time. Reject frame and tick expressions without a known timebase.
export function mediaTime(value:string|null){
  if(!value)return undefined;
  const offset=/^(\d+(?:\.\d+)?)(ms|s|m|h)$/.exec(value);
  if(offset)return Number(offset[1])*({ms:.001,s:1,m:60,h:3600}[offset[2]]??1);
  const clock=/^(?:(\d+):)?(\d{1,2}):(\d{2}(?:\.\d+)?)$/.exec(value);
  if(clock)return Number(clock[1]||0)*3600+Number(clock[2])*60+Number(clock[3]);
}
export function parseTtml(raw:string):LyricRow[]{
  if(/<!DOCTYPE|<!ENTITY/i.test(raw))return [];
  const doc=new DOMParser().parseFromString(raw,'application/xml');
  if(doc.documentElement.localName!=='tt'||doc.getElementsByTagNameNS('*','parsererror').length)return [];
  const rows:LyricRow[]=[];
  for(const p of doc.getElementsByTagNameNS('*','p')){
    let start=mediaTime(p.getAttribute('begin'));
    const dur=mediaTime(p.getAttribute('dur'));
    const stop=mediaTime(p.getAttribute('end'))??(start!=null&&dur!=null?start+dur:undefined);
    let text='';
    const parts:TimedPart[]=[];
    const backing:LyricRow[]=[];
    function walk(node:Node,bg=false,at=start,end=stop,marked=false){
      if(node.nodeType===3){
        const word=(node.nodeValue??'').replace(/\s+/g,' ');
        if(bg){
          if(word.trim()&&at!=null)backing.push({text:word,time:at,end});
        }else{
          text+=word;
          if(marked&&at!=null&&word.trim())parts.push({text:word,time:at,end});
          else if(parts.length&&!word.trim())parts[parts.length-1].text+=word;
        }
        return;
      }
      const el=node as Element;
      if(el.localName==='br'){text+=' ';return}
      const role=el.getAttribute('ttm:role')??el.getAttribute('role');
      if(role==='x-translation'||role==='x-roman')return;
      const begin=mediaTime(el.getAttribute('begin'));
      const t=begin??at;
      const duration=mediaTime(el.getAttribute('dur'));
      const until=mediaTime(el.getAttribute('end'))??(duration!=null&&t!=null?t+duration:undefined);
      for(const child of el.childNodes)walk(child,bg||role==='x-bg',t,until,marked||(el!==p&&begin!=null));
    }
    walk(p);
    start??=parts[0]?.time;
    if(start==null||!text.trim()||stop!=null&&stop<=start)continue;
    const valid=parts.length&&parts.map(v=>v.text).join('').trim()===text.trim()&&
      parts.every((v,i)=>v.time>=(parts[i-1]?.time??start!)&&(v.end==null||v.end>v.time));
    rows.push({time:start,end:stop??parts.at(-1)?.end,text:text.trim(),
      parts:valid?parts:undefined,backing:backing.length?backing:undefined});
  }
  return rows.sort((a,b)=>a.time-b.time);
}
