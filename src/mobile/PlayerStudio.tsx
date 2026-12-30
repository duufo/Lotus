import {useState} from 'react';
import {StyleReel} from './StyleReel';
import {playerSurface} from './trackPress';
import {SquishSwitch} from '../components/beta-ui/SquishSwitch';
import {usePreviewClock} from './usePreviewClock';
import {SettingGlyph} from './SettingGlyph';
import {PlayerScene} from './PlayerScene';
import {WaveProgress} from '../components/WaveProgress';
import {TrackCover} from '../components/TrackCover';
import {PlayIcon,PauseIcon,PrevIcon,NextIcon,ShuffleIcon,RepeatIcon,HeartIcon,PlusIcon,DownloadIcon,QueueIcon,MicIcon,SettingsIcon,ChevronDownIcon,MoreIcon} from '../components/icons';
import type {Settings,Track} from '../types';
import {formatTime} from '../utils';
import lotus from '../assets/lotus.png';

const base:Partial<Settings>={
 phoneStyle:'standard',phoneCover:'frame',phoneShape:'square',phoneBackground:'none',
 phoneTitle:'center',phonePlay:'plain',phoneIcons:'filled',phoneEffect:'none',
 phoneAnimated:false,phonePlates:'normal',progressStyle:'slim',phoneShade:32
};
const presets:[string,string,Partial<Settings>][]=[
 ['Минимал','Тёмный фон и тонкая полоса',{}],
 ['Постер','Широкая обложка с переходом в тень',{phoneCover:'edge',phoneBackground:'combined',progressStyle:'line'}],
 ['Поток','Мягкий переход в цвета обложки',{phoneCover:'edge',phoneBackground:'tint',phoneAnimated:true,phonePlates:'glass',progressStyle:'segments'}],
 ['Чистый','Свободные кнопки на размытой обложке',{phoneStyle:'soft',phoneBackground:'artwork',phoneEffect:'blur',phonePlates:'bare',progressStyle:'line'}],
 ['Материал','Крупные кнопки в оттенках обложки',{phoneStyle:'material',phoneBackground:'color',progressStyle:'wave'}],
 ['Обложка','Компактное управление и цветные переливы',{phoneStyle:'compact',phoneCover:'edge',phoneBackground:'aurora',phoneEffect:'spot',phoneTitle:'left',phonePlates:'glass',progressStyle:'line'}]
];

const labels=presets.map(([label])=>label);
type Clock={pos:number;seek:(n:number)=>void;play:boolean;setPlay:(v:boolean)=>void;duration:number};
function Preview({s,track,active,clock}:{s:Settings;track?:Track;active:boolean;clock:Clock}){
 const {play,setPlay,duration,pos,seek}=clock;
 const image=(s.customCoverEnabled&&s.customCover)||track?.artwork||lotus;
 return <div inert={!active} className="sim-player" data-running={play} data-style={s.phoneStyle} data-play={s.phonePlay} data-background={s.phoneBackground}
  data-cover={s.phoneCover} data-shape={s.phoneShape} data-effect={s.phoneEffect} data-icons={s.phoneIcons} data-plates={s.phonePlates} style={{textAlign:s.phoneTitle}}>
  <PlayerScene s={s} image={image} preview/>
  <div className="sample-head"><ChevronDownIcon size={15}/><span>Медиатека</span><MoreIcon size={14}/></div>
  <div className="sim-art"><TrackCover src={image} className="sample-photo"/></div>
  <div className="sim-title"><b>{track?.title||'Lotus Studio'}</b><small>{track?.artist||'Предпросмотр'}</small></div>
  <WaveProgress progress={pos} playing={active&&play} variant={s.progressStyle} onSeek={seek}/>
  <div className="sim-clock"><time>{formatTime(pos*duration)}</time><time>{formatTime(duration)}</time></div>
  <div className="sim-controls"><RepeatIcon size={15}/><button aria-label="На 15 секунд назад" onClick={()=>seek(Math.max(0,pos-15/duration))}><PrevIcon/></button>
  <button className="sim-play" aria-label={play?'Пауза в примере':'Запустить пример без звука'} onClick={()=>setPlay(!play)}>{play?<PauseIcon/>:<PlayIcon/>}</button>
  <button aria-label="На 15 секунд вперёд" onClick={()=>seek(Math.min(1,pos+15/duration))}><NextIcon/></button><ShuffleIcon size={15}/></div>
  <div className="sim-tools" aria-hidden><span><HeartIcon/><PlusIcon/><DownloadIcon/></span><span><MicIcon/><QueueIcon/><SettingsIcon/></span></div>
 </div>;
}

export function PlayerStudio({settings,change,track}:{settings:Settings;change:(patch:Partial<Settings>)=>void;track?:Track}){
 const [panel,set]=useState('');
 const [play,setPlay]=useState(false);
 const duration=track?.duration||228;
 const {ref,pos,seek}=usePreviewClock(play,duration);
 const index=Math.max(0,presets.findIndex(([name])=>name===settings.phonePreset));
 const [name,description,patch]=presets[index];
 const s={...base,phoneBackground:'tint' as const,phoneTitle:settings.titleAlign==='left'?'left' as const:'center' as const,...settings};
 const custom=Object.entries({...base,...patch}).some(([key,value])=>s[key as keyof Settings]!==value);
 function pick(i:number){
  const [phonePreset,,values]=presets[(i+presets.length)%presets.length];
  change({...base,...values,phonePreset});set('');
 }
 function row<K extends keyof Settings>(key:K,title:string,items:[Settings[K],string,string?][]){
  const current=items.find(([v])=>v===s[key])??items[0];
  const open=panel===key;
  return <div className="design-row">
   <button aria-expanded={open} onClick={()=>set(open?'':key)}>{title}<span key={String(current[0])}><SettingGlyph kind={current[2]||String(current[0])}/>{current[1]}<ChevronDownIcon size={14}/></span></button>
   {open&&<div>{items.map(([value,label,icon])=><button key={String(value)} aria-pressed={value===s[key]} onClick={()=>{change({[key]:value,...(key==='phoneBackground'&&(value==='none'||value==='color')&&s.phoneEffect==='blur'?{phoneEffect:'none' as const}:{})});set('')}}><SettingGlyph kind={icon||String(value)}/>{label}</button>)}</div>}
  </div>
 }
 return <div className="design-studio" {...playerSurface}>
  <div ref={ref}>
   <StyleReel labels={labels} index={index} still={s.animations==='none'} pick={pick}
    render={i=><Preview s={i===index?s:{...s,...base,...presets[i][2]}} track={track} active={i===index}
     clock={{play,setPlay,pos,seek,duration}}/>}/>
  </div>
  <div className="design-legend"><button aria-label="Предыдущий стиль" onClick={()=>pick(index-1)}>‹</button>
   <div key={index}><strong>{!settings.phonePreset&&custom?'Свой стиль':name}</strong><small>{!settings.phonePreset&&custom?'Листайте, чтобы выбрать оформление':custom?'Свои настройки':description}</small></div>
   <button aria-label="Следующий стиль" onClick={()=>pick(index+1)}>›</button></div>
  <div className="design-index">{presets.map(([n],i)=><button key={n} aria-label={'Применить стиль «'+n+'»'} aria-pressed={i===index} onClick={()=>pick(i)}/>)}</div>
  <h3>Вид</h3><div className="design-list">
   {row('phoneStyle','Стиль плеера',[['standard','Обычный'],['soft','Мягкий'],['compact','Сжатый'],['material','Материал'],['vinyl','Винил'],['large','Крупный']])}
   {row('phoneCover','Обложка',[['frame','В рамке','standard'],['edge','На весь верх','large']])}
   {s.phoneCover!=='edge'&&s.phoneStyle!=='vinyl'&&row('phoneShape','Форма',[['square','Квадрат'],['round','Скруглённая'],['circle','Круг','vinyl']])}
   {row('phoneBackground','Фон',[['none','Нет'],['artwork','Обложка','large'],['tint','Палитра'],['combined','Объединённый'],['color','Оттенок'],['aurora','Переливы']])}
   {!['color','none'].includes(s.phoneBackground!)&&<div className="design-row"><button role="switch" aria-checked={!!s.phoneAnimated} onClick={()=>change({phoneAnimated:!s.phoneAnimated})}>Анимированный фон<SquishSwitch checked={!!s.phoneAnimated}/></button></div>}
   {row('phoneEffect','Эффекты',[['none','Нет'],...(!['none','color'].includes(s.phoneBackground!)?[['blur','Размытие'] as ['blur',string]]:[]),['spot','Пятно']])}
   {row('phoneTitle','Название',[['center','По центру'],['left','Слева']])}
  </div>
  <h3>Управление</h3><div className="design-list">
   {row('phoneIcons','Значки',[['filled','Обычные','plain'],['outline','Контурные']])}
   {row('phonePlay','Пауза',[['plain','Чистая'],['circle','Круглая']])}
   {row('phonePlates','Плашки',[['normal','Обычные'],['glass','Стекло'],['bare','Без плашек']])}
   {row('progressStyle','Ползунок',[['slim','Тонкий'],['line','Плотный'],['wave','Волна'],['segments','Штрихи'],['dots','Точки'],['neon','Неон']])}
  </div>
 </div>
}
