'use client';

// React Bits TiltedCard-TS-TW, https://reactbits.dev/r/TiltedCard-TS-TW.json
// Passive, front-only variant for Lotus. Use an existing hit target and size to
// its children. No per-cover window listeners, gyroscope, intro or idle frames.
import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';

const GLARE_STYLE: CSSProperties = {
  pointerEvents: 'none',
  background:
    'radial-gradient(farthest-corner circle at var(--tc-gx, 50%) var(--tc-gy, 50%), rgba(var(--tc-glare-rgb, 255, 255, 255), calc(var(--tc-glare, 0) * 0.34)) 0%, rgba(var(--tc-glare-rgb, 255, 255, 255), calc(var(--tc-glare, 0) * 0.331)) 9%, rgba(var(--tc-glare-rgb, 255, 255, 255), calc(var(--tc-glare, 0) * 0.285)) 18%, rgba(var(--tc-glare-rgb, 255, 255, 255), calc(var(--tc-glare, 0) * 0.202)) 27%, rgba(var(--tc-glare-rgb, 255, 255, 255), calc(var(--tc-glare, 0) * 0.108)) 36%, rgba(var(--tc-glare-rgb, 255, 255, 255), calc(var(--tc-glare, 0) * 0.035)) 45%, rgba(var(--tc-glare-rgb, 255, 255, 255), calc(var(--tc-glare, 0) * 0.003)) 54%, rgba(var(--tc-glare-rgb, 255, 255, 255), 0) 60%)'
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const step = (state: Record<string, number>, key: string, target: number, omega: number, zeta: number, dt: number) => {
  const velocity = `v${key}`;
  const steps = Math.max(1, Math.ceil(dt / (1 / 240)));
  const h = dt / steps;
  for (let index = 0; index < steps; index++) {
    state[velocity] += (omega * omega * (target - state[key]) - 2 * zeta * omega * state[velocity]) * h;
    state[key] += state[velocity] * h;
  }
  const settled = Math.abs(target - state[key]) < 0.001 && Math.abs(state[velocity]) < 0.01;
  if (settled) {
    state[key] = target;
    state[velocity] = 0;
  }
  return !settled;
};

interface TiltedCardProps {
  children: ReactNode;
  className?: string;
  enabled: boolean;
  rotateAmplitude: number;
  scaleOnHover?: number;
  smoothness?: number;
  glare?: number;
  radius?: CSSProperties['borderRadius'];
}

export default function TiltedCard({
  children, className = '', enabled, rotateAmplitude, scaleOnHover = 1.03,
  smoothness = 0.24, glare = 0.42, radius
}: TiltedCardProps) {
  const figureRef = useRef<HTMLSpanElement>(null);
  const bodyRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const figure = figureRef.current;
    const body = bodyRef.current;
    if (!figure || !body || !enabled) return;
    const area = figure.closest<HTMLElement>('[data-tilt-host]') ?? figure;
    const state = { rx: 0, vrx: 0, ry: 0, vry: 0, lift: 0, vlift: 0 };
    const pointer = { nx: 0, ny: 0, inside: false };
    const amplitude = clamp(rotateAmplitude, 0, 60);
    const omega = 20 * Math.pow(0.2, smoothness);
    const zeta = 1 - 0.3 * smoothness;
    let raf = 0;
    let last = 0;

    const reset = () => {
      body.style.transform = '';
      body.style.removeProperty('--tc-glare');
    };
    const frame = (now: number) => {
      raf = 0;
      const dt = clamp((now - last) / 1000 || 0, 0, 0.05);
      last = Math.max(last, now);
      let busy = step(state, 'rx', -pointer.ny * amplitude, omega, zeta, dt);
      busy = step(state, 'ry', pointer.nx * amplitude, omega, zeta, dt) || busy;
      busy = step(state, 'lift', pointer.inside ? 1 : 0, omega, Math.max(zeta, 0.85), dt) || busy;
      if (!busy && !pointer.inside) return reset();
      const { rx, ry } = state;
      const scale = 1 + (scaleOnHover - 1) * Math.min(1, state.lift);
      body.style.transform = 'perspective(800px) rotateX(' + rx.toFixed(3) +
        'deg) rotateY(' + ry.toFixed(3) + 'deg) scale(' + scale.toFixed(4) + ')';
      const reach = Math.max(amplitude, 1);
      body.style.setProperty('--tc-gx', `${(50 + (ry / reach) * 46).toFixed(2)}%`);
      body.style.setProperty('--tc-gy', `${(50 - (rx / reach) * 46).toFixed(2)}%`);
      const energy = Math.min(1, Math.hypot(rx, ry) / reach);
      body.style.setProperty('--tc-glare', (glare * Math.max(state.lift, energy)).toFixed(3));
      if (busy) raf = requestAnimationFrame(frame);
    };

    const wake = () => {
      if (raf) return;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    };
    const locate = (event: PointerEvent, area: HTMLElement) => {
      const rect = area.getBoundingClientRect();
      return {
        x: event.clientX - rect.left,
        y: event.clientY - rect.top,
        width: Math.max(1, rect.width),
        height: Math.max(1, rect.height)
      };
    };

    const track = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      const spot = locate(event, figure);
      pointer.inside = true;
      pointer.nx = clamp((spot.x - spot.width / 2) / (spot.width / 2), -1, 1);
      pointer.ny = clamp((spot.y - spot.height / 2) / (spot.height / 2), -1, 1);
      wake();
    };
    const onLeave = () => {
      pointer.inside = false;
      pointer.nx = pointer.ny = 0;
      wake();
    };

    area.addEventListener('pointerenter', track);
    area.addEventListener('pointermove', track);
    area.addEventListener('pointerleave', onLeave);
    area.addEventListener('pointercancel', onLeave);
    return () => {
      cancelAnimationFrame(raf);
      reset();
      area.removeEventListener('pointerenter', track);
      area.removeEventListener('pointermove', track);
      area.removeEventListener('pointerleave', onLeave);
      area.removeEventListener('pointercancel', onLeave);
    };
  }, [enabled, rotateAmplitude, smoothness, glare, scaleOnHover]);

  return (
    <span ref={figureRef} className={'tilted-card block ' + className} style={{ borderRadius: radius }}>
      <span ref={bodyRef} className="pointer-events-none relative block h-full w-full rounded-[inherit]">
        {children}
        <span aria-hidden="true" className="absolute inset-0 z-[5] rounded-[inherit]" style={GLARE_STYLE}/>
      </span>
    </span>
  );
}
