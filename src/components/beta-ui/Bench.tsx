import {RubberSegment} from './RubberSegment'
import { useState, type CSSProperties, type ReactNode } from 'react';
import { PreviewDots } from '../PreviewDots';
import type { Settings, Track } from '../../types';
import { TrackCover, FALLBACK_COVER } from '../TrackCover';

import { Seek } from './Seek';

type Props = { settings:Settings; track?:Track; tab:string; animate:boolean; buttons:ReactNode };

export function Bench({settings:s,track,tab,animate,buttons}:Props) {
  const [progress,seek] = useState(.42);
  const mini = tab==='mini';
  const art = s.customCoverEnabled && s.customCover || track?.artwork || FALLBACK_COVER;
  const modes = s.miniModes ?? ['fill'];
  const layout = s.miniLayout==='studio'?'classic':s.miniLayout ?? 'classic';
  const duration = track?.duration || 0;
  const ru = s.language!=='en';
  const title = track?.title || 'Lotus';
  const props = {progress,duration,seek};
  return <div className="bits-bench">
    <div><small>{ru?'Предпросмотр':'Preview'} · {Math.round(progress*100)}%</small>
      {mini && <small>{ru?'Нажмите на кнопку, чтобы скрыть её':'Click a button to hide it'}</small>}
    </div>
    <PreviewDots animate={animate} accent={s.accentColor}/>
    <div className="bits-model" data-layout={layout} data-fill={s.miniFill}
      style={{'--bits-progress':progress,'--alpha':(s.miniOpacity??86)/100,
        width:(s.miniWidth??(layout==='classic'?100:94))+'%',minHeight:s.miniHeight??96,
        borderRadius:layout==='capsule'?68:s.miniRadius??(layout==='classic'?0:36),
        } as CSSProperties}>
      {s.miniFill==='blur'&&<img src={art} alt="" className="bits-model-bg"/>}
      {modes.includes('fill')&&<i/>}
      <span className="relative shrink-0">
        <TrackCover src={art} className={s.miniRound||layout==='vinyl'?'h-10 w-10 rounded-full':'h-10 w-10 rounded-lg'}/>
        {modes.includes('ring')&&<Seek kind="ring" {...props}/>}
      </span>
      <div className="min-w-0 flex-1"><strong className="block truncate text-xs">{title}</strong>
        <RubberSegment actions className="bits-model-keys">{buttons}</RubberSegment>
      </div>
      {(modes.includes('line')||modes.includes('fill'))&&<Seek kind={modes.includes('line')?'line':'fill'} {...props}/>}
    </div>
  </div>;
}
