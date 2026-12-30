import {parseTtml} from './ttml';
import {timedParts,type LyricRow} from './components/SyncedLine';
import {cleanPlain,lyricLine} from '../electron/services/lyricText';
type Line=LyricRow;

// YRC carries absolute starts and independent durations in milliseconds.
export function parseYrc(raw:string):Line[]{
  const rows:Line[]=[];
  for(const line of raw.split(/\r?\n/)){
    const header=/^\[(\d+),(\d+)\]/.exec(line);
    if(!header)continue;
    const time=Number(header[1])/1000;
    const parts:NonNullable<Line['parts']>=[];
    const tags=[...line.matchAll(/\((\d+),(\d+),\d+\)/g)];
    for(const [i,tag] of tags.entries()){
      const text=line.slice(tag.index!+tag[0].length,tags[i+1]?.index);
      const start=Number(tag[1])/1000,end=start+Number(tag[2])/1000;
      if(!text.trim()){if(parts.length)parts[parts.length-1].text+=text;continue}
      if(!Number.isFinite(end)||start<(parts.at(-1)?.time??time)||end<=start)return [];
      parts.push({text,time:start,end});
    }
    if(!parts.length)continue;
    const end=Math.max(time+Number(header[2])/1000,parts.at(-1)!.end!);
    if(!Number.isFinite(end))return [];
    rows.push({time,end,text:parts.map(p=>p.text).join(''),parts});
  }
  return rows.sort((a,b)=>a.time-b.time);
}

export function parseLrc(raw: string): Line[] {
  if(/^\[\d+,\d+\]\(/m.test(raw))return parseYrc(raw);
  if(/^\s*</.test(raw))return parseTtml(raw);
  const lines: Line[] = [];
  const offset = Number(raw.match(/\[offset:\s*([+-]?\d+)\]/i)?.[1] ?? 0) / 1000;
  const seen = new Set<string>();
  const rests:number[]=[];
  for (const row of raw.split(/\r?\n/)) {
    const stamps = [...row.matchAll(/\[(\d+):(\d{2})(?:[.:](\d{1,3}))?\]/g)];
    const text = lyricLine(row.replace(/<\d+:\d+(?:\.\d+)?>/g,''));
    if (!text&&!stamps.length) continue;
    for (const stamp of stamps) {
      const fraction = stamp[3] ? Number(`0.${stamp[3].padEnd(3, '0')}`) : 0;
      const time = Math.max(0,Number(stamp[1]) * 60 + Number(stamp[2]) + fraction - offset);
      if(!text){if(!row.replace(/\[[^\]]+\]/g,"").trim()&&!/\[(?!\d+:)/.test(row))rests.push(time);continue;}
      // Дубли одной строки с тем же временем давали двойную подсветку.
      const key = `${time.toFixed(2)}|${text}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const base=Number(stamps[0][1])*60+Number(stamps[0][2])+Number('0.'+(stamps[0][3]||0));
      lines.push({ time, text, ...timedParts(row,base-time,time,text) });
    }
  }
  lines.sort((a,b)=>a.time-b.time);
  for(const time of rests){
    const row=lines[findActiveLine(lines,time)];
    if(row&&time>row.time&&time<(row.end??Infinity)){row.end=time;row.restAfter=true;}
  }
  return lines;
}

/**
 * Единственный активный индекс: последняя строка с time <= currentTime
 * (следующая при этом гарантированно позже currentTime).
 */
export function findActiveLine(lines: Line[], time: number): number {
  let low = 0, high = lines.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (lines[mid]!.time <= time) low = mid + 1;
    else high = mid;
  }
  return low - 1;
}

export function lyricRows(synced:string|null,plain:string|null,duration=0,estimate=false) {
  const timed=parseLrc(synced || plain || '');
  if(timed.length){
    const level=timed.some(l=>l.parts?.some((part,i,all)=>i>0&&!/\s$/.test(all[i-1].text)&&!/^\s/.test(part.text)))?'syllable':
      timed.some(l=>l.parts?.length)?'word':'line';
    return {timed:true,lines:timed,level};
  }
  const lines:Line[]=cleanPlain(plain || synced || '').split('\n').filter(Boolean).map(text=>({text,time:0}));
  if (!estimate || !lines.length || !Number.isFinite(duration) || duration<=0) return {timed:false,lines,level:"plain"};
  // Plain responses from bridges without server-side timing.
  const weights=lines.map(({text})=>4+Array.from(text.replace(/\s/g,'')).length);
  const intro=Math.min(10,duration*.05);
  const scale=(duration-intro-Math.min(8,duration*.04))/weights.reduce((a,b)=>a+b,0);
  let elapsed=0;
  lines.forEach((line,i)=>{line.time=intro+elapsed*scale; elapsed+=weights[i]!});
  return {timed:true,lines,level:"estimated"};
}

