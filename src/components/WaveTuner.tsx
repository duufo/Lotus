import {useEffect,useId,useRef,useState} from 'react';
import {SlidersHorizontal,X,Check} from './lucide';
import {PlayIcon} from './icons';
import {WaveGlyph} from './WaveGlyph';
import {waveStyles,WAVE_VIBES,type WaveTags} from '../wave';
import type {AppData} from '../types';

const labels=[
 ['Ещё не спишь?','Ночь в наушниках','Пока город спит','Тише, уже за полночь','Под светом окон','До рассвета','Музыка для сов'],
 ['Доброе утро!','Сначала музыка','Утро без спешки','Кофе и пара треков','Пора просыпаться','Утро в твоём ритме','Первый трек дня'],
 ['Как идёт день?','Пауза на музыку','На своей частоте','В ритме города','Дела подождут','Время для себя','Сделаем погромче?'],
 ['Как прошёл день?','Вечер для себя','За окном темнеет','Пора выдохнуть','Оставь дела до утра','Музыка по пути домой','Твой вечер звучит']
];
const english=[
 ['Still up?','Midnight headphones','While the city sleeps','After midnight','Window lights','Before dawn','Night owls'],
 ['Good morning!','Music first','Take it slow','Coffee and a song','Rise and shine','Morning rhythm','First song today'],
 ['How’s your day?','Music break','In tune','City rhythms','It can wait','A little me time','Turn it up?'],
 ['Long day?','Your evening','After sunset','Take a breath','Tomorrow can wait','The way home','Evening sounds']
];
export function waveTitle(now:Date,ru:boolean){
 const hour=now.getHours();
 const day=Date.UTC(now.getFullYear(),now.getMonth(),now.getDate())/86400000;
 const slot=hour<5?0:hour<12?1:hour<18?2:3;
 return (ru?labels:english)[slot][(day+Math.floor(day/7))%7];
}
export function DailyTitle({ru}:{ru:boolean}){
 const [now,setNow]=useState(()=>new Date());
 useEffect(()=>{
   let timer:number;
   function refresh(){
     const date=new Date(),h=date.getHours();
     setNow(date);
     const next=new Date(date);
     next.setHours(h<5?5:h<12?12:h<18?18:24,0,0,0);
     clearTimeout(timer);
     timer=window.setTimeout(refresh,next.getTime()-date.getTime());
   }
   refresh();
   document.addEventListener('visibilitychange',refresh);
   return ()=>{clearTimeout(timer);document.removeEventListener('visibilitychange',refresh)};
 },[]);
 const title=waveTitle(now,ru);
 return <h1 className="ph-wave-title" data-long={title.length>14}>{title}</h1>
}

const moods={
 flow:['Любое','Any'], relax:['Спокойное','Calm'], drive:['В дорогу','Road trip'],
 night:['На ночь','Midnight'],focus:['Для работы','Focus'],melancholy:['Грустное','Rainy'],
 energy:['Бодрое','Energy'],favorite:['Любимое','Favorites'],underground:['Редкое','Deep cuts']
} as const;
const mix=[
 ['familiar','Знакомое','Familiar','~10% нового','~10% new'],
 ['balanced','Баланс','Balance','Ваш ритм','Your rhythm'],
 ['discover','Свежее','Fresh','~70% нового','~70% new']
] as const;
const languages=[['any','Любой','All'],['ru','Русский','Russian'],['foreign','Другие языки','Others']] as const;

export function WaveTuner({data,value,apply,ru,label,motion}:{data:AppData;value:WaveTags;apply:(v:WaveTags)=>void;ru:boolean;label:string;motion:boolean}){
 const [draft,set]=useState(value);
 const [styles,updateStyles]=useState<ReturnType<typeof waveStyles>>([]);
 const id=useId(),panel=useRef<HTMLDialogElement>(null);
 const [open,show]=useState(false);
 const close=()=>panel.current?.close();
 function configure(){
   const list=waveStyles(data);
   // Prefer a different representative for each style when scores overlap.
   const used=new Set<string>();
   updateStyles(list.map(style=>{
     const artist=style.artists.find(a=>!used.has(a))??style.artists[0];
     used.add(artist);
     return {...style,artists:[artist,...style.artists.filter(a=>a!==artist)]};
   }));
   set({...value,style:list.some(s=>s.id===value.style)?value.style:undefined});
   show(true);
   panel.current?.showModal();
   if(panel.current)panel.current.scrollTop=0;
 }
 return <>
  <button type="button" data-wave-settings aria-label={label} aria-haspopup="dialog" aria-expanded={open} aria-controls={id} onClick={configure}>
   <SlidersHorizontal size={24} aria-hidden/>
  </button>
  <dialog ref={panel} id={id} aria-labelledby={id+'-title'} data-wave-popover="" data-animate={motion}
    onClose={()=>show(false)} onClick={e=>{if(e.target===panel.current)close()}} className="wave-tuner">
   {open&&<div className="wave-sheet">
    <header><div><h2 id={id+'-title'}>{ru?'Настроить волну':'Tune your wave'}</h2>
      <p>{ru?'Выберите стиль и долю новых треков':'Choose a style and how much new music to hear'}</p></div>
      <button aria-label={ru?'Закрыть':'Close'} onClick={close}><X size={19}/></button>
    </header>
    <fieldset><legend>{ru?'Стиль':'Style'}</legend>
      <div className="wave-styles">
       <button className="wave-auto" aria-pressed={!draft.style} onClick={()=>set({...draft,style:undefined})}>
        <WaveGlyph kind="auto"/><strong>{ru?'Авто':'Auto'}</strong>
        <small>{ru?'Все ваши стили':'All your styles'}</small>{!draft.style&&<Check size={17}/>}
       </button>
       {styles.map(s=><button key={s.id} aria-pressed={draft.style===s.id} onClick={()=>set({...draft,style:s.id})} title={s.artists.slice(0,3).join(' · ')}>
        <WaveGlyph kind={s.id}/><span><strong>{ru?s.ru:s.en}</strong><small>{s.artists[0]}</small></span>
        <em>{draft.style===s.id?<Check size={16}/>:Math.max(1,Math.round(s.share*100))+'%'}</em>
       </button>)}
      </div>
      {!styles.length&&<p>{ru?'Послушайте ещё несколько треков или добавьте их в избранное. Стили появятся автоматически.':'Listen to a few more tracks or like them to see your styles here.'}</p>}
    </fieldset>
    <fieldset><legend>{ru?'Новизна':'Discovery'}</legend><div className="wave-mix">
      {mix.map(([key,name,en,caption,hint])=><button key={key} aria-pressed={(draft.familiarity??'balanced')===key} onClick={()=>set({...draft,familiarity:key})}>
       {ru?name:en}<small>{ru?caption:hint}</small>
      </button>)}
    </div></fieldset>
    {draft.vibe==='favorite'&&<p>{ru?'В настроении «Любимое» приоритет у знакомых треков.':'Favorites prioritizes familiar tracks.'}</p>}
    <details><summary>{ru?'Настроение и язык':'Mood & language'}<small>{moods[draft.vibe][ru?0:1]} · {languages.find(l=>l[0]===draft.language)?.[ru?1:2]}</small></summary>
     <fieldset><legend>{ru?'Настроение':'Mood'}</legend><div className="wave-options">
       {WAVE_VIBES.map(v=><button key={v} aria-pressed={draft.vibe===v} onClick={()=>set({...draft,vibe:v})}>{moods[v][ru?0:1]}</button>)}
     </div></fieldset>
     <fieldset><legend>{ru?'Язык песен':'Song language'}</legend><div className="wave-options">
       {languages.map(([key,name,en])=><button key={key} aria-pressed={draft.language===key} onClick={()=>set({...draft,language:key})}>{ru?name:en}</button>)}
     </div></fieldset>
    </details>
    <footer><button onClick={close}>{ru?'Отмена':'Cancel'}</button>
     <button onClick={()=>{apply(draft);close()}}><PlayIcon size={15}/>{ru?'Слушать':'Listen'}</button></footer>
   </div>}
  </dialog>
 </>
}
