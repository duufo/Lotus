import { PreviewDots } from '../components/PreviewDots'
import {RubberSegment} from '../components/beta-ui/RubberSegment'
import {useLayoutEffect,useMemo,useState,type CSSProperties} from 'react';
import {CheckIcon,HeartIcon,HomeIcon,LibraryIcon,PlayIcon,SearchIcon,SettingsIcon} from '../components/icons';
import type {Settings} from '../types';
import {currentPalette,presets,rgb,scheme,valid,type Palette} from './palette';


export function usePhoneTheme(settings:Settings,phone:boolean,isLight=settings.theme==='light'){
 const {page,panel,accent,ink,dim,line,raised,onAccent}=useMemo(
  ()=>scheme(currentPalette(settings),isLight),[settings,isLight]);
 useLayoutEffect(()=>{
  if(!phone)return;
  const root=document.documentElement;
  const meta=document.querySelector('meta[name=theme-color]');
  const original=meta?.getAttribute('content');
  const tokens={page,panel,accent,ink,dim,line,raised,onAccent};
  for(const [key,value] of Object.entries(tokens)){
   root.style.setProperty('--vc-'+key,rgb(value).join(' '));
  }
  meta?.setAttribute('content',page);
  window.dispatchEvent(new CustomEvent('lotus-theme',{detail:isLight}));
  return ()=>{
   for(const key of Object.keys(tokens))root.style.removeProperty('--vc-'+key);
   if(original)meta?.setAttribute('content',original);
  };
 },[phone,isLight,page,panel,accent,ink,dim,line,raised,onAccent]);
}

function sample(p:Palette,light:boolean){
 const {page,panel,accent,ink,dim,onAccent}=scheme(p,light);
 return {'--paper-bg':page,'--paper-card':panel,'--paper-ink':ink,'--paper-sub':dim,'--paper-tone':accent,'--paper-icon':onAccent} as CSSProperties;
}
function Preview({p,light}:{p:Palette;light:boolean}){
 return <div className="vc-sample" style={sample(p,light)} aria-label="Пример оформления главной"><PreviewDots secondary/>
  <strong>Главная</strong>
  <div className="vc-albums">{['Orbit','Sunrise','Forest'].map(name=><div key={name}><span/>{name}</div>)}</div>
  <div className="vc-dock"><span/><div>Orbit<small>Lotus</small></div><HeartIcon filled size={17}/><PlayIcon size={28}/></div>
  <div className="vc-tabs"><HomeIcon/><LibraryIcon/><SearchIcon/><SettingsIcon/></div>
 </div>;
}
type Props={settings:Settings;onChange:(patch:Partial<Settings>)=>void};
export function PhoneTheme({settings:s,onChange}:Props){
 const light=s.theme==='light'||(s.theme==='system'&&document.documentElement.classList.contains('light'));
 const selected=currentPalette(s);
 const saved=(s.phoneColors??[]).filter(p=>valid(p.page)&&valid(p.accent));
 const [draft,edit]=useState<Palette|null>(null);
 const [confirm,ask]=useState(false);
 const editing=saved.some(p=>p.id===draft?.id);
 const complete=draft&&valid(draft.accent)&&valid(draft.page)&&draft.name.trim();
 const preview=draft?{...draft,page:valid(draft.page)?draft.page:selected.page,accent:valid(draft.accent)?draft.accent:selected.accent}:selected;
 function apply(p:Palette,day=light,patch:Partial<Settings>={}){
  const colors=scheme(p,day);
  onChange({phonePalette:p.id,theme:day?'light':'dark',colorPreset:'custom',accentColor:colors.accent,
    backgroundColor:colors.page,background:'classic',...patch});
  edit(null);ask(false);
 }
 function start(p?:Palette){
  const colors=scheme(selected,light);
  edit(p??{id:'custom-'+Date.now(),name:'Моя палитра '+(saved.length+1),light,page:colors.page,accent:colors.accent});
  ask(false);
 }
 function tile(p:Palette){
  const active=p.id===selected.id;
  return <button key={p.id} style={sample(p,light)} aria-pressed={active} onClick={()=>apply(p)}>
   <span>{active&&<CheckIcon size={16}/>}</span>{p.name}
  </button>;
 }
 if(draft)return <div className="vc-theme">
  <Preview p={preview} light={light}/>
  <label>Название<input maxLength={32} value={draft.name} onChange={e=>edit({...draft,name:e.target.value})}/></label>
  {(['accent','page'] as const).map(key=><label key={key}>{key==='page'?'Фон':'Акцент'}
   <span><input type="color" aria-label={key==='page'?'Цвет фона':'Цвет акцента'} value={preview[key]} onChange={e=>edit({...draft,[key]:e.target.value})}/>
   <input aria-invalid={!valid(draft[key])} value={draft[key]} placeholder="#123456" autoCapitalize="characters" maxLength={7} onChange={e=>{
    const hex=e.target.value.trim();edit({...draft,[key]:hex&&!hex.startsWith('#')?'#'+hex:hex});
   }}/></span>
  </label>)}
  <small>{!valid(draft.page)||!valid(draft.accent)?'Введите шесть знаков HEX, например #B58AFF.':'Поверхности и контраст подбираются автоматически для обоих режимов.'}</small>
  <div className="vc-actions"><button onClick={()=>edit(null)}>Отмена</button>
   <button disabled={!complete} onClick={()=>{
    const p={...draft,name:draft.name.trim()};
    apply(p,light,{phoneColors:editing?saved.map(item=>item.id===p.id?p:item):[...saved,p]});
   }}>Сохранить</button></div>
  {editing&&<button onClick={()=>{
   if(!confirm)return ask(true);
   const phoneColors=saved.filter(p=>p.id!==draft.id);
   if(selected.id===draft.id)apply(presets[12],light,{phoneColors});
   else {onChange({phoneColors});edit(null)}
  }}>{confirm?'Подтвердить удаление':'Удалить палитру'}</button>}
 </div>;
 return <div className="vc-theme">
  <Preview p={selected} light={light}/>
  <strong>Режим оформления</strong>
  <RubberSegment className="vc-actions">{[true,false].map(day=><button key={String(day)} aria-pressed={light===day}
    onClick={()=>apply(selected,day,{background:s.background==='oled'?'classic':s.background,
      ...(selected.id==='legacy'?{phoneColors:[...saved,selected]}:{})})}>{day?'Светлая':'Тёмная'}</button>)}</RubberSegment>
  <strong>Цвет</strong>
  {(s.background==='dynamic'||s.background==='image')&&<small>Выбор палитры заменит текущий фон. Его можно вернуть в разделе «Фоновое изображение».</small>}
  {saved.length>0&&<RubberSegment className="vc-palettes">{saved.map(tile)}</RubberSegment>}
  {saved.some(p=>p.id===selected.id)&&<button onClick={()=>start(selected)}>Изменить палитру</button>}
  <button onClick={()=>start()}>＋ Создать свою палитру</button>
  <RubberSegment className="vc-palettes">{presets.map(tile)}</RubberSegment>
  <button onClick={()=>apply(presets[12],false,{background:'classic'})}>Вернуть стандартную тему</button>
 </div>;
}
