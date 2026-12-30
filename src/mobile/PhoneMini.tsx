import {AnimatePresence,motion} from 'motion/react';
import {useReducedMotion} from '../components/beta-ui/useReducedMotion';
import {playerSurface,trackPress} from './trackPress';
import lotus from '../assets/lotus.png';
import { PreviewDots } from '../components/PreviewDots'
import {RubberSegment} from '../components/beta-ui/RubberSegment'
import {usePreviewClock} from './usePreviewClock';
import {useState,type CSSProperties,type Ref,type HTMLAttributes} from 'react';
import {usePosition} from './usePosition';
import {ArtistAvatar} from '../components/ArtistAvatar';
import {TrackCover} from '../components/TrackCover';
import {DislikeIcon,PlayIcon,PauseIcon,NextIcon,HeartIcon,MoreIcon,QueueIcon} from '../components/icons';
import type {PlayerApi} from '../hooks/usePlayer';
import type {PlayerAction} from '../components/FullPlayer';
import type {Track,Settings} from '../types';
import {formatTime} from '../utils';

type MiniProps={
 p:PlayerApi;s:Settings;liked:boolean;action:(id:PlayerAction,t:Track)=>void;
 open:()=>void;queue:()=>void;more:()=>void;swipe:HTMLAttributes<HTMLDivElement>;core?:Ref<HTMLButtonElement>
};

export function PhoneMini({p,s,liked,action,open,queue,more,swipe,core}:MiniProps){
 const t=p.current;
 if(!t)return null;
 return <MiniFace player={p} s={s} track={t} liked={liked} currentTime={p.currentTime} progress={p.progress}
   loading={p.loading} playing={p.isPlaying} sample={p.via==='Фрагмент Apple Music'}
   swipe={(s.miniSwipe??s.phoneSwipe??true)?swipe:undefined} core={core}
   open={open} queue={queue} more={more} next={()=>void p.next()} toggle={()=>void p.toggle()}
   like={()=>action('like',t)} hide={()=>action('hide',t)}/>
}

type Face=Omit<MiniProps,'p'|'action'|'swipe'>&{
 player?:PlayerApi;track?:Track;playing:boolean;progress:number;currentTime:number;sample?:boolean;loading?:boolean;preview?:boolean;
 swipe?:MiniProps['swipe'];toggle:()=>void;next:()=>void;like:()=>void;hide:()=>void
};

function MiniFace({player,track:t,s,playing,progress:value,currentTime,sample,loading=false,preview,liked,core,open,swipe,queue,more,next,like,hide,toggle}:Face){
 const cover=s.customCoverEnabled&&s.customCover?s.customCover:t?.artwork||(preview?lotus:undefined);
 const reduced=useReducedMotion();
 const lead=t?.artist.split(/\s+(?:feat\.?|ft\.?|x|&)\s+|,\s+/i)[0].trim();
 const modes:readonly string[]=s.miniModes??(s.miniProgress?['line','fill']:['line']);
 const live=player?.nativeClock?player:undefined;
 const round=s.miniRound||s.miniLayout==='vinyl';
 const radius=round?20:Math.min(20,Math.max(0,s.coverRadius??12));
 const size=Math.max(40,Math.min(64,s.miniCoverSize??52));
 const buttons=s.miniButtons;
 const count=[buttons?.like!==false,buttons?.next!==false,buttons?.dislike,buttons?.queue,s.miniMore!==false].filter(Boolean).length;
 const width=s.miniWidth??(!s.miniLayout||['classic','studio'].includes(s.miniLayout)?100:94);
 return <div {...swipe} {...playerSurface} className={'ph-mini dock-face '+(preview?'dock-demo':'dock-live')} data-running={playing}
   data-fill={s.miniFill} data-layout={s.miniLayout} style={{
    '--mini-alpha':(s.miniOpacity??86)/100,'--thumb-size':size+'px','--mini-h':Math.max(size+12,58,Math.min(82,s.miniHeight??68))+'px',
    '--mini-r':(s.miniRadius??(s.miniLayout==='classic'?15:24))+'px','--phone-width':Math.max(82,Math.min(100,width))+'%',
    '--min-face':(size+118+count*40+(s.miniTime?34:0))+'px',
    backdropFilter:s.miniBlur===false?'none':undefined
   } as CSSProperties} onClick={e=>{if(!(e.target as Element).closest('button'))open()}}>
  <button {...trackPress(preview?undefined:t,false)} ref={core} aria-label="Развернуть плеер" onClick={open}>
   <span className="ph-thumb" data-ring={modes.includes('ring')} style={{'--thumb-radius':round?'50%':radius+'px'} as CSSProperties}>
    <TrackCover thumbnail key={cover} src={cover} className="dock-target shrink-0"/>
    {modes.includes('ring')&&<svg aria-hidden="true" viewBox="0 0 46 46" fill="none" strokeWidth="2.5">
     <rect x="1.5" y="1.5" width="43" height="43" rx={radius+1.5} stroke="currentColor" opacity=".16"/>
     <Position player={live} value={value}>{progress=><rect x="1.5" y="1.5" width="43" height="43" rx={radius+1.5} stroke="currentColor" pathLength="100" strokeDasharray="100" strokeDashoffset={100-progress*100}/>}</Position>
    </svg>}
   </span>
   <span key={t?.id} className="dock-label"><b>{t?.title||'VibeCloud'}</b>
    {s.phoneShowArtist!==false&&<small>{s.miniAvatar!==false&&lead&&<ArtistAvatar src={t?.artistPhoto} name={lead} size={16} className="ph-portrait"/>}
     {sample?'Фрагмент · ':''}{t?.artist||'Предпросмотр'}</small>}
   </span>
  </button>
  {s.miniFill==='blur'&&cover&&<span className="mini-artwork" aria-hidden>
    <AnimatePresence initial={false}>
     <motion.span key={cover} initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}}
      transition={{duration:reduced||s.animations==='none'?0:.34,ease:'easeOut'}}>
      <TrackCover tilt="none" src={cover} className="mini-wash"/>
      <TrackCover tilt="none" src={cover} className="mini-detail"/>
     </motion.span>
    </AnimatePresence>
   </span>}
  {modes.includes('fill')&&<Position player={live} value={value}>{progress=><em style={{width:progress*100+'%'}}/>}</Position>}
  {s.miniTime&&<Position player={live} value={value}>{(_,time)=><time>{formatTime(time??currentTime)}</time>}</Position>}
  {buttons?.dislike&&<button className="mini-dislike" aria-label="Не рекомендовать" onClick={hide}><DislikeIcon size={20}/></button>}
  {buttons?.like!==false&&<button aria-label="Любимые" aria-pressed={liked} onClick={like}><HeartIcon filled={liked} size={22}/></button>}
  <button key="play" aria-label={loading?'Отменить загрузку':playing?'Пауза':'Играть'} aria-busy={loading} className="ph-play" onClick={toggle}>{playing?<PauseIcon size={25}/>:<PlayIcon size={25}/>}</button>
  {buttons?.next!==false&&<button className="mini-next" aria-label="Следующий трек" onClick={next}><NextIcon size={20}/></button>}
  {buttons?.queue&&<button className="mini-queue" aria-label="Сейчас играет" onClick={queue}><QueueIcon size={19}/></button>}
  {s.miniMore!==false&&<button aria-label="Меню трека" onClick={more}><MoreIcon size={24}/></button>}
  {modes.includes('line')&&<Position player={live} value={value}>{progress=><i style={{width:progress*100+'%'}}/>}</Position>}
 </div>
}

export function MiniStudio({s,track,change}:{s:Settings;track?:Track;change:(patch:Partial<Settings>)=>void}){
 const [fold,setFold]=useState(false),[playing,setPlaying]=useState(false),[liked,setLiked]=useState(false);
 const [note,show]=useState('');
 const duration=track?.duration||228;
 const {ref,pos,seek}=usePreviewClock(playing,duration);
 return <div className="player-studio mini-studio" {...playerSurface}>
  <RubberSegment className="sim-picks">{['Развёрнутый','Компактный'].map((name,i)=><button key={name} aria-pressed={fold===!!i} onClick={()=>setFold(!!i)}>{name}</button>)}</RubberSegment>
  <div ref={ref} data-preview-fold={fold}><PreviewDots secondary/>
   <MiniFace preview s={s} track={track} liked={liked} playing={playing} progress={pos} currentTime={duration*pos}
    toggle={()=>setPlaying(!playing)} like={()=>setLiked(!liked)} next={()=>seek(0)} open={()=>setFold(!fold)}
    queue={()=>show('Очередь')} more={()=>show('Меню трека')} hide={()=>show('Не рекомендовать')}/>
  </div>
  <p>Предпросмотр без звука{note&&' · '+note}</p>
  <label>Размер обложки · {s.miniCoverSize??52} dp
    <input type="range" min="40" max="64" value={s.miniCoverSize??52} onChange={e=>change({miniCoverSize:+e.target.value})}/>
  </label>
 </div>
}

function Position({player,value,children}:{player?:PlayerApi;value:number;children:(progress:number,time?:number)=>React.ReactNode}){
 const live=usePosition(player);
 return children(player?live.progress:Math.min(1,Math.max(0,value||0)),player?live.currentTime:undefined);
}
