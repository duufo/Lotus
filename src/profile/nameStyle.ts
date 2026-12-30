import type {CSSProperties} from 'react'
import type {Profile} from '../types'
import '../assets/fonts/profile-fonts.css'
import './nameEffects.css'

export const fonts=['Inter','Pacifico','Caveat','Unbounded','Marck Script','Rubik Dirt','Comfortaa','Lobster','Press Start 2P','Russo One','Rubik Glitch','Playfair Display','JetBrains Mono','Amatic SC','Rubik Mono One','Neucha','Alumni Sans','Roboto']
export const effects=['Обычный','Свечение','Контур','Тень','Мерцание','Хром','Призма','Неон','Глубина','Ледяной блик','Сбой','Закат','Спектр','Эхо','Подложка']
const aliases:Record<string,string>={default:'Inter',playfair:'Playfair Display',mono:'JetBrains Mono',pixel:'Press Start 2P',orbitron:'Unbounded',bungee:'Rubik Mono One',russo:'Russo One',amatic:'Amatic SC'}
export function familyOf(value=''){
 return fonts.find(f=>f.toLowerCase()===value.toLowerCase())??aliases[value.toLowerCase()]??'Inter'
}
const legacy:Record<string,string>={none:'Обычный',glow:'Свечение',neon:'Неон',glitch:'Сбой',gradient:'Спектр',highlight:'Подложка',pulse:'Мерцание','3d':'Глубина',retro:'Призма'}
export const effectOf=(value:string)=>legacy[value]??value
export function nameStyle(p:Profile):CSSProperties{
 const font=familyOf(p.nicknameFont)
 const ink=p.look?.ink||'#ffffff'
 const style:CSSProperties={'--app-font':JSON.stringify(font),fontFamily:JSON.stringify(font),fontWeight:['Inter','Playfair Display','JetBrains Mono','Roboto'].includes(font)?800:font==='Comfortaa'||font==='Unbounded'||font==='Alumni Sans'?700:400,color:ink,letterSpacing:'normal'} as CSSProperties
 function paint(colors:string,animated=false):CSSProperties{
  return {backgroundImage:'linear-gradient(' + colors + ')',backgroundSize:animated?'240% 100%':'100% 100%',backgroundClip:'text',WebkitBackgroundClip:'text',WebkitTextFillColor:'transparent',animation:animated?'lp-sweep 4s ease-in-out infinite alternate':undefined}
 }
 const variants:Record<string,CSSProperties>={
  'Свечение':{textShadow:'0 0 .18em currentColor,0 0 .46em currentColor'},
  'Контур':{WebkitTextStroke:'1px currentColor',WebkitTextFillColor:'transparent'},
  'Тень':{textShadow:'.07em .1em 0 #0009,0 .16em .28em #000'},
  'Мерцание':{animation:'lp-shimmer 1.8s ease-in-out infinite alternate'},
  'Хром':paint('180deg,#8b9fb9 5%,white 43%,#556177 49%,#e0f6ff 69%,#8392a3'),
  'Призма':{textShadow:'-.06em .02em #00d9ff,.06em -.02em #ff2965'},
  'Неон':{color:'#fff',textShadow:'0 0 .08em white,0 0 .22em '+ink+',0 0 .52em #ae4fff,0 0 .85em #683aff'},
  'Глубина':{textShadow:'0 1px #999,0 2px #777,0 3px #555,0 4px #333,0 6px 6px #000b'},
  'Ледяной блик':paint('110deg,#5fbaff,#bffaff 34%,white 46%,#63caff 55%,#c2fff5',true),
  'Сбой':{animation:'lp-split 2.8s steps(1) infinite'},
  'Закат':paint('120deg,#ffdb8d,#ff786e,#ff86cf,#bb8aff'),
  'Спектр':paint('105deg,#ff7cbb,#ffe897,#7affe0,#83abff,#d38fff,#ff7cbb',true),
  'Эхо':{textShadow:'.055em .08em #7d8affbb,.11em .16em #ba63ff99,.165em .24em #fb7ec155'},
  'Подложка':{backgroundColor:'#ffffff24',borderRadius:8}
 }
 return {...style,...variants[effectOf(p.nicknameEffect)]}
}
