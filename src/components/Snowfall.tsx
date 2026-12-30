import {watchForeground} from '../foreground';
import { useEffect, useRef } from 'react';
import type { ParticleEffect } from '../types';

interface Particle {
  x: number;
  y: number;
  radius: number;
  speed: number;
  drift: number;
  alpha: number;
  phase: number;
  spin: number;
  rotation: number;
  color: string;
}

const PETAL_COLORS = ['#D4FF33', '#FF9EC4', '#FFD3E0', '#B8E986', '#F7A8C4'];

function makeParticles(kind: ParticleEffect, count: number): Particle[] {
  return Array.from({ length: count }, () => {
    if (kind === 'petals') {
      return {
        x: Math.random(),
        y: Math.random(),
        radius: 4 + Math.random() * 6,
        speed: 0.05 + Math.random() * 0.08,
        drift: (Math.random() - 0.5) * 0.08,
        alpha: 0.35 + Math.random() * 0.45,
        phase: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 0.02,
        rotation: Math.random() * Math.PI,
        color: PETAL_COLORS[Math.floor(Math.random() * PETAL_COLORS.length)]!,
      };
    }
    if (kind === 'dust') {
      return {
        x: Math.random(),
        y: Math.random(),
        radius: 0.8 + Math.random() * 1.8,
        speed: 0.02 + Math.random() * 0.04,
        drift: (Math.random() - 0.5) * 0.06,
        alpha: 0.25 + Math.random() * 0.5,
        phase: Math.random() * Math.PI * 2,
        spin: 0,
        rotation: 0,
        color: '#FFE9A8',
      };
    }
    return {
      x: Math.random(),
      y: Math.random(),
      radius: 0.8 + Math.random() * 2.1,
      speed: 0.1 + Math.random() * 0.25,
      drift: (Math.random() - 0.5) * 0.1,
      alpha: 0.22 + Math.random() * 0.4,
      phase: Math.random() * Math.PI * 2,
      spin: 0,
      rotation: 0,
      color: '#EBFFD6',
    };
  });
}

/**
 * Атмосферные частицы на canvas: снег, светлячки-пылинки или лепестки лотоса.
 * Плотность и скорость настраиваются, при выключенном эффекте рендера нет.
 */
export function Snowfall({
  effect,
  speed = 1,
  density = 40,
}: {
  effect: ParticleEffect;
  speed?: number;
  density?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const active = effect !== 'off';

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext('2d');
    if (!context) return;

    let frame = 0;
    let width = 0;
    let height = 0;
    let elapsed = 0;
    let dpr = 1;
    const count = Math.max(8, Math.round((Math.max(10, Math.min(100, density)) / 100) * 90));
    const particles = makeParticles(effect, effect === 'petals' ? Math.round(count * 0.7) : count);
    const speedFactor = Math.max(0.2, Math.min(2.5, speed));

    const resize = () => {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      dpr = Math.min(1, 960 / Math.max(width,height,1));
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    let last=0;
    const tick = () => {
      const now=performance.now();
      if(last&&now-last<31){frame=requestAnimationFrame(tick);return}
      const step=last?Math.min(3,(now-last)/16.67):1;last=now;
      elapsed += 0.016 * step * speedFactor;
      context.clearRect(0, 0, width, height);
      for (const particle of particles) {
        particle.y += (particle.speed * speedFactor * step) / 100;
        particle.x += (particle.drift * step / 100) + Math.sin(elapsed + particle.phase) * (effect === 'dust' ? 0.0006 : 0.0004);
        particle.rotation += particle.spin * speedFactor * step;
        if (particle.y > 1.04) {
          particle.y = -0.04;
          particle.x = Math.random();
        }
        if (particle.x > 1.04) particle.x = -0.04;
        if (particle.x < -0.04) particle.x = 1.04;

        const px = particle.x * width;
        const py = particle.y * height;

        if (effect === 'petals') {
          context.save();
          context.translate(px, py);
          context.rotate(particle.rotation);
          context.beginPath();
          context.ellipse(0, 0, particle.radius, particle.radius * 0.45, 0, 0, Math.PI * 2);
          context.fillStyle = particle.color;
          context.globalAlpha = particle.alpha;
          context.fill();
          context.restore();
          context.globalAlpha = 1;
        } else if (effect === 'dust') {
          context.globalAlpha = .6 + .4 * Math.sin(elapsed*2 + particle.phase);
          const glow = context.createRadialGradient(px, py, 0, px, py, particle.radius * 4);
          glow.addColorStop(0, `rgba(255, 233, 168, ${particle.alpha})`);
          glow.addColorStop(1, 'rgba(255, 233, 168, 0)');
          context.fillStyle = glow;
          context.beginPath();
          context.arc(px, py, particle.radius * 4, 0, Math.PI * 2);
          context.fill();
          context.globalAlpha = 1;
        } else {
          context.beginPath();
          context.fillStyle = `rgba(235, 255, 214, ${particle.alpha})`;
          context.arc(px, py, particle.radius, 0, Math.PI * 2);
          context.fill();
        }
      }
      frame = requestAnimationFrame(tick);
    };
    const stop=watchForeground(active=>{
      cancelAnimationFrame(frame);
      if(active)frame=requestAnimationFrame(tick);
    });

    return () => {
      stop();
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
    };
  }, [active, effect, speed, density]);

  if (!active) return null;
  return <canvas ref={canvasRef} className="pointer-events-none fixed inset-0 z-[5] h-full w-full" aria-hidden="true" />;
}
