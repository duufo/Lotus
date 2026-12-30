import type {Settings} from '../types'
import {CheckIcon,ChevronLeftIcon} from '../components/icons'

type Props={s:Settings;update:(p:Partial<Settings>)=>void;tone:()=>void}
export function AudioPanel({s,update,tone}:Props){
 const en=s.language==='en'
 const transition=s.crossfade?'fade':s.quickStart!==false?'next':'off'
 const modes=[
  ['off',en?'Off':'Нет',en?'Load on demand':'Загружать при переключении'],
  ['next',en?'Preload':'Без паузы',en?'Prepare a second channel':'Подготовить следующий трек заранее'],
  ['fade',en?'Fade':'Кроссфейд',en?'Fade between tracks':'Плавно менять громкость при переходе']
 ] as const
 const toggle=(label:string,checked:boolean,onClick:()=>void,hint?:string)=>
  <button role="switch" aria-checked={checked} onClick={onClick}><span>{label}{hint&&<small>{hint}</small>}</span><i/></button>
 return <div className="audio-panel">
   <h3>{en?'Sound quality':'Качество звука'}<small>{en?'kbps':'кбит/с'}</small></h3>
   <div>{(['low','medium','high'] as const).map((value,i)=>
    <button key={value} aria-pressed={s.audioQuality===value} onClick={()=>update({audioQuality:value})}>
     <strong>{[128,256,320][i]}</strong>{(en?['Low','Medium','High']:['Низкое','Среднее','Высокое'])[i]}
     {s.audioQuality===value&&<CheckIcon/>}
    </button>)}</div>
   <p>{en?'Target bitrate. Actual quality depends on the source.':'Ориентир для выбора потока. Реальный битрейт зависит от площадки.'}</p>
   <h3>{en?'Track transitions':'Сведение треков'}</h3>
   <div>{modes.map(([id,title,info])=><button key={id} aria-pressed={transition===id} onClick={()=>update({crossfade:id==='fade',quickStart:id!=='off',gapless:id!=='off'})}>
    <span>{title}<small>{info}</small></span>{transition===id&&<CheckIcon/>}
   </button>)}</div>
   <div>{toggle(en?'Skip silence':'Пропускать тишину',!!s.skipSilence,()=>update({skipSilence:!s.skipSilence}),en?'Applies from the next track':'С начала следующего трека')}
    {toggle(en?'Normalize volume':'Выравнивать громкость',s.normalizeVolume,()=>update({normalizeVolume:!s.normalizeVolume}))}
   </div>
   <h3>{en?'Sound':'Звучание'}</h3>
   <div><button onClick={tone}>{en?'Equalizer and tempo':'Эквалайзер и темп'}<ChevronLeftIcon className="rotate-180"/></button></div>
 </div>
}
