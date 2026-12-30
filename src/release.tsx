import {Disc3,CircleCheck,Lock} from './components/lucide';
import { StrictMode, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import SpotlightCard from './components/release/SpotlightCard';
import BlurText from './components/release/BlurText';
import MagneticHoldButton from './components/release/MagneticHoldButton';
import artwork from './components/release/solar-echo.webp';
import './release.css';

const release = new Date('2027-01-01T00:00:00+03:00');
const dateLabel = release.toLocaleString('ru-RU', {
  day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Moscow',
});
const preference = matchMedia('(prefers-reduced-motion: reduce)');
function subscribe(listener: () => void) {
  preference.addEventListener('change', listener);
  return () => preference.removeEventListener('change', listener);
}

function remaining() {
  return Math.max(0, Math.ceil((release.getTime() - Date.now()) / 1000));
}

const plurals = new Intl.PluralRules('ru');
const units = [
  ['день', 'дня', 'дней'], ['час', 'часа', 'часов'],
  ['минута', 'минуты', 'минут'], ['секунда', 'секунды', 'секунд'],
];

function Countdown() {
  const [seconds, setSeconds] = useState(remaining);
  useEffect(() => {
    let timer: number;
    function tick() {
      clearTimeout(timer);
      if (document.hidden) return;
      const left = remaining();
      setSeconds(left);
      if (left) timer = window.setTimeout(tick, 1000 - Date.now() % 1000);
    }
    tick();
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);
  const values = [Math.floor(seconds / 86400), Math.floor(seconds / 3600) % 24,
    Math.floor(seconds / 60) % 60, seconds % 60];
  return <section className="border-t border-neutral-800 pt-5">
    <div className="flex flex-wrap items-center justify-between gap-1 text-sm">
      <span className="font-medium">{seconds ? 'До релиза' : 'Релиз состоялся'}</span>
      <time dateTime={release.toISOString()} className="text-neutral-400">{dateLabel} МСК</time>
    </div>
    {seconds > 0 && <div role="timer" className="mt-4 grid grid-cols-4 tabular-nums">
      {units.map(([one, few, many], i) =>
        <div key={one} className="relative text-center">
          {i > 0 && <span aria-hidden="true" className="absolute left-0 -translate-x-1/2 text-3xl text-neutral-600">:</span>}
          <div className="text-[clamp(1.5rem,8vw,2.25rem)] font-medium leading-none tracking-tight">{String(values[i]).padStart(2, '0')}</div>
          <div className="mt-1.5 text-xs text-neutral-400">
            {{ one, few, many }[plurals.select(values[i]) as 'one' | 'few' | 'many']}
          </div>
        </div>)}
    </div>}
  </section>;
}

function ReleaseCard() {
  const reduced = useSyncExternalStore(subscribe, () => preference.matches);
  const [active, setActive] = useState(false);
  const actions = useRef<HTMLDivElement>(null);
  const restoreFocus = useRef(false);
  useEffect(() => {
    if (restoreFocus.current) actions.current?.querySelector('button')?.focus({ preventScroll: true });
  }, [active]);
  return <main className="grid min-h-dvh place-items-center px-4 py-6">
    <SpotlightCard className="w-full max-w-[440px] !rounded-[28px] !p-0"
      style={{ backgroundColor: '#141416' }} spotlightColor="#ff995d"
      intensity={reduced ? 0 : .09} borderGlow={reduced ? 0 : .55} flare={false}>
      <img src={artwork} alt="" width="1440" height="960" className="cover pointer-events-none absolute inset-x-0 top-0 -z-20 w-full" />
      <div className="px-[7%] pb-6 pt-[52%]">
        <div role="heading" aria-level={1} className="release-title">
          {reduced ? 'Solar Echo' : <BlurText text="Solar Echo" stepDuration={.16} delay={65}
            animationFrom={{ opacity: .8, filter: 'blur(2px)', y: 4 }}
            animationTo={[{ opacity: 1, filter: 'blur(0px)', y: 0 }]} />}
        </div>
        <p className="mb-6 mt-2 flex flex-wrap items-center gap-2 text-sm text-neutral-300">
          <Disc3 size={18} className="inline-block align-middle shrink-0"/>
          Astra Vale <span aria-hidden="true">·</span> Демо-сингл
        </p>
        <Countdown />
        <div ref={actions} className="mt-7 text-center">
          {active ? <>
            <p role="status" tabIndex={-1} ref={element => element?.focus({ preventScroll: true })}
              className="flex min-h-14 items-center justify-center gap-2 font-semibold text-orange-300 outline-none">
              <CircleCheck size={22} className="inline-block align-middle shrink-0"/>
              Доступ активирован
            </p>
            <button type="button" className="mt-1 rounded px-4 py-1 text-sm text-neutral-300 underline underline-offset-4 hover:text-orange-200"
              onClick={() => { restoreFocus.current = true; setActive(false); }}>Сбросить</button>
          </> : <>
            <MagneticHoldButton describedBy="hint" reducedMotion={reduced}
              onConfirm={() => { restoreFocus.current = false; setActive(true); }}>
              <Lock size={21} className="inline-block align-middle shrink-0"/>
              Активировать доступ
            </MagneticHoldButton>
            <p id="hint" className="mt-3 text-[13px] text-neutral-400">Удерживайте кнопку 1,2 секунды</p>
          </>}
        </div>
      </div>
    </SpotlightCard>
  </main>;
}

createRoot(document.getElementById('root')!).render(<StrictMode><ReleaseCard /></StrictMode>);
