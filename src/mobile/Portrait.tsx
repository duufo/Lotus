import {AvatarCrop} from './AvatarCrop'
import {ProfileLibrary} from './ProfileLibrary'
import {useEffect,useState} from 'react'
import {motion} from 'motion/react'
import {Photo} from '../profile/Canvas'
import {Face,Ornaments,Wheel,nameStyle} from './PortraitControls'
import {ArtistAvatar} from '../components/ArtistAvatar'
import {Links} from '../components/ProfileCard'
import {Headphones} from '../components/lucide'
import {CloseIcon,ChevronLeftIcon} from '../components/icons'
import type {AppData,Profile} from '../types'


const media=[['ornament','Украшение'],['avatar','Фото'],['banner','Баннер']] as const
const text=[['nickname','Имя'],['font','Шрифт'],['color','Цвет'],['effect','Эффект'],['username','Никнейм'],['bio','О себе'],['status','Статус']] as const
type Panel=typeof media[number][0]|typeof text[number][0]
const positions=[['left','Слева'],['center','По центру'],['right','Справа']] as const

export function Portrait({data,save,back,stats,initial}:{initial?:Panel;data:AppData;save:(p:Partial<Profile>)=>void;back:()=>void;stats:()=>void}){
 const [draft,set]=useState<Profile|null>(initial?data.profile:null)
 const [panel,show]=useState<Panel|null>(initial??null)
 const [before,snapshot]=useState<Profile|null>(null)
 const photo=media.some(([id])=>id===panel)
 const tabs=initial?[...text,...media]:photo?media:text
 const wheel=panel==='color'||panel==='font'||panel==='effect'
 function open(id:Panel){snapshot(draft);patch({});show(id)}
 const [error,warn]=useState('')
 const [crop,setCrop]=useState<ImageBitmap>()
 useEffect(()=>()=>crop?.close(),[crop])
 const [busy,wait]=useState(false)
 const p=draft??data.profile
 const side=p.alignment??'left'
 const align=side==='left'?'flex-start':side==='right'?'flex-end':'center'
 const artists=[...new Set([...(data.settings.likedArtists??[]),...Object.keys(data.stats.artistSeconds).sort((a,b)=>data.stats.artistSeconds[b]-data.stats.artistSeconds[a]),...(data.recentTracks??[]).map(t=>t.artist)])].slice(0,5)
 const patch=(delta:Partial<Profile>)=>set(prev=>({...prev??data.profile,...delta}))
 const minutes=Math.floor(data.stats.secondsListened/60)
 const move=data.settings.animations!=='none'
 const transition=move?{duration:.36,ease:[.22,.85,.27,1] as const}:{duration:0}
 async function upload(file:File){
   if(panel!=='avatar'&&panel!=='banner')return
   wait(true);warn('')
   try{
    const img=await createImageBitmap(file)
    if(panel==='avatar'){setCrop(img);return}
    const canvas=document.createElement('canvas')
    const ratio=Math.min(1,1280/Math.max(img.width,img.height))
    canvas.width=Math.max(1,Math.round(img.width*ratio));canvas.height=Math.max(1,Math.round(img.height*ratio))
    canvas.getContext('2d')!.drawImage(img,0,0,canvas.width,canvas.height);img.close()
    patch({[panel]:canvas.toDataURL('image/jpeg',.88),look:{...p.look,crops:{...p.look?.crops,[panel]:undefined}}})
   }catch{warn('Не удалось открыть фото. Выберите другое изображение.')}finally{wait(false)}
 }
 const close=()=>{if(busy)return;warn('');if(initial){back();return}if(panel){set(before);show(null)}else if(draft)set(null);else back()}
 if(crop)return <AvatarCrop bitmap={crop} cancel={()=>setCrop(undefined)} done={avatar=>{
  patch({avatar,banner:p.banner===p.avatar?'':p.banner,look:{...p.look,crops:{...p.look?.crops,avatar:undefined}}})
  setCrop(undefined)
 }}/>
 return <div className="portrait" data-edit={!!draft} data-panel={panel||undefined} style={{textAlign:side}}>
  <div className="portrait-sky" onClick={()=>!panel&&open('banner')}><Photo p={p} field={p.banner?'banner':'avatar'}/></div>
  <div className="portrait-tools"><button data-phone-detail aria-label="Назад" onClick={close}>{draft?<CloseIcon/>:<ChevronLeftIcon/>}</button>
   {panel?<div>{tabs.map(([id,label])=><button key={id} disabled={busy} aria-pressed={id===panel} onClick={e=>{show(id);if(!initial)e.currentTarget.scrollIntoView({inline:"center",block:"nearest",behavior:move?"smooth":"auto"})}}>{label}</button>)}</div>:
   draft?<button onClick={()=>open('banner')}>Баннер</button>:<button onClick={stats}>Статистика</button>}
  </div>
  {panel?<div key={panel} className="portrait-panel">
    <div className="portrait-stage" data-identity={wheel||panel==='nickname'||panel==='username'}>
      {(wheel||panel==='nickname'||panel==='username')&&<div className="portrait-avatar identity-face"><Face p={p}/></div>}
      {photo&&panel!=='banner'&&<div className="portrait-avatar"><Face p={p}/></div>}
      {panel==='ornament'&&<Ornaments p={p} patch={patch}/>}
      {wheel&&<>
        {panel==='color'&&<b className="ink-preview" style={nameStyle(p)}>{p.nickname}</b>}
        <Wheel mode={panel} p={p} patch={patch}/>
      </>}
      {!photo&&!wheel&&(panel==='bio'?<textarea aria-label="О себе" autoFocus maxLength={240} placeholder="О себе" value={p.bio} onChange={e=>patch({bio:e.target.value})}/>:
       <input key={panel} autoFocus aria-label={tabs.find(t=>t[0]===panel)?.[1]} style={panel==='nickname'?nameStyle(p):undefined} maxLength={panel==='status'?100:panel==='username'?32:40} placeholder={tabs.find(t=>t[0]===panel)?.[1]} value={panel==='nickname'?p.nickname:panel==='username'?p.username:p.status} onChange={e=>patch({[panel]:panel==='username'?e.target.value.replace(/^@/,''):e.target.value})}/>)}
    </div>
    {error&&<p role="alert">{error}</p>}
    <div className="portrait-choices">
      {(panel==='avatar'||panel==='banner')&&<>
      <button disabled={busy} onClick={()=>patch({[panel]:''})}>Убрать</button>
      <label>{busy?'Загрузка…':'Галерея'}<input type="file" accept="image/*" disabled={busy} onChange={e=>{const f=e.target.files?.[0];if(f)void upload(f)}}/></label></>}
      {panel==='color'&&<label>Свой цвет<input type="color" value={p.look?.ink||'#ffffff'} onChange={e=>patch({look:{...p.look,ink:e.target.value}})}/></label>}
      <button className="portrait-save" disabled={busy||!p.nickname.trim()} onClick={()=>initial?save({...p,nickname:p.nickname.trim()}):show(null)}>Готово</button>
    </div>
  </div>:<>
  <div className="portrait-name" style={{alignItems:align}}>
    <motion.button layout="position" transition={transition} className="portrait-avatar" aria-label="Фото профиля" onClick={()=>open('avatar')}><Face p={p}/></motion.button>
    <motion.h1 layout="position" transition={transition} style={nameStyle(p)}><button onClick={()=>open('nickname')}>{p.nickname||'Слушатель'}</button></motion.h1>
    {(p.username||draft)&&<motion.b layout="position" transition={transition}><button onClick={()=>open('username')}>@{p.username||'никнейм'}</button></motion.b>}
  </div>
    {draft?<><div className="portrait-align">{positions.map(([id,label])=><button key={id} aria-pressed={side===id} onClick={()=>patch({alignment:id})}>{side===id&&<motion.i layoutId="portrait-position" transition={transition}/>}<span>{label}</span></button>)}</div>
    </>:null}
    {(draft||p.bio)&&<p><button onClick={()=>open('bio')}>{p.bio||'О себе'}</button></p>}
    {(draft||p.status)&&<p><button onClick={()=>open('status')}>{p.status||'Статус'}</button></p>}
    {!draft&&<Links profile={p}/>}
    {(draft||!p.hideTime)&&<div className="portrait-line" style={{justifyContent:align}}>
      <Headphones size={19}/><span>{minutes>=60?Math.floor(minutes/60)+' ч ':''}{minutes%60} мин</span>
      {draft&&<button onClick={()=>patch({hideTime:!p.hideTime})}>{p.hideTime?'Показать':'Скрыть'}</button>}</div>}
    {!draft&&<button className="portrait-save" onClick={()=>set(p)}>Изменить</button>}
    {(draft||!p.hideArtists)&&artists.length>0&&<>
      <div className="portrait-line"><strong>Артисты</strong>{draft&&<button onClick={()=>patch({hideArtists:!p.hideArtists})}>{p.hideArtists?'Показать':'Скрыть'}</button>}</div>
      <div className="portrait-artists">{artists.map(name=><button key={name} data-artist={draft?undefined:name} disabled={!!draft}><ArtistAvatar name={name} size={160}/><b>{name}</b></button>)}</div></>}
    {!draft&&<ProfileLibrary data={data}/>}
    {draft&&<button className="portrait-save" disabled={!p.nickname.trim()} onClick={()=>{save({...p,nickname:p.nickname.trim(),look:{...p.look,effect:undefined,frame:undefined,nameplate:undefined}});set(null)}}>Сохранить</button>}
  </>}
 </div>
}