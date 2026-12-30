import {Video,Minus,Plus} from './lucide';
import {createContext,useContext,useEffect,useLayoutEffect,useRef,useState,type ReactNode} from 'react';
import {speed} from '../tone';
import type {PlayerApi} from '../hooks/usePlayer';
import type {Settings,Track} from '../types';
import {libraryFiles,storedClip} from '../clipStore';
import {localCandidates,searchMetadata,type Candidate} from '../clipCatalog';
import {ExpandIcon} from './icons';

type Clip={file:File;offset:number;hidden?:boolean};
const blank=()=>{};
type Library={
  items:Map<string,Clip>;set:(id:string,clip?:Clip)=>void;select:(id:string)=>void;
  failed:(id:string)=>void;status:string;matches:Candidate[];keyPresent:boolean;
  apiKey:(value:string)=>void;files:number;importFiles:(files:File[]|null)=>void;
};
const Clips=createContext<Library>({items:new Map(),set:blank,select:blank,failed:blank,status:'',matches:[],keyPresent:false,apiKey:blank,files:0,importFiles:blank});
const offsetKey=(id:string,file:File)=>'lotus-video-offset:'+JSON.stringify([id,file.name,file.size,file.lastModified]);
export function ClipLibrary({children,track,settings,loading}:{children:ReactNode;track?:Track|null;settings:Settings;loading:boolean}){
  const [items,update]=useState(new Map<string,Clip>());
  const [files,library] =useState<File[]>([]);
  const [matches,show]=useState<Candidate[]>([]);
  const search=settings.clipSearch!==false;
  const [key,apiKey]=useState('');
  useEffect(()=>{
    if(!key||!search||loading)return;
    const hint=document.createElement('link');
    hint.rel='dns-prefetch';
    hint.href='//www.googleapis.com';
    document.head.append(hint);
    return ()=>hint.remove();
  },[key,search,loading]);
  const [status,report]=useState('');
  const [error,warn]=useState('');
  const [revision,reload]=useState(0);
  const input=useRef<HTMLInputElement>(null),target=useRef('');
  const pending=useRef(0);
  const active=useRef(track?.id);active.current=track?.id;
  const select=(id:string)=>{target.current=id;input.current?.click()};
  const auto=settings.clipAuto!==false;
  useEffect(()=>{
    let live=true;
    libraryFiles().then(result=>{if(live)library(result)}).catch(()=>warn('Хранилище видео недоступно'));
    return ()=>{live=false};
  },[]);
  const importFiles=(list:File[]|null)=>{
    warn('');
    libraryFiles(list).then(library).catch(()=>warn('Не удалось сохранить видео. Проверьте свободное место.'));
  };
  function set(id:string,clip?:Clip){
    if(clip)try{localStorage.setItem(offsetKey(id,clip.file),String(clip.offset))}catch{warn('Не удалось сохранить сдвиг')}
    if(!clip)void storedClip(id,null).then(()=>reload(x=>x+1)).catch(()=>warn('Ошибка удаления привязки'));
    if(active.current===id)update(clip?new Map([[id,clip]]):new Map());
  }
  async function assign(id:string,file:File){
    warn('');pending.current++;
    const clip={file,offset:Number(localStorage.getItem(offsetKey(id,file)))||0};
    set(id,clip);
    try{await storedClip(id,clip)}catch{warn('Видео доступно только до смены трека. Не удалось сохранить файл.')}
  }
  useEffect(()=>{
    update(new Map());warn('');
    if(!track||loading)return;
    let cancelled=false;
    const token=++pending.current;
    const id=track.id;
    void storedClip(id).catch(()=>undefined).then(saved=>{
      if(cancelled||token!==pending.current)return;
      const file=saved?.file??(search?localCandidates(files,track):undefined);
      if(!file)return;
      const offset=Number(localStorage.getItem(offsetKey(id,file))??saved?.offset??0);
      update(new Map([[id,{file,offset,hidden:!auto}]]));
    });
    return ()=>{cancelled=true};
  },[track?.id,files,search,auto,revision,loading]);
  useEffect(()=>{
    show([]);report('');
    if(!track||!key||!search||loading)return;
    const controller=new AbortController();
    const start=()=>{
      report('Поиск в каталоге YouTube…');
      searchMetadata(track,key,controller.signal).then(result=>{
        if(controller.signal.aborted)return;
        show(result);report(result.length?'':'Совпадений на YouTube нет');
      }).catch(e=>{if(!controller.signal.aborted)report(e.message||'Ошибка поиска')});
    };
    const idle=typeof requestIdleCallback==='function';
    const task=idle?requestIdleCallback(start):requestAnimationFrame(start);
    return ()=>{if(idle)cancelIdleCallback(task);else cancelAnimationFrame(task);controller.abort()};
  },[track?.id,key,search,loading]);
  function failed(id:string){
    if(active.current!==id)return;
    update(old=>{const clip=old.get(id);return clip?new Map([[id,{...clip,hidden:true}]]):old});
    warn('Видео недоступно. Выберите другой файл.');
  }
  return <Clips.Provider value={{items,set,select,failed,matches,status:error||status,keyPresent:!!key,apiKey,files:files.length,importFiles}}>
    <input hidden ref={input} type="file" accept="video/mp4,video/webm,video/ogg" onChange={event=>{
      const file=event.target.files?.[0];
      if(file&&target.current)void assign(target.current,file);
      event.target.value='';
    }}/>
    {children}
  </Clips.Provider>
}
export function ClipSettings({track}:{track?:Track}){
  const lib=useContext(Clips),file=useRef<HTMLInputElement>(null),secret=useRef<HTMLInputElement>(null);
  const clip=track&&lib.items.get(track.id);
  return <div className="video-settings">
    <strong>Мои видео · {lib.files}</strong>
    <p>Добавьте файлы с названиями «Исполнитель — Трек». Lotus сохранит копии на этом устройстве и будет подбирать видео по имени.</p>
    <input hidden ref={file} type="file" multiple accept="video/mp4,video/webm,video/ogg" onChange={e=>{
      if(e.target.files?.length)lib.importFiles(Array.from(e.target.files));e.target.value='';
    }}/>
    <div><button onClick={()=>file.current?.click()}>Добавить видео</button>
    {!!lib.files&&<button onClick={()=>{if(confirm('Убрать все копии из видеотеки Lotus? Исходные файлы сохранятся.'))lib.importFiles(null)}}>Очистить видеотеку</button>}</div>
    {track&&<><strong>{track.artist} · {track.title}</strong>
      <p>{clip?.file.name??'Нет локального видео'}</p>
      <div><button onClick={()=>lib.select(track.id)}>Выбрать другой файл</button>
      {clip&&<button onClick={()=>lib.set(track.id)}>Сбросить привязку</button>}</div>
      {clip&&<label>Сдвиг видео, с <input type="number" step=".25" value={clip.offset} onChange={e=>lib.set(track.id,{...clip,offset:Number(e.target.value)||0})}/></label>}
    </>}
    <strong>Каталог YouTube</strong>
    <p>Поиск названий и каналов по данным трека. Ключ YouTube Data API v3 действует до выхода из Lotus. В плеере используются файлы видеотеки.</p>
    <div><input ref={secret} type="password" autoComplete="off" placeholder="Ключ API" aria-label="Ключ YouTube Data API"/>
      <button onClick={()=>{if(secret.current){lib.apiKey(lib.keyPresent?'':secret.current.value.trim());secret.current.value=''}}}>{lib.keyPresent?'Отключить':'Подключить'}</button>
    </div>
    <small role="status">{lib.status}</small>
    {lib.matches.map(m=><p key={m.id}>{m.title} · {m.channel} · {Math.floor(m.duration/60)}:{String(m.duration%60).padStart(2,'0')}</p>)}
  </div>
}
export function ClipFullscreen(){
  return <button className="clip-fullscreen no-drag" aria-label="На весь экран" onClick={e=>{
      const panel=e.currentTarget.closest('.now-top') as HTMLElement;
      if(document.fullscreenElement)void document.exitFullscreen();
      else void panel.requestFullscreen().catch(()=>{});
    }}><ExpandIcon size={15}/></button>
}
export function useClip(id?:string){
  const clip=useContext(Clips).items.get(id??'');
  return clip?.hidden?undefined:clip;
}
export function ClipMenu({id,close,ru}:{id:string;close:()=>void;ru:boolean}){
  const {items,set,select}=useContext(Clips),clip=items.get(id);
  return <>
    {clip&&<button role="menuitem" onClick={()=>{set(id,{...clip,hidden:!clip.hidden});close()}}>
      {clip.hidden?(ru?'Показать видео':'Show video'):(ru?'Показать обложку':'Show artwork')}
    </button>}
    {clip&&!clip.hidden&&<div className="clip-offset">
      <button aria-label="−0,25 с" onClick={()=>set(id,{...clip,offset:clip.offset-.25})}><Minus size={16} className="inline-block align-middle shrink-0"/></button>
      <output>{ru?'Сдвиг':'Offset'} {clip.offset} {ru?'с':'s'}</output>
      <button aria-label="+0,25 с" onClick={()=>set(id,{...clip,offset:clip.offset+.25})}><Plus size={16} className="inline-block align-middle shrink-0"/></button>
    </div>}
    <button role="menuitem" onClick={()=>{close();select(id)}}>
      <Video size={17} className="inline-block align-middle shrink-0"/>
      {ru?(clip?'Заменить видео':'Выбрать видео с диска'):'Choose local video'}
    </button>
  </>
}
export function LocalClip({clip,player,tempo,background=false}:{clip:Clip;player:PlayerApi;tempo?:number;background?:boolean}){
  const ref=useRef<HTMLVideoElement>(null);
  const [ready,setReady]=useState(false);
  const {failed}=useContext(Clips);
  useLayoutEffect(()=>{
    const video=ref.current!;
    // Keep only a scaled still during the outgoing fade. The decoder can close immediately.
    return ()=>{
      const host=video.closest('.lotus-window');
      if(!host||host.matches('[data-motion=none],[data-idle]')||matchMedia('(prefers-reduced-motion: reduce)').matches||
         !video.hasAttribute('data-ready')||video.readyState<2||!video.videoWidth)return;
      const frame=document.createElement('canvas');
      frame.width=Math.min(1280,video.videoWidth);
      frame.height=Math.round(frame.width*video.videoHeight/video.videoWidth);
      const ctx=frame.getContext('2d');
      if(!ctx)return;
      try{ctx.drawImage(video,0,0,frame.width,frame.height)}catch{return}
      frame.className=video.className;
      frame.setAttribute('aria-hidden','true');
      requestAnimationFrame(()=>{
        const next=host.querySelector(background?'.karaoke-bg':'.now-art');
        if(!next)return;
        next.querySelector('canvas.local-clip')?.remove();
        const above=next.querySelector(background?'.film-frost,.stage-close':'.visualizer-overlay');
        next.insertBefore(frame,above);
        const fade=frame.animate([{opacity:1},{opacity:0}],{duration:420,easing:'ease-out'});
        fade.oncancel=fade.onfinish=()=>frame.remove();
      });
    };
  },[clip.file,background]);
  const latest=useRef({player,failed,clip,tempo});latest.current={player,failed,clip,tempo};
  useEffect(()=>{
    const video=ref.current!, url=URL.createObjectURL(clip.file);
    let disposed=false,timer=0;
    setReady(false);
    const id=latest.current.player.current?.id;
    const reject=()=>{if(!disposed&&id)latest.current.failed(id)};
    function sync(){
      const {player,clip,tempo}=latest.current;
      if(disposed||video.readyState<1)return;
      const pos=(player.readPosition?.()??player.currentTime)+clip.offset;
      if(document.hidden||pos<0||pos>=video.duration){
        video.pause();setReady(false);return;
      }
      if(!video.seeking&&Math.abs(video.currentTime-pos)>(player.isPlaying ? .16 : .035))video.currentTime=pos;
      video.playbackRate=speed(tempo);
      if(!player.isPlaying)video.pause();
      else if(video.paused)void video.play().catch(e=>{if(e.name!=='AbortError')reject()});
      if(video.readyState>=2&&!video.seeking){clearTimeout(timer);setReady(true)}
    }
    const root=video.closest('.now-top') as HTMLElement|null;
    let hide=0;
    function activity(){
      if(!root)return;
      delete root.dataset.quiet;clearTimeout(hide);
      if(document.fullscreenElement===root)hide=window.setTimeout(()=>root.dataset.quiet='true',2700);
    }
    root?.addEventListener('pointermove',activity);
    root?.addEventListener('keydown',activity);
    document.addEventListener('fullscreenchange',activity);
    document.addEventListener('visibilitychange',sync);
    const events=['loadedmetadata','loadeddata','seeked','canplay','lotus-sync'];
    events.forEach(event=>video.addEventListener(event,sync));
    video.addEventListener('error',reject);video.muted=true;video.src=url;
    timer=window.setTimeout(()=>{if(video.readyState<2)reject()},15000);
    return ()=>{
      disposed=true;clearTimeout(timer);clearTimeout(hide);
      root?.removeEventListener('pointermove',activity);root?.removeEventListener('keydown',activity);
      if(root){delete root.dataset.quiet;if(document.fullscreenElement===root&&!root.querySelector('video'))void document.exitFullscreen().catch(()=>{})}
      document.removeEventListener('fullscreenchange',activity);
      document.removeEventListener('visibilitychange',sync);
      events.forEach(event=>video.removeEventListener(event,sync));
      video.removeEventListener('error',reject);
      video.pause();video.removeAttribute('src');video.load();URL.revokeObjectURL(url);
    };
  },[clip.file]);
  useEffect(()=>{ref.current?.dispatchEvent(new Event('lotus-sync'))},[player.currentTime,player.isPlaying,clip.offset,tempo]);
  return <video ref={ref} muted playsInline data-ready={ready||undefined} className={background?'local-clip film-background':'local-clip'}/>
}
