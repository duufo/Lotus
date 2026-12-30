import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {Heart} from './lucide';

// The originating button can disappear immediately on skip or menu dismissal.
export function animateReaction(event:MouseEvent) {
  const button = event.target instanceof Element && event.target.closest('button');
  if (!button || button.closest('[data-motion="none"],.anim-none,.settings-grid') ||
      matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const icon = button.querySelector<SVGElement>('svg[data-reaction]');
  if (!icon || icon.dataset.liked==='true') return;
  const broken=icon.dataset.reaction==='dislike';
  if (broken && button.getAttribute('aria-pressed')==='true') return;
  const rect=icon.getBoundingClientRect();
  const size=Math.max(32,rect.width*1.6);
  const host=document.createElement('div');
  host.setAttribute('aria-hidden','true');
  Object.assign(host.style,{position:'fixed',pointerEvents:'none',zIndex:'2147483647',
    left:rect.x+(rect.width-size)/2+'px',top:rect.y+(rect.height-size)/2+'px',color:'#ff3852'});
  document.body.append(host);
  const root=createRoot(host);
  const crack='50% 0,43% 39%,56% 48%,44% 64%,53% 71%,49% 100%';
  const sides=broken?[-1,1]:[0];
  flushSync(()=>root.render(sides.map(side=><Heart key={side} size={size} fill="currentColor"
    style={{position:'absolute',clipPath:side?'polygon('+crack+','+(side<0?'0 100%,0 0':'100% 100%,100% 0')+')':undefined}}/>)));
  const animations=Array.from(host.children,(part,i)=>{
    const side=sides[i];
    return part.animate([
      {transform:'scale(.55)',opacity:1},
      {transform:'scale(1.15)',offset:.28,opacity:1},
      {transform:'translateX('+side*3+'px) rotate('+side*10+'deg)',offset:.48,opacity:1},
      {transform:broken?'translate('+side*17+'px,23px) rotate('+side*40+'deg)':'scale(.58)',opacity:0}
    ],{duration:broken?690:420,easing:'ease-out',fill:'forwards'}).finished;
  });
  void Promise.allSettled(animations).then(()=>{root.unmount();host.remove()});
}
