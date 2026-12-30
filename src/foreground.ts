// Audio and listening statistics keep their own clock. Only suspend visual work.
export function foreground(){
  return !document.hidden && (!!window.lotusNative || document.hasFocus());
}
export function watchForeground(change:(active:boolean)=>void){
  if(typeof document==='undefined')return ()=>{};
  const sync=()=>change(foreground());
  window.addEventListener('focus',sync);
  window.addEventListener('blur',sync);
  document.addEventListener('visibilitychange',sync);
  sync();
  return ()=>{
    window.removeEventListener('focus',sync);
    window.removeEventListener('blur',sync);
    document.removeEventListener('visibilitychange',sync);
  };
}
