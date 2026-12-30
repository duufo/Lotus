import {Terminal} from '../components/lucide';
import {Butterfly,Flower2, Orbit, EighthNotes as Music, Disc3, AudioLines, Headphones, Image as Picture, Heart, Speaker, WavesHorizontal as Waves, CassetteTape, Star, Diamond, Type, Clock as Clock3, Plus} from '../components/lucide';
import {SearchIcon,MusicIcon,HeartIcon} from '../components/icons';
import { PreviewDots } from '../components/PreviewDots'
import { useContext } from 'react';
import { ConsoleMode } from '../components/beta-ui/ConsoleMode';
import { Fader } from '../components/beta-ui/Fader';
import { RubberSegment } from '../components/beta-ui/RubberSegment';
import { SquishSwitch } from '../components/beta-ui/SquishSwitch';
import {Rail} from '../components/Rail';
import {PLATFORMS} from '../components/SearchOverlay';
import {PlatformIcon} from '../components/PlatformIcon';
import {Gallery} from './Gallery';
import {useState,useRef} from 'react';
import {Jewel,Design} from './Press';
import {Print} from './Art';
import type {AppData,Settings} from '../types';
const shapes=[
 ['butterfly',<Butterfly/>,'Бабочка'],
 ['flower',<Flower2/>,'Цветок'],['planet',<Orbit/>,'Планета'],['notes',<Music/>,'Ноты'],['record',<Disc3/>,'Диск'],['bars',<AudioLines/>,'Ритм'],['headphones',<Headphones/>,'Наушники'],['art',<Picture/>,'Трек'],['heart',<Heart/>,'Сердце'],['speaker',<Speaker/>,'Колонка'],['ribbon',<Waves/>,'Волна'],['cassette',<CassetteTape/>,'Кассета'],['star',<Star/>,'Звезда'],['diamond',<Diamond/>,'Ромб'],['text',<Type/>,'Текст'],['clock',<Clock3/>,'Часы'],['custom',<Plus/>,'Своё']
] as const;
export function Studio({tab,data,change}:{tab:string;data:AppData;change:(patch:Partial<Settings>)=>void}){
 const mode = useContext(ConsoleMode);
 const bits = mode!=='off', animate = mode==='spring';
 const [filter,setFilter] = useState('');
 const [paused,setPaused] = useState(false);
 const matches = bits && tab==='find' ? data.tracks.filter(t=>(t.title+' '+t.artist).toLowerCase().includes(filter.trim().toLowerCase())).slice(0,2) : [];
 const s=data.settings,ds=s.decals||[],off=s.waveDisabled||[],type=s.coverStyle||'square';
 const labels:Record<string,string>={"Бабочка":"Butterfly","Цветок":"Flower","Планета":"Planet","Ноты":"Notes","Диск":"Disc","Ритм":"Beat","Наушники":"Headphones","Трек":"Track","Сердце":"Heart","Колонка":"Speaker","Волна":"Wave","Кассета":"Cassette","Звезда":"Star","Ромб":"Diamond","Текст":"Text","Часы":"Clock","Своё":"Custom","Форма обложки":"Cover shape","CD в боксе":"CD case","Обычная":"Standard","Компакт-диск":"CD","Винил":"Vinyl","Корпус кассеты":"Cassette shell","Классическая":"Classic","Полупрозрачная":"Translucent","Скорость ленты":"Tape speed","Оформление":"Finish","Чистая":"Clean","Фотопечать":"Print","Хром":"Chrome","Паспарту":"Mat","Рамка":"Border","Глубина тени":"Shadow depth","Насыщенность":"Saturation","Обложки миксов":"Mix artwork","Менять треки":"Rotate tracks","Менять альбомы":"Rotate albums","Первый трек":"First track","Скругление":"Corner radius","Скорость вращения":"Rotation speed"," об/мин":" rpm","Блики":"Reflections","Стикеры на корпусе":"Case stickers","Добавить стикер":"Add sticker","По горизонтали":"Horizontal","По вертикали":"Vertical","Размер":"Size","Поворот":"Rotation","Снять стикер":"Remove sticker","Движение частиц":"Particle motion","Сфера":"Sphere","Орбита":"Orbit","Рябь":"Ripple","Размер точек":"Dot size","Цикл":"Cycle"," с":" s","Рисунки":"Drawings","Убрать рисунок":"Remove drawing","Стиль поиска":"Search style","Дымка":"Smoke","Контур":"Outline","Терминал":"Terminal","Компактный":"Compact","Появление поиска":"Search animation","В центре":"Centered","Сверху":"From top","Справа":"From right","Строка поиска":"Search bar","Список результатов":"Results list","Непрозрачность":"Opacity","Результаты поиска":"Search results","Выберите изображение до 4 МБ":"Select an image up to 4 MB","Не удалось открыть файл":"Could not open file"};
 const local=(text:string)=>s.language==='en'?labels[text]||text:text;
 const [err,error]=useState('');
 const point=useRef({x:0,y:0});
 const art=data.recentTracks?.[0]?.artwork||data.tracks[0]?.artwork;
 const choose=(title:string,key:keyof Settings,values:string[][])=><section><h3>{local(title)}</h3>{bits && key!=='coverStyle' && key!=='searchSkin' ?
 <RubberSegment animate={animate} value={String(s[key]??values[0][0])} options={values.map(([id,text])=>({key:id,label:local(text)}))} onChange={id=>change({[key]:id})}/>:
 <RubberSegment className="lab-options" data-option={key}>{values.map(([id,text],i)=><button key={id} aria-pressed={(s[key]??values[0][0])===id} onClick={()=>change({[key]:id})}>{key==='coverStyle'&&<span className="cover-choice"><Design.Provider value={{...s,coverStyle:id as Settings['coverStyle']}}><Jewel art={art}/></Design.Provider></span>}
 {key==='searchSkin'&&<span className="skin-choice" data-look={id}><SearchIcon className="inline" size={15}/> Lotus</span>}{local(text)}</button>)}</RubberSegment>}</section>;
 const range=(title:string,v:number,min:number,max:number,save:(n:number)=>void,suffix='%')=>bits?<Fader key={title} label={local(title)} value={v} min={min} max={max} display={v+local(suffix)} onChange={save}
 reset={({ 'Скорость вращения':4,'Скорость ленты':100,'Скругление':16,'Блики':70,'Размер точек':100,'Цикл':8,'Строка поиска':17,'Список результатов':17,'Непрозрачность':88,'Поворот':0 } as Record<string,number>)[title]}/> : <label className="lab-row">{local(title)}<Rail min={min} max={max} value={v} onChange={e=>save(+e.target.value)}/><output>{v}{local(suffix)}</output></label>;
 const upload=()=><label className="lab-upload">＋ {local('Добавить стикер')} · PNG / JPG / GIF / WEBP<input hidden type="file" accept="image/png,image/jpeg,image/gif,image/webp" onChange={e=>{
  const file=e.target.files?.[0];if(!file)return;
  e.target.value='';error('');
  if(file.size>4*1024*1024||!/^image\/(gif|png|jpeg|webp)$/.test(file.type))return error('Выберите изображение до 4 МБ');
  const reader=new FileReader();reader.onload=()=>{const src=String(reader.result);const img=new Image();
   img.onerror=()=>error('Не удалось открыть файл');
   img.onload=()=>change({decals:[...ds,{src,x:74,y:23,size:28,angle:-12}]});img.src=src};
  reader.readAsDataURL(file);
 }}/></label>;
 return <div className="lab">{err&&<p role="alert">{local(err)}</p>}
 {tab==='cover'?<>
 <section className="sample" data-paused={bits && (paused||!animate)||undefined}><PreviewDots animate={animate&&!paused} accent={s.accentColor}/>
 {bits&&animate&&['disc','vinyl','case','cassette'].includes(type)&&<button className="bits-freeze" aria-pressed={paused} onClick={()=>setPaused(!paused)}>{paused?(s.language==='en'?'Resume':'Продолжить'):(s.language==='en'?'Pause':'Пауза')}</button>}
 <div style={{width:type==='cassette'?'min(92%, 322px)':192}}><Design.Provider value={s}><Jewel art={art}/></Design.Provider></div></section>
 {choose('Форма обложки','coverStyle',[['square','Обычная'],['case','CD в боксе'],['disc','Компакт-диск'],['vinyl','Винил'],['cassette','Кассета']])}
 {type==='cassette'&&choose('Корпус кассеты','tapeStyle',[['smoke','Полупрозрачная'],['classic','Классическая']])}
 {type==='square'&&<>
 {choose('Оформление','flatStyle',[['clean','Чистая'],['print','Фотопечать'],['chrome','Хром'],['frame','Паспарту']])}
 <section><h3>Детали обложки</h3>{range('Рамка',s.flatBorder??0,0,12,n=>change({flatBorder:n}),' px')}
 {range('Глубина тени',s.flatDepth??0,0,30,n=>change({flatDepth:n}),' px')}
 {range('Насыщенность',s.flatSaturation??100,0,180,n=>change({flatSaturation:n}))}</section></>}
 {choose('Обложки миксов','coverSource',[['track','Менять треки'],['album','Менять альбомы'],['first','Первый трек']])}
 <section><h3>Вид обложки</h3>{type==='cassette'?range('Скорость ленты',s.tapeSpeed??100,0,200,n=>change({tapeSpeed:n})):type==='square'?range('Скругление',s.coverRadius??16,0,60,n=>change({coverRadius:n}),' px'):range('Скорость вращения',s.discSpeed??4,0,24,n=>change({discSpeed:n}),' об/мин')}
 {type==='case'&&range('Блики',s.caseLight??70,0,100,n=>change({caseLight:n}))}</section>
 {type==='case'&&<section><h3>{local('Стикеры на корпусе')}</h3>{upload()}
 {ds.map((d,i)=>{const set=(key:string,n:number)=>change({decals:ds.map((a,j)=>j===i?{...d,[key]:n}:a)});
 return <details key={i}><summary>{s.language==='en'?'Sticker':'Стикер'} {i+1}</summary>
 {range('По горизонтали',d.x,0,100,n=>set('x',n))}
 {range('По вертикали',d.y,0,100,n=>set('y',n))}
 {range('Размер',d.size,8,90,n=>set('size',n))}
 {range('Поворот',d.angle,-180,180,n=>set('angle',n),'°')}
 <button onClick={()=>change({decals:ds.filter((_,j)=>i!==j)})}>{local('Снять стикер')}</button></details>})}</section>}
 </>:tab==='orb'?<>
 <section className="sample" onPointerMove={event=>{
   if(!animate)return;
   const box=event.currentTarget.getBoundingClientRect();
   point.current={x:2*(event.clientX-box.left)/box.width-1,y:2*(event.clientY-box.top)/box.height-1};
 }} onPointerLeave={()=>{point.current={x:0,y:0}}}><PreviewDots animate={animate&&!paused} accent={s.accentColor}/>
 {bits&&animate&&<button className="bits-freeze" aria-pressed={paused} onClick={()=>setPaused(!paused)}>{paused?(s.language==='en'?'Resume':'Продолжить'):(s.language==='en'?'Pause':'Пауза')}</button>}
 <Design.Provider value={s}><Print active={false} pointerRef={point} artwork={art} animate={bits?animate&&!paused:s.animations!=='none'}/></Design.Provider></section>
 {choose('Движение частиц','orbStyle',[['metaballs','Meta Balls'],['globe','Сфера'],['torus','Орбита'],['ripple','Рябь']])}
  {(s.orbStyle??'metaballs')==='metaballs'&&<p className="text-sm text-dim">{s.language==='en'?'Drawings, text and clocks apply only to Sphere, Orbit and Ripple.':'Рисунки, текст и часы работают только в режимах «Сфера», «Орбита» и «Рябь».'}</p>}
 <section><h3>Параметры движения</h3>{(s.orbStyle??'metaballs')==='metaballs'?range('Размер',Math.min(100,s.waveSize??100),50,100,n=>change({waveSize:n})):range('Размер точек',s.waveSize??100,50,175,n=>change({waveSize:n}))}{range('Цикл',s.waveSeconds??8,6,20,n=>change({waveSeconds:n}),' с')}</section>
 <section><h3>{local('Рисунки')}</h3><RubberSegment className="lab-icons">{shapes.map(([id,icon,label])=><button key={id} aria-pressed={!off.includes(id)} onClick={()=>change({waveDisabled:off.includes(id)?off.filter(x=>x!==id):[...off,id]})}><strong>{id==='custom'&&s.waveImage?<img src={s.waveImage}/>:icon}</strong>{local(label)}</button>)}</RubberSegment>
 <label className="lab-row">{s.language==='en'?'Text':'Текст'}<input className="rounded-xl bg-page px-3 py-2" maxLength={24} placeholder="LOTUS!" value={s.waveText??'LOTUS!'} onChange={e=>change({waveText:e.target.value})}/></label>
 <Gallery s={s} change={change}/>{s.waveImage&&<button onClick={()=>change({waveImage:''})}>{local('Убрать рисунок')}</button>}</section>
 </>:<>
 <section className="sample find-preview"><PreviewDots animate={animate} accent={s.accentColor}/><div key={s.searchSkin} data-style="top" className="lab-search">{bits?<><div className="island-bar"><Terminal className="mono-prompt" size={18}/><input type="search" aria-label={s.language==='en'?'Filter library':'Поиск по библиотеке'} value={filter} onChange={e=>setFilter(e.target.value)} placeholder={s.language==='en'?'Filter library':'Поиск по библиотеке'}/></div>
 <div className="search-panel">{matches.length?matches.map(t=><div key={t.id} className="truncate">{t.title} · {t.artist}</div>):s.language==='en'?'No tracks found':'Треки не найдены'}</div></>:<><div className="island-bar"><Terminal className="mono-prompt" size={18}/><SearchIcon className="inline" size={15}/> {s.language==='en'?'Search music':'Поиск музыки'}</div><div className="search-panel"><MusicIcon className="inline" size={15}/> {data.recentTracks?.[0]?.title||local('Результаты поиска')} <HeartIcon className="inline" size={15}/></div></>}</div></section>
 {choose('Стиль поиска','searchSkin',[['smoke','Дымка'],['outline','Контур'],['mono','Терминал'],['compact','Компактный']])}
 <section><h3>{s.language==='en'?'Search services':'Источники поиска'}</h3>
 <div className="service-list">{PLATFORMS.map(({key,label})=>{
   const hidden=s.hiddenSources??[],enabled=!hidden.includes(key);
   return <button key={key} role="switch" aria-checked={enabled} className="setting-switch" onClick={()=>change({hiddenSources:enabled?[...hidden,key]:hidden.filter(id=>id!==key)})}><PlatformIcon source={key}/>{label}<SquishSwitch checked={enabled} animate={s.animations!=='none'}/></button>
 })}</div></section>
 <section><h3>Размер поиска</h3>{range('Ширина',s.searchWidth??580,420,760,n=>change({searchWidth:n}),' px')}
 {range('Высота',s.searchHeight??(s.searchSkin==='compact'?39:46),38,58,n=>change({searchHeight:n}),' px')}</section>
 <section><h3>Форма и прозрачность</h3>{range('Строка поиска',s.searchRadius??17,0,36,n=>change({searchRadius:n}),' px')}
 {range('Список результатов',s.resultRadius??17,0,40,n=>change({resultRadius:n}),' px')}
 {range('Непрозрачность',s.searchOpacity??88,25,100,n=>change({searchOpacity:n}))}</section>

 </>}</div>
}
