import {Avatar} from '../components/ProfileCard'
import { GooeyNav } from '../components/ClassicGooeyNav';
import {useLayoutEffect,useRef,useState} from 'react';
import type {Profile,View,Settings} from '../types';
import {MenuIcon,HomeIcon,LibraryIcon,SearchIcon,SettingsIcon} from '../components/icons';

const tabs=[['home','Главная',HomeIcon],['library','Медиатека',LibraryIcon],['search','Поиск',SearchIcon],['settings','Настройки',SettingsIcon]] as const;

export function PhoneNav({view,go,profile,settings,miniVisible}:{miniVisible:boolean;settings:Settings;view:View;go:(v:View)=>void;profile:Profile}){
 const nav=useRef<HTMLElement>(null);
 const [folded,fold]=useState(false);
 const enabled=miniVisible&&settings?.miniCollapse!==false;
 const compact=enabled&&folded;
 useLayoutEffect(()=>{
  const root=nav.current?.closest<HTMLElement>('[data-phone]');
  if(root)root.dataset.folded=String(compact);
 },[compact]);
 useLayoutEffect(()=>{
  const root=nav.current?.closest<HTMLElement>('[data-phone]');
  if(!root)return;
  root.dataset.section=view;
  fold(false);
  const main=root.querySelector('main');
  if(!enabled||!main)return;
  let previous:Element|null=null,last=0,distance=0;
  function scroll(event:Event){
   const el=event.target;
   if(!(el instanceof HTMLElement)||el.scrollHeight<=el.clientHeight+1||el.closest('.mini-studio,textarea,select'))return;
   const top=Math.max(0,el.scrollTop);
   if(previous!==el){last=0;distance=0;previous=el}
   const delta=top-last;
   last=top;
   if(top<=6){fold(false);distance=0;return}
   if(distance*delta<0)distance=0;
   distance+=delta;
   if(Math.abs(distance)>=14){fold(distance>0);distance=0}
  }
  // Nested settings and collection routes can replace the scroller without changing view.
  const watcher=new MutationObserver(()=>{
   if(previous&&!main.contains(previous)){previous=null;fold(false)}
  });
  watcher.observe(main,{childList:true,subtree:true});
  main.addEventListener('scroll',scroll,{capture:true,passive:true});
  return ()=>{main.removeEventListener('scroll',scroll,true);watcher.disconnect()};
 },[view,enabled]);

 const selected=tabs.findIndex(([id])=>id===(view==='stats'||view==='profile'?'settings':view));
 return <nav ref={nav} style={{'--nav-alpha':1-(settings?.navTransparency??31)/100} as React.CSSProperties} className="ph-nav" aria-label="Разделы">
  <GooeyNav active={selected} selector=":scope > button[data-tab]" />
  {tabs.map(([id,label,Icon],index)=>{
   const avatar=id==='settings'&&view==='settings';
   const expand=compact&&id==='home';
   const title=expand?'Все разделы':avatar?'Профиль':label;
   return <button data-tab={id} key={id} aria-label={title} aria-current={selected===index?'page':undefined} tabIndex={compact&&!expand&&id!=='search'?-1:0} onClick={()=>expand?fold(false):go(avatar?'profile':id)}>
    {id==='home'&&<MenuIcon className="dock-menu" size={23}/>}
    {avatar?<Avatar profile={profile} size={26}/>:<Icon size={23}/>}
    <small className="dock-label">{avatar?title:label}</small>
   </button>
  })}
 </nav>
}
