// React Bits GooeyNav, adapted for Lotus' existing vertical and horizontal buttons.
// https://reactbits.dev/r/GooeyNav-TS-CSS.json
import { useId, useLayoutEffect, useRef } from 'react';

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface PillState {
  mass: number;
  scale: number;
  velocity: number;
  outgoing: number;
}

interface Drop {
  x: number;
  y: number;
  vx: number;
  vy: number;
  mass: number;
  size: number;
  given: number;
  source: number;
  index: number;
  leave: number;
  emerged: number;
  absorbed: number;
  state: 'waiting' | 'flying' | 'absorbing';
  start?: number;
  duration?: number;
  path?: number[];
}

const MAX_DROPS = 32;
const settings = { animationTime: 480, particleCount: 12, timeVariance: 150, spread: 27, wobble: 0.55 };
const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

const travelEase = (t: number) => {
  const x = clamp01(t);
  return x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2;
};

const bezier = (a: number, b: number, c: number, d: number, t: number) => {
  const u = 1 - t;
  return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
};

const pillPath = (x: number, y: number, w: number, h: number) => {
  if (w <= 0.5 || h <= 0.5) return '';
  const r = Math.min(w, h) / 2;
  return `M${x + r},${y}H${x + w - r}A${r},${r} 0 0 1 ${x + w},${y + r}V${y + h - r}A${r},${r} 0 0 1 ${x + w - r},${y + h}H${x + r}A${r},${r} 0 0 1 ${x},${y + h - r}V${y + r}A${r},${r} 0 0 1 ${x + r},${y}Z`;
};

// Keep the original particle paths, mass transfer and spring. A single SVG
// filter merges the drops without allocating a WebGL context for every row.
function createEngine(path: SVGPathElement, filter: string) {
  let rects: Rect[] = [];
  let target = -1;
  const pills = new Map<number, PillState>();
  const drops: Drop[] = [];
  let raf = 0;
  let last = 0;
  let disposed = false;

  const pill = (index: number): PillState => {
    if (!pills.has(index)) pills.set(index, { mass: 0, scale: 0, velocity: 0, outgoing: 0 });
    return pills.get(index) as PillState;
  };

  const shape = (index: number, amount: number): Rect | null => {
    const rect = rects[index];
    if (!rect || amount <= 0.002) return null;
    const h = rect.h * Math.min(1.08, 0.42 + 0.58 * Math.sqrt(Math.max(0, amount)));
    const w = Math.max(h, rect.w * Math.max(0, amount) ** 0.75);
    return { x: rect.x + rect.w / 2 - w / 2, y: rect.y + rect.h / 2 - h / 2, w, h };
  };

  const plan = (drop: Drop, index: number, now: number, fresh: boolean) => {
    const s = settings;
    const rect = rects[index];
    if (!rect) return;
    const reach = Math.max(0, s.spread);
    const ex = rect.x + rect.w / 2 + (Math.random() - 0.5) * rect.w * 0.45;
    const ey = rect.y + rect.h / 2 + (Math.random() - 0.5) * rect.h * 0.2;
    const base = Math.max(0.15, s.animationTime / 1000);
    const variance = (Math.random() - 0.5) * (Math.max(0, s.timeVariance) / 1000);
    const duration = Math.max(0.15, base * (0.62 + Math.random() * 0.32) + variance * 0.6);
    const out = Math.random() * Math.PI * 2;
    const into = Math.random() * Math.PI * 2;
    const burst = reach * (0.7 + Math.random() * 0.6);
    const swing = reach * (0.55 + Math.random() * 0.55);
    const carry = Math.min(duration / 3, 0.12);
    drop.index = index;
    drop.start = now;
    drop.duration = duration;
    drop.path = [
      drop.x,
      drop.y,
      fresh ? drop.x + Math.cos(out) * burst * 1.6 : drop.x + drop.vx * carry,
      fresh ? drop.y + Math.sin(out) * burst * 1.6 : drop.y + drop.vy * carry,
      ex + Math.cos(into) * swing * 1.5,
      ey + Math.sin(into) * swing * 1.5,
      ex,
      ey,
    ];
  };

  const emit = (from: number, to: number, now: number) => {
    const s = settings;
    const source = pills.get(from);
    const rect = rects[from];
    if (!source || !rect || !rects[to]) return;
    const available = source.mass - source.outgoing;
    if (available <= 0.002) return;
    const room = MAX_DROPS - drops.length;
    const count = Math.min(room, Math.max(1, Math.round(Math.max(1, s.particleCount) * available)));
    if (count <= 0) return;
    const window = Math.max(0.15, s.animationTime / 1000) * 0.16;
    for (let i = 0; i < count; i++) {
      const mass = available / count;
      source.outgoing += mass;
      drops.push({
        x: rect.x + rect.w / 2 + (Math.random() - 0.5) * rect.w * 0.6,
        y: rect.y + rect.h / 2 + (Math.random() - 0.5) * rect.h * 0.3,
        vx: 0,
        vy: 0,
        mass,
        size: 0.8 + Math.random() * 0.4,
        given: 0,
        source: from,
        index: to,
        leave: now + Math.random() * window * 1000,
        emerged: 0,
        absorbed: 0,
        state: 'waiting',
      });
    }
  };

  const render = () => {
    let d = '';
    for (const [index, state] of pills) {
      const box = shape(index, state.scale);
      if (box) d += pillPath(box.x, box.y, box.w, box.h);
    }
    for (const drop of drops) {
      const r = 0.26 * (rects[target]?.h ?? 36) * drop.size * Math.min(drop.emerged, 1 - drop.absorbed);
      if (r > 0.05) d += pillPath(drop.x - r, drop.y - r, 2 * r, 2 * r);
    }
    path.setAttribute('d', d);
    if (drops.length) path.setAttribute('filter', filter);
    else path.removeAttribute('filter');
  };

  const frame = (now: number) => {
    raf = 0;
    const s = settings;
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    const emergeTime = 0.09;
    const absorbTime = 0.12;

    for (let i = drops.length - 1; i >= 0; i--) {
      const drop = drops[i];
      if (drop.state === 'waiting') {
        if (now < drop.leave) continue;
        drop.state = 'flying';
        plan(drop, drop.index, now, true);
      }
      if (drop.state === 'flying') {
        drop.emerged = Math.min(1, drop.emerged + dt / emergeTime);
        const source = pills.get(drop.source);
        if (source && drop.given < drop.mass) {
          const step = Math.min(drop.mass * (dt / emergeTime), drop.mass - drop.given);
          source.mass = Math.max(0, source.mass - step);
          source.outgoing = Math.max(0, source.outgoing - step);
          drop.given += step;
        }
        const t = clamp01((now - (drop.start ?? now)) / 1000 / (drop.duration ?? 1));
        const eased = travelEase(t);
        const [x0, y0, x1, y1, x2, y2, x3, y3] = drop.path ?? [
          drop.x,
          drop.y,
          drop.x,
          drop.y,
          drop.x,
          drop.y,
          drop.x,
          drop.y,
        ];
        const x = bezier(x0, x1, x2, x3, eased);
        const y = bezier(y0, y1, y2, y3, eased);
        if (dt > 0) {
          drop.vx = (x - drop.x) / dt;
          drop.vy = (y - drop.y) / dt;
        }
        drop.x = x;
        drop.y = y;
        if (t >= 1) drop.state = 'absorbing';
      }
      if (drop.state === 'absorbing') {
        const step = Math.min(1 - drop.absorbed, dt / absorbTime);
        drop.absorbed += step;
        drop.vx *= 0.8;
        drop.vy *= 0.8;
        const host = pill(drop.index);
        host.mass = Math.min(1, host.mass + drop.mass * step);
        if (drop.absorbed >= 1) drops.splice(i, 1);
      }
    }

    const zeta = 1 - 0.72 * clamp01(s.wobble);
    const omega = 26;
    const steps = Math.max(1, Math.ceil(dt / (1 / 240)));
    const h = dt / steps;
    for (const [index, state] of pills) {
      for (let n = 0; n < steps; n++) {
        state.velocity +=
          (omega * omega * (state.mass - state.scale) - 2 * zeta * omega * state.velocity) * h;
        state.scale += state.velocity * h;
      }
      if (
        index !== target &&
        state.mass <= 0.002 &&
        state.outgoing <= 0.002 &&
        Math.abs(state.scale) < 0.004
      ) {
        pills.delete(index);
      }
    }

    render();
    const host = pills.get(target);
    if (
      drops.length ||
      (host &&
        Math.abs(host.mass - 1) < 0.001 &&
        (Math.abs(1 - host.scale) > 0.001 || Math.abs(host.velocity) > 0.004))
    ) {
      raf = requestAnimationFrame(frame);
    } else settle(target);
  };

  const wake = () => {
    if (raf || disposed) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  };

  const settle = (index: number) => {
    cancelAnimationFrame(raf);
    raf = 0;
    pills.clear();
    drops.length = 0;
    target = index;
    const state = pill(index);
    state.mass = 1;
    state.scale = 1;
    state.velocity = 0;
    render();
    path.removeAttribute('data-moving');
  };

  const go = (index: number, animate: boolean) => {
    if (index === target) return;
    if (!rects[index] || !animate || target < 0 || !rects[target]) {
      settle(index);
      return;
    }
    const now = performance.now();
    target = index;
    pill(index);
    for (const drop of drops) {
      drop.index = index;
      if (drop.state === 'flying') plan(drop, index, now, false);
      if (drop.state === 'absorbing') {
        drop.state = 'flying';
        drop.mass *= 1 - drop.absorbed;
        drop.absorbed = 0;
        plan(drop, index, now, false);
      }
    }
    for (const from of [...pills.keys()]) {
      if (from !== index) emit(from, index, now);
    }
    path.setAttribute('data-moving', '');
    wake();
  };

  return {
    update(boxes: Rect[], index: number, animate: boolean) {
      rects = boxes;
      if (index === target && !raf) render();
      else go(index, animate);
    },
    destroy() {
      disposed = true;
      cancelAnimationFrame(raf);
    },
  };
}

type Props = { active: string | number; selector?: string; transient?: boolean };
export function GooeyNav({ active, selector = ':scope > button[aria-pressed]', transient = false }: Props) {
  const ref = useRef<SVGPathElement>(null);
  const filter = 'lotus-goo-' + useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const refresh = useRef<() => void>(() => {});
  useLayoutEffect(() => {
    const path = ref.current!;
    const svg = path.ownerSVGElement!;
    const stage = svg.parentElement!;
    const engine = createEngine(path, 'url(#' + filter + ')');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const measure = () => {
      const area = svg.getBoundingClientRect();
      if (!area.width || !area.height) return;
      const buttons = Array.from(stage.querySelectorAll<HTMLElement>(selector));
      const index = buttons.findIndex((b) => b.matches('[aria-current="page"],[aria-pressed="true"]'));
      const sx = svg.clientWidth / area.width,
        sy = svg.clientHeight / area.height;
      const boxes = buttons.map((button) => {
        const r = button.getBoundingClientRect();
        const inset = transient ? 0 : 3;
        return {
          x: (r.left - area.left) * sx + inset,
          y: (r.top - area.top) * sy + inset,
          w: Math.max(0, r.width * sx - inset * 2),
          h: Math.max(0, r.height * sy - inset * 2),
        };
      });
      engine.update(boxes, index, !reduced.matches && !stage.closest('[data-motion="none"]'));
    };
    refresh.current = measure;
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    stage.querySelectorAll(selector).forEach((button) => observer.observe(button));
    stage.addEventListener('transitionend', measure);
    measure();
    return () => {
      observer.disconnect();
      stage.removeEventListener('transitionend', measure);
      engine.destroy();
    };
  }, [filter, selector, transient]);
  useLayoutEffect(() => refresh.current(), [active]);
  return (
    <svg className="lotus-goo" data-transient={transient} aria-hidden="true" focusable="false">
      <defs>
        <filter id={filter} x="-50%" y="-50%" width="200%" height="200%" colorInterpolationFilters="sRGB">
          <feGaussianBlur stdDeviation="3.2" />
          <feColorMatrix type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 19 -8" />
        </filter>
      </defs>
      <path ref={ref} fill="currentColor" />
    </svg>
  );
}
