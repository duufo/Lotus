import {PreviewDots} from '../components/PreviewDots'
import {SquishSwitch} from '../components/beta-ui/SquishSwitch'
import {useState,type PointerEvent} from 'react'
import {position,controls,actions,bindings,combo,defaults,display,geometry,place,shortcuts,type Action,type Floating} from './options'
import type {Settings,Track} from '../types'
import {Card} from './Remote'

type Props={settings:Settings;onChange:(patch:Partial<Settings>)=>void;track?:Track}
export function Hotkeys({settings,onChange}:Props){
 const keys=bindings(settings.keys),[listen,set]=useState<Action>()
 return <div className="dt-keys dt-panel"><p>Нажмите на сочетание и введите новое. Esc отменяет ввод, Delete снимает назначение. Занятые сочетания меняются местами. Работают в окне Lotus.</p>
 {['Плеер','Текст и оверлей','Навигация'].map((title,i)=><section key={title}><h3>{title}</h3>
 {actions.slice([0,13,16][i],[13,16,actions.length][i]).map(a=><button key={a} aria-pressed={listen===a} onClick={()=>set(a)} onBlur={()=>set(undefined)} onKeyDown={e=>{
  if(listen!==a||e.key==='Tab')return
  e.preventDefault();e.stopPropagation()
  if(e.repeat||['Control','Meta','Shift','Alt'].includes(e.key))return
  set(undefined)
  if(e.key==='Escape')return
  const code=['Delete','Backspace'].includes(e.key)?'':combo(e)
  const other=actions.find(k=>code&&keys[k]===code)
  if(other)keys[other]=keys[a]
  onChange({keys:{...keys,[a]:code}})
 }}><span>{shortcuts[a][0]}</span>{listen===a?'Введите сочетание…':keys[a]?display(keys[a]).map((v,j)=><kbd key={j}>{v}</kbd>):'—'}</button>)}</section>)}
 <button className="dt-reset" onClick={()=>onChange({keys:{}})}>Вернуть стандартные сочетания</button></div>
}
export function OverlaySettings({settings,onChange,track}:Props){
 const o={...defaults,...settings.floating}
 const patch=(v:Partial<Floating>)=>onChange({floating:{...o,...v}})
 const toggle=(title:string,value:boolean,change:()=>void)=><button type="button" className="setting-switch flex w-full items-center gap-4 rounded-2xl px-4 py-3 text-left transition" role="switch" aria-checked={value} onClick={change}><span className="min-w-0 flex-1 text-[13px] font-bold text-white">{title}</span><SquishSwitch checked={value} animate={settings.animations!=='none'}/></button>
 const flag=(k:keyof Floating,title:string)=>toggle(title,!!o[k],()=>patch({[k]:!o[k]}))
 const range=(k:keyof Floating,title:string,min:number,max:number,suffix=' px')=><label>{title}<input type="range" style={{backgroundImage:'linear-gradient(90deg,rgb(var(--c-accent)) '+((+o[k]-min)/(max-min)*100)+'%,transparent 0)'}} min={min} max={max} value={+o[k]} onChange={e=>patch({[k]:+e.target.value})}/><output>{o[k]}{suffix}</output></label>
 const [w,h]=geometry(o,o.stay)
 const sw=globalThis.screen?.availWidth||1920,sh=globalThis.screen?.availHeight||1080
 const rw=Math.min(.94,w/sw),rh=Math.min(.94,h/sh)
 const move=(e:PointerEvent<HTMLDivElement>)=>{
  const r=e.currentTarget.getBoundingClientRect()
  patch(position(o,(e.clientX-r.left)*sw/r.width,(e.clientY-r.top)*sh/r.height,sw,sh))
 }
 const zoom=Math.min(o.scale/100,1.15)
 const [pw,ph]=geometry({...o,scale:100})
 const choices=(k:'style'|'mode',opts:string[][])=><div className="dt-options">{opts.map(([id,label])=><button key={id} aria-pressed={o[k]===id} onClick={()=>patch({[k]:id})}>{label}</button>)}</div>
 return <div className="dt-panel">
 <div className="dt-preview"><PreviewDots secondary/>
 <div style={{width:pw,height:ph,zoom,maxWidth:'100%'}}><Card large={false} demo s={{o,title:track?.title||'Orbit',artist:track?.artist||'Lotus',art:track?.artwork||'',line:'Так выглядит строка песни',time:78,duration:203,playing:true,liked:true,volume:.6,muted:false,shuffle:false,repeat:'off',light:false}}/></div>
 </div>
 <section>{flag('enabled','Показывать при сворачивании Lotus')}<p>Оверлей появляется, когда Lotus свёрнут или скрыт в трее. Перетащите оверлей мышью или укажите место на схеме. Пока оверлей включён, закрытие окна сворачивает Lotus в трей. ПКМ по оверлею скрывает его, двойной щелчок открывает Lotus.</p></section>
 <section><h3>Положение на экране</h3>
 <div className="dt-monitor" role="group" aria-label="Расположение оверлея" tabIndex={0} style={{aspectRatio:sw/sh}} onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);move(e)}} onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))move(e)}} onKeyDown={e=>{
 if(!e.key.startsWith('Arrow'))return
 e.preventDefault();e.stopPropagation()
 patch({x:place(o.x+.06*(Number(e.key==='ArrowRight')-Number(e.key==='ArrowLeft')),o.snap),y:place(o.y+.06*(Number(e.key==='ArrowDown')-Number(e.key==='ArrowUp')),o.snap)})
 }}><i style={{width:rw*100+'%',height:rh*100+'%',left:o.x*(1-rw)*100+'%',top:o.y*(1-rh)*100+'%'}}/></div>
 {flag('snap','Привязка к центру и краям')}{flag('vertical','Вертикально у боковых краёв')}</section>
 <section><h3>Управление</h3>{flag('hover','Кнопки при наведении')}{flag('stay','Всегда показывать кнопки')}{!o.stay&&o.hover&&range('delay','Задержка скрытия',0,1200,' мс')}<h3>Кнопки оверлея · до четырёх</h3><div className="dt-options">{controls.map(id=><button key={id} disabled={!o.buttons.includes(id)&&o.buttons.length>=4} aria-pressed={o.buttons.includes(id)} onClick={()=>patch({buttons:o.buttons.includes(id)?o.buttons.filter(k=>k!==id):[...o.buttons,id]})}>{shortcuts[id][0]}</button>)}</div></section>
 <section><h3>Форма и размер</h3>
 {choices('style',[['soft','Мягкая'],['square','Квадрат'],['pill','Капсула'],['glass','Стекло']])}
 {range('scale','Масштаб',70,150,'%')}{range('width','Ширина',270,420)}{range('height','Высота строки',48,86)}{range('radius','Скругление',4,36)}{range('size','Текст',12,17)}</section>
 <section><h3>Оформление</h3>{choices('mode',[['art','Обложка'],['solid','Цвет'],['gradient','Градиент']])}
 <label>Акцент<input type="color" value={o.accent} onChange={e=>patch({accent:e.target.value})}/></label>
 {range('opacity','Непрозрачность фона' ,20,100,'%')}{o.mode==='art'?<>{range('blur','Размытие',0,40)}{range('dark','Затемнение',10,95,'%')}</>:<label>Фон<input type="color" value={o.background} onChange={e=>patch({background:e.target.value})}/></label>}
 {flag('visualizer','Мини-визуализатор')}
 {flag('lyrics','Текст песни по строкам')}{flag('progress','Прогресс на фоне')}{flag('cover','Миниатюра обложки')}{flag('animate','Анимации')}</section>
 <button className="dt-reset" onClick={()=>patch({...defaults,enabled:o.enabled})}>Сбросить оформление и положение</button></div>
}
