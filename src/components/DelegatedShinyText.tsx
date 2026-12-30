// React Bits ShinyText (https://reactbits.dev/r/ShinyText-TS-TW.json).
// Delegate hover so long lists do not need an observer or a frame loop per label.
let paint: CanvasRenderingContext2D | null = null;

const parseColor = (value: string): number[] | null => {
  if (typeof document === 'undefined') return null;
  if (!paint) paint = document.createElement('canvas').getContext('2d');
  if (!paint) return null;
  paint.fillStyle = '#000000';
  paint.fillStyle = value;
  const resolved = String(paint.fillStyle);
  if (resolved.startsWith('#')) {
    return [1, 3, 5].map(i => parseInt(resolved.slice(i, i + 2), 16)).concat(1);
  }
  const parts = resolved.match(/[\d.]+/g);
  if (!parts || parts.length < 3) return null;
  return [Number(parts[0]), Number(parts[1]), Number(parts[2]), parts.length > 3 ? Number(parts[3]) : 1];
};

const blend = (from: number[], to: number[], amount: number) => {
  const channel = (a: number, b: number) =>
    Math.round(Math.pow(Math.pow(a / 255, 2.2) * (1 - amount) + Math.pow(b / 255, 2.2) * amount, 1 / 2.2) * 255);
  const alpha = from[3] * (1 - amount) + to[3] * amount;
  if (alpha <= 0) return 'rgba(0, 0, 0)';
  const weigh = (a: number, b: number) => (a * from[3] * (1 - amount) + b * to[3] * amount) / alpha;
  const r = from[3] === to[3] ? channel(from[0], to[0]) : Math.round(weigh(from[0], to[0]));
  const g = from[3] === to[3] ? channel(from[1], to[1]) : Math.round(weigh(from[1], to[1]));
  const b = from[3] === to[3] ? channel(from[2], to[2]) : Math.round(weigh(from[2], to[2]));
  return `rgba(${r}, ${g}, ${b}, ${Math.round(alpha * 1000) / 1000})`;
};

const interactive = 'button,a[href],summary,[role="button"],[role="tab"],[role="link"],[data-artist],label[for]';

function sweep(el: HTMLElement, style: CSSStyleDeclaration) {
  const base = parseColor(style.color);
  if (!base || !base[3]) return;
  // A cool silver band stays visible even on Lotus' pure white headings.
  const shine = base[0]+base[1]+base[2] > 655 ? [144,193,255,1] : [255,255,255,1];
  const stops = [];
  for (let i=-5;i<=5;i++) {
    const f = 1 - Math.abs(i)/5;
    stops.push(blend(base,shine,f*f*(3-2*f)) + ' ' + (50+i*2) + '%');
  }
  const gradient = 'linear-gradient(115deg,' + stops.join(',') + ')';
  // Keep the control's own background and hit area unchanged.
  const layer = {
    backgroundImage: gradient + ', ' + style.backgroundImage,
    backgroundSize: '250% 100%, ' + style.backgroundSize,
    backgroundClip: 'text, ' + style.backgroundClip
  };
  const animation = el.animate([100,0].map(x => ({
    ...layer, backgroundPosition: x + '% 50%, ' + style.backgroundPosition
  })), { duration: 840, easing: 'ease-in-out' });
  el.classList.add('lotus-shine');
  animation.onfinish = () => el.classList.remove('lotus-shine');
  return animation;
}

export function installShinyText() {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let hovered: HTMLElement | null = null;
  let animation: Animation | undefined;
  let frame = 0;
  function clear() {
    cancelAnimationFrame(frame);
    animation?.cancel();
    hovered?.classList.remove('lotus-shine');
    animation = undefined;
    hovered = null;
  }
  function check(event: PointerEvent) {
    const el = event.target;
    if (!(el instanceof HTMLElement) || !el.isConnected || reduce.matches ||
        el.closest('[data-motion="none"],:disabled,[aria-disabled=true],input,textarea,[contenteditable=true]')) return clear();
    const style = getComputedStyle(el);
    if (parseFloat(style.fontSize) < 20 || (!el.closest(interactive) && style.cursor !== 'pointer') ||
        !/[\p{L}\p{N}]/u.test(el.textContent ?? '')) return clear();
    // Hit-test text fragments, excluding the padding and gaps of multi-line buttons.
    const range = document.createRange();
    const hit = Array.from(el.childNodes).some(node => {
      if (node.nodeType !== Node.TEXT_NODE || !node.textContent?.trim()) return false;
      range.selectNodeContents(node);
      return Array.from(range.getClientRects()).some(r =>
        event.clientX >= r.left && event.clientX <= r.right && event.clientY >= r.top && event.clientY <= r.bottom);
    });
    if (!hit) return clear();
    if (hovered === el) return;
    clear();
    hovered = el;
    animation = sweep(el, style);
  }
  function move(event: PointerEvent) {
    if (event.pointerType !== 'mouse') return;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(() => check(event));
  }
  document.addEventListener('pointermove', move, {passive:true});
  document.addEventListener('pointerleave', clear);
  document.addEventListener('scroll', clear, true);
  window.addEventListener('blur', clear);
  return () => {
    clear();
    document.removeEventListener('pointermove', move);
    document.removeEventListener('pointerleave', clear);
    document.removeEventListener('scroll', clear, true);
    window.removeEventListener('blur', clear);
  };
}
