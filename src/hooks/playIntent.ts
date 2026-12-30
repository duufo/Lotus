import type {Track} from '../types';

export type Choice=Track|(()=>Track|undefined);
export type Intent={choice:Choice;delay:number;cancel?:boolean};

// Scope this to the Tauri window. No requests during rendering or on mobile.
export function signalIntent(choice:Choice,delay=160,cancel=false){
  if(typeof window==='undefined'||!('__TAURI_INTERNALS__' in window))return;
  window.dispatchEvent(new CustomEvent<Intent>('lotus-play-intent',{detail:{choice,delay,cancel}}));
}

export function playIntent(choice?:Choice){
  if(!choice)return {};
  const wait=()=>signalIntent(choice);
  const leave=()=>signalIntent(choice,0,true);
  return {
    onPointerEnter:wait,onPointerLeave:leave,onFocus:wait,onBlur:leave,
    onPointerDown:(event:{button:number})=>{if(event.button===0)signalIntent(choice,0)}
  };
}
