import {useState} from 'react'
import {LotusIcon,LibraryIcon,ClockIcon} from '../components/icons'
import {SquishSwitch} from '../components/beta-ui/SquishSwitch'
import type {Settings} from '../types'
import {rpcDefaults,publicLink,useRpcStatus,type RpcOptions} from './discord'
import './integration.css'

export function DiscordIcon(){
 return <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path fill="currentColor" fillRule="evenodd" d="M5 4.5 9 3l.7 1.5a15 15 0 0 1 4.6 0L15 3l4 1.5c2.4 3.3 3.5 7.7 3.4 12.4-1.6 1.5-3.5 2.5-5.6 3.1l-1.2-2 2-1.1-.6-.5a12 12 0 0 1-10 0l-.6.5 2 1.1-1.2 2a15 15 0 0 1-5.6-3.1C1.5 12.2 2.6 7.8 5 4.5Zm3.4 5.3a1.9 2.2 0 1 0 0 4.4 1.9 2.2 0 1 0 0-4.4Zm7.2 0a1.9 2.2 0 1 0 0 4.4 1.9 2.2 0 1 0 0-4.4Z"/></svg>
}
const messages:Record<string,string>={off:'Rich Presence выключен',id:'Discord отклонил подключение Lotus',connecting:'Подключение…',ready:'Discord подключён · статус скрыт',live:'Discord принял статус',offline:'Нет связи с Discord. Повторим подключение автоматически.',rejected:'Discord отклонил статус. Проверьте ссылки и параметры.'}
export function DiscordSettings({settings,onChange}:{settings:Settings,onChange:(s:Partial<Settings>)=>void}){
 const o={...rpcDefaults,...settings.discord},status=useRpcStatus()
 const patch=(v:Partial<RpcOptions>)=>onChange({discord:{...o,...v}})
 const toggle=(key:'enabled'|'timeline'|'cover'|'photo'|'pause'|'listen'|'download',title:string,detail:string)=>
  <button className="rpc-row" role="switch" aria-checked={o[key]} onClick={()=>patch({[key]:!o[key]})}>
   {key==='enabled'&&<i><DiscordIcon/></i>}<span>{title}<small aria-live={key==='enabled'?'polite':undefined}>{detail}</small></span>
   <SquishSwitch checked={o[key]} animate={settings.animations!=='none'}/>
  </button>
 return <div className="rpc-settings">
  <p>Показывайте в Discord текущий трек, обложку и время воспроизведения.</p>
  <div className="rpc-group">{toggle('enabled','Приложение Discord',!o.enabled?messages.off:messages[status]||messages.rejected)}
  </div>
  <p>Запустите Discord на компьютере и включите отображение активности в настройках конфиденциальности Discord.</p>
  <h3>Параметры отображения</h3>
  <div className="rpc-group">
   <label className="rpc-row"><span>Формат статуса<small>Что показывать после «Слушает»</small></span><select value={o.format} onChange={e=>patch({format:e.target.value})}><option value="artist">Исполнитель</option><option value="title">Название трека</option><option value="app">Приложение</option></select></label>
   {toggle('timeline','Шкала времени трека','Показывать прошедшее и оставшееся время')}
   {toggle('cover','Обложка трека','Показывать обложку альбома или песни')}
   {toggle('photo','Мини-фото артиста','Добавлять фото исполнителя, если оно доступно')}
   {toggle('pause','Показывать при паузе','Оставлять статус с отметкой паузы без таймера')}
  </div>
  <h3>Кнопки профиля</h3>
  <div className="rpc-group">
   {toggle('listen','Кнопка «Слушать трек»','Открывать трек на сайте его источника')}
   {toggle('download','Кнопка «Скачать Lotus»','Добавлять ссылку на страницу загрузки Lotus')}
   {o.download&&<label className="rpc-row"><span>Страница загрузки<small>{publicLink(o.url)?'Ссылка видна в Discord':'Для кнопки нужен публичный HTTPS-адрес'}</small></span><input type="url" placeholder="https://" value={o.url} onChange={e=>patch({url:e.target.value})}/></label>}
  </div>
 </div>
}

export function AboutCard({version,open}:{version:string,open:()=>void}){
 const [copied,set]=useState(false)
 return <div className="lotus-about">
  <div className="lotus-version"><span/>v{version}</div>
  <LotusIcon size={54}/><strong>Lotus</strong>
  <p>Lotus для Windows · {version}</p>
  <button onClick={()=>void navigator.clipboard.writeText('Lotus '+version+' · Windows').then(()=>set(true)).catch(()=>set(false))}>{copied?'Версия скопирована':'Скопировать версию'}</button>
  <div className="lotus-actions">
   <button onClick={()=>void window.api.openAppFolder('userData')}><LibraryIcon size={16}/>Папка данных</button>
   <button onClick={()=>void window.api.openAppFolder('logs')}><ClockIcon size={16}/>Журналы</button>
   <button onClick={open}><DiscordIcon/>Discord RPC</button>
  </div>
 </div>
}
