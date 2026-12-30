import {useState} from 'react';
import {ResponsePlot} from './ResponsePlot';
import type {Settings} from '../types';
import {hz,levels,speed} from '../tone';
import { Fader } from './beta-ui/Fader';
import { RubberSegment } from './beta-ui/RubberSegment';
import { useReducedMotion } from './beta-ui/useReducedMotion';
import {Rail} from './Rail';

const groups:Record<string,Record<string,number[]>>={
 'Улучшение':{
  'Hi-Fi':[2,1.5,.5,0,-.5,0,.5,1.5,2,2.5],'Чёткость':[-1,-1,0,-1,-1,1,2,3,2,1],'Тепло':[2,3,3,2,1,0,0,-1,-1,-2],
  'Простор':[1,1,0,-1,-2,-1,.5,2,3,3],'Наушники':[3,2,1,0,-1,0,1,-1,2,1],'Ноутбук':[-3,0,3,2,0,1,3,2,1,0],
  'Ночь':[-5,-4,-3,0,1,2,1,-1,-3,-5],'Плотность':[2,3,2,2,0,0,1,0,-1,-1],'Мягкость':[1,1,1,0,0,0,-1,-2,-3,-2]},
 'Жанры':{
  'Поп':[1,2,1,-1,0,2,2,1,2,1],'Рок':[4,3,1,-2,-1,1,3,4,3,2],'Хип-хоп':[6,5,3,0,-1,1,2,1,2,0],
  'Электроника':[5,4,2,0,-2,-1,1,3,4,5],'Джаз':[2,1,0,1,1,-1,1,2,3,2],'Классика':[2,1,0,0,-1,0,1,2,2,3],
  'Акустика':[0,1,2,1,0,1,2,3,1,0],'R&B':[4,3,1,0,1,2,1,0,2,2],'Lo-Fi':[0,2,3,1,0,-1,-2,-3,-4,-6]},
 'Акценты':{
  'Ровный':hz.map(()=>0),'Бас':[6,5,4,2,0,-1,0,1,1,0],'Вокал':[-3,-2,-1,0,2,4,4,2,0,-1],
  'Саб-бас':[6,4,1,0,0,0,0,0,0,0],'Гитара':[-1,0,2,2,1,2,3,1,-1,0],'Воздух':[0,0,0,0,0,0,1,2,4,5],
  'Без гула':[-4,-3,-2,-3,-1,0,0,0,0,0],'Речь':[-6,-4,-2,0,1,3,4,2,0,-2],'Тарелки':[0,0,-1,-1,-1,0,1,3,4,3]},
 'Мои':{}
};
export function TonePanel({settings,onChange,analyser}:{settings:Settings;onChange:(patch:Partial<Settings>)=>void;analyser?:()=>AnalyserNode|null}){
 const [group,select]=useState('Улучшение');
 const [name,rename]=useState('');
 const enabled=settings.eqEnabled!==false;
 const saved=settings.eqSaved??[];
 const curves=group==='Мои'?Object.fromEntries(saved.map(s=>[s.name,s.bands])):groups[group];
 const reduced=useReducedMotion();
 const bits=!globalThis.window?.lotusNative;
 const animate=!reduced && settings.animations!=='none';
 const bands=levels({...settings,eqEnabled:true}), tempo=speed(settings.tempo);
 const apply=(eqBands:number[])=>onChange({eqEnabled:true,eqBands,eqPreset:eqBands.some(Boolean)?'custom':'flat',eqBass:eqBands[1],eqVocal:eqBands[5],eqTreble:eqBands[8]});
 return <div className="tone-panel">
  <header><strong>Эквалайзер</strong><button className="eq-reset" onClick={()=>apply(hz.map(()=>0))}>Сбросить</button>
   <button className="eq-power" role="switch" aria-label="Эквалайзер" aria-checked={enabled} onClick={()=>onChange({eqEnabled:!enabled})}/></header>
  <RubberSegment animate={animate} value={group} options={Object.keys(groups).map(key=>({key,label:key}))} onChange={select}/>
  {group==='Мои'&&<form className="eq-save" onSubmit={e=>{e.preventDefault();const title=name.trim();if(!title)return;
   onChange({eqSaved:[{name:title,bands},...saved.filter(s=>s.name!==title)]});rename('')}}>
   <input placeholder="Название пресета" aria-label="Название пресета" maxLength={26} value={name} onChange={e=>rename(e.target.value)}/>
   <button disabled={!name.trim()}>{saved.some(s=>s.name===name.trim())?'Обновить':'Сохранить'}</button>
  </form>}
  <div className="eq-grid">{Object.entries(curves).map(([key,values])=><div key={key}>
    <button aria-pressed={values.every((v,i)=>bands[i]===v)} onClick={()=>apply(values)}>{key}</button>
    {group==='Мои'&&<button aria-label={'Удалить '+key} onClick={()=>onChange({eqSaved:saved.filter(s=>s.name!==key)})}>×</button>}
  </div>)}</div>
  <ResponsePlot bands={enabled?bands:hz.map(()=>0)} animate={animate} analyser={analyser}/>
  <div className="tone-bands">{hz.map((f,i)=>bits?<div className="bits-band" key={f}>
    <span>{bands[i]>0?'+':''}{bands[i]}</span>
    <Fader vertical step={.5} label={f+' Гц'} display={bands[i]+' дБ'} value={bands[i]} min={-12} max={12} reset={0}
      onChange={gain=>apply(bands.map((v,j)=>i===j?gain:v))}/>
    <span>{f>=1000?f/1000+'k':f}</span>
  </div>:<label key={f}>
    <span>{bands[i]>0?'+':''}{bands[i]}</span>
    <Rail min={-12} max={12} step={.5} value={bands[i]} aria-label={f+' Гц'} aria-valuetext={bands[i]+' дБ'} onDoubleClick={()=>apply(bands.map((v,j)=>j===i?0:v))} onChange={e=>apply(bands.map((v,j)=>j===i?+e.target.value:v))}/>
    <span>{f>=1000?f/1000+'k':f}</span>
  </label>)}</div>
  {!bits && <header><strong>Темп трека</strong><button aria-label="Сбросить темп" onClick={()=>onChange({tempo:1})}>{tempo.toFixed(2)}×</button></header>}
  {bits?<Fader label="Темп трека" display={tempo.toFixed(2)+'×'} min={.5} max={2} step={.01} reset={1} value={tempo} onChange={tempo=>onChange({tempo})}/>:
  <Rail aria-label="Темп трека" className="w-full" min={.5} max={2} step={.01} value={tempo} onChange={e=>onChange({tempo:+e.target.value})}/>}
  {<RubberSegment animate={animate} value={String(tempo)} options={[.5,.75,1,1.25,1.5,2].map(n=>({key:String(n),label:n+'×'}))}
    onChange={v=>onChange({tempo:Number(v)})}/>}
 </div>
}
