import {lyricsFor} from '../lyricsCache';
import {memo,useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {usePosition} from './usePosition';
import {BlurText,revealWords} from '../components/LyricBlurText';
import {cleanPlain} from '../../electron/services/lyricText';
import type {PlayerApi} from '../hooks/usePlayer';
import type {Track,Settings} from '../types';
import {speed} from '../tone';
import {watchForeground} from '../foreground';
import {phrases,phraseAt,fillAt,type Phrase} from './lyricTiming';


type Props={track:Track;player:PlayerApi;settings:Settings;idle:boolean};
const Lines=memo(function Lines({rows}:{rows:Phrase[]}){
  return <>{rows.map(({cues,enhanced},i)=><button key={i} data-row={i}
    aria-description={enhanced?'Синхронизация по меткам':'Приблизительная подсветка по времени строки'}>
    {cues.map(({text},j)=><span key={j}>{text}</span>)}
  </button>)}</>;
});

export function PhoneLyrics({track,player,settings:s,idle}:Props){
  const [lyrics,setLyrics]=useState<{synced:string;plain:string}>();
  const view=useRef<HTMLDivElement>(null);
  const duration=player.duration||track.duration;
  const delay=s.karaokeDelay??0;
  const {readPosition,isPlaying}=player;
  const {currentTime}=usePosition(player,isPlaying);
  const rate=speed(s.tempo);
  const motion=s.karaokeMotion!==false&&s.animations!=='none'&&!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  useEffect(()=>{
    let live=true;
    if(player.loading)return;
    lyricsFor(track).then(({synced,plain})=>{
      if(live)setLyrics({synced:synced||'',plain:cleanPlain(plain||synced||'')});
    }).catch(()=>{if(live)setLyrics({synced:'',plain:''})});
    return ()=>{live=false};
  },[track.id,player.loading]);
  const rows=useMemo(()=>phrases(lyrics?.synced||'',duration),[lyrics,duration]);
  const manual=useRef(false);
  const revealed=useRef<Phrase | undefined>(undefined);
  const resume=useRef<number | undefined>(undefined);
  const focusLine=useRef<(instant?:boolean)=>void>(()=>{});
  function browse(){
    if(!rows.length)return;
    manual.current=true;
    clearTimeout(resume.current);
    resume.current=window.setTimeout(()=>{manual.current=false;focusLine.current()},4000);
  }
  useEffect(()=>()=>clearTimeout(resume.current),[]);

  // Timed text stays in one viewport. Only the fade boundaries and the
  // scroll destination move when the controls disappear.
  useLayoutEffect(()=>{focusLine.current()},[idle]);
  useLayoutEffect(()=>{
    const box=view.current!;
    const screen=box.parentElement!;
    const header=screen.querySelector('header')!,footer=screen.querySelector('footer')!;
    function measure(){
      box.style.setProperty('--lyrics-head',header.offsetHeight+'px');
      box.style.setProperty('--lyrics-foot',footer.offsetHeight+'px');
      focusLine.current(true);
    }
    const observer=new ResizeObserver(measure);
    observer.observe(header);observer.observe(footer);measure();
    return ()=>observer.disconnect();
  },[]);

  useLayoutEffect(()=>{
    const box=view.current!;
    if(!rows.length)return;
    const buttons=box.querySelectorAll<HTMLButtonElement>('button');
    let index=-2,scrollFrame=0;
    function center(instant=false){
      cancelAnimationFrame(scrollFrame);
      if(manual.current)return;
      const line=buttons[Math.max(0,index)];
      const immersive=box.dataset.immersive==='true';
      const head=immersive?0:parseFloat(box.style.getPropertyValue('--lyrics-head'))||0;
      const foot=immersive?0:parseFloat(box.style.getPropertyValue('--lyrics-foot'))||0;
      const height=Math.max(1,box.clientHeight-head-foot);
      const target=line.offsetTop+Math.min(line.offsetHeight/2,height*.23)-height*.39-head;
      const from=box.scrollTop;
      if(instant||!motion){box.scrollTop=target;return}
      const begin=performance.now();
      function slide(now:number){
        if(manual.current)return;
        const t=Math.min(1,Math.max(0,(now-begin)/470));
        box.scrollTop=from+(target-from)*(1-(1-t)**4);
        if(t<1)scrollFrame=requestAnimationFrame(slide);
      }
      scrollFrame=requestAnimationFrame(slide);
    }
    focusLine.current=center;
    const observer=new ResizeObserver(()=>center(true));
    observer.observe(box);
    function depth(at:number,clear:boolean){
      const anchor=Math.max(0,at);
      for(let i=Math.max(0,anchor-7);i<=Math.min(rows.length-1,anchor+7);i++){
        const line=buttons[i];
        if(clear){line.removeAttribute('style');line.removeAttribute('aria-current');continue}
        const d=Math.abs(i-anchor);
        if(i===at)line.setAttribute('aria-current','true');
        line.style.opacity=String(i===at?1:Math.max(.26,.65-d*.065));
        line.style.filter=d<=1?'none':'blur('+Math.min(s.karaokeBlur??3,(d-1)*.52)+'px)';
      }
    }
    let previous=-Infinity,activeWord=-1;
    let stopReveal: (()=>void) | undefined;
    function paint(position:number){
      const time=position-delay;
      const next=phraseAt(rows,time);
      const seek=Math.abs(time-previous)>1.2;
      if(next!==index){
        if(index!==-2)depth(index,true);
        activeWord=-1;index=next;depth(index,false);
        stopReveal?.();
        if(motion && index>=0 && revealed.current!==rows[index])stopReveal=revealWords(buttons[index]);
        revealed.current=rows[index];
        center(seek);
      }
      previous=time;
      if(index<0)return;
      const words=buttons[index].children;
      const cues=rows[index].cues;
      let lo=0,hi=cues.length;
      while(lo<hi){
        const mid=(lo+hi)>>>1;
        if(cues[mid].end<=time)lo=mid+1;else hi=mid;
      }
      // A seek can cross several words. Ordinary frames touch just one.
      const first=activeWord<0?0:Math.min(lo,activeWord);
      const last=activeWord<0?cues.length-1:Math.min(cues.length-1,Math.max(lo,activeWord));
      for(let j=first;j<=last;j++){
        const word=words[j] as HTMLElement;
        const percent=(100*fillAt(cues[j],time)).toFixed(2)+'%';
        if(word.style.getPropertyValue('--sung')!==percent)word.style.setProperty('--sung',percent);
      }
      activeWord=lo;
    }
    // Media3 reports position every 450 ms. Only interpolate within one
    // heartbeat; pause, seek and rate changes always re-anchor to the player.
    let frame=0,sample=NaN,stamp=0,lastPaint=-Infinity;
    function tick(now:number){
      if(isPlaying&&now-lastPaint<1000/120-0.2){frame=requestAnimationFrame(tick);return}
      lastPaint=now;
      const actual=readPosition()??currentTime;
      if(sample!==actual){sample=actual;stamp=now}
      const elapsed=window.lotusNative&&isPlaying?Math.min(500,Math.max(0,now-stamp)):0;
      paint(sample+elapsed*rate/1000);
      if(isPlaying)frame=requestAnimationFrame(tick);
    }
    const unwatch=watchForeground(active=>{
      cancelAnimationFrame(frame);cancelAnimationFrame(scrollFrame);
      if(active){sample=NaN;tick(performance.now())}
    });
    return ()=>{
      focusLine.current=()=>{};unwatch();observer.disconnect();cancelAnimationFrame(frame);cancelAnimationFrame(scrollFrame);
      stopReveal?.();
      if(index!==-2)depth(index,true);
    };
  },[rows,delay,rate,readPosition,isPlaying,motion,s.karaokeBlur,isPlaying?0:currentTime]);

  return <div ref={view} className="ph-lyrics" data-motion-enabled={motion} data-immersive={idle}
    data-timed={!!rows.length} onTouchMove={browse} onWheel={browse} onKeyDown={browse}
    onClick={e=>{
      const button=(e.target as Element).closest<HTMLButtonElement>('button[data-row]');
      if(!button||!duration)return;
      manual.current=false;
      clearTimeout(resume.current);
      player.seek(Math.min(1,Math.max(0,(rows[Number(button.dataset.row)].time+delay)/duration)));
      focusLine.current();
    }}>
    {rows.length?<Lines rows={rows}/>:<p>{lyrics?.plain
      ? lyrics.plain.split('\n').map((text,i)=><span className="block" key={i}><BlurText text={text} motion={motion}/></span>)
      : lyrics?'Текст пока недоступен':'Ищем текст…'}</p>}
  </div>;
}


