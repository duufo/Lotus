import { useEffect, useRef, type PointerEvent } from 'react';
import { useT } from '../../i18n';
import { formatTime } from '../../utils';

type Props = {
  kind: 'ring' | 'line' | 'fill';
  progress: number;
  duration: number;
  seek: (value: number) => void;
};

export function Seek({ kind, progress, duration, seek }: Props) {
  const { lang } = useT();
  const drag = useRef<number | null>(null);
  const surface = useRef<HTMLElement | null>(null);
  useEffect(() => () => {
    surface.current?.style.removeProperty('--bits-preview');
  }, []);
  const clamp = (n: number) => Math.min(1, Math.max(0, n));
  const position = (event: PointerEvent<HTMLSpanElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - rect.left;
    if (kind !== 'ring') return clamp(x / rect.width);
    const y = event.clientY - rect.top;
    return (1 + Math.atan2(x - rect.width / 2, rect.height / 2 - y) / (2 * Math.PI)) % 1;
  };
  const preview = (event: PointerEvent<HTMLSpanElement>) => {
    surface.current?.style.setProperty('--bits-preview', String(position(event)));
  };
  const cancel = () => {
    drag.current = null;
    surface.current?.style.removeProperty('--bits-preview');
    surface.current = null;
  };
  const time = formatTime(progress * duration) + ' / ' + formatTime(duration);
  return <span role="slider" tabIndex={0} className={'bits-seek bits-' + kind}
    aria-label={lang === 'ru' ? 'Перемотка' : 'Seek'} aria-valuemin={0} aria-valuemax={100}
    aria-valuenow={Math.round(progress * 100)} aria-valuetext={time} title={time}
    onPointerDown={event=>{
      if (!event.isPrimary || event.button !== 0) return;
      surface.current = event.currentTarget.closest<HTMLElement>('.mini-shell,.bits-model');
      event.currentTarget.focus({ preventScroll: true });
      drag.current = event.pointerId;
      event.currentTarget.setPointerCapture(event.pointerId);
      preview(event);
    }}
    onPointerMove={event=>{ if (drag.current === event.pointerId) preview(event); }}
    onPointerUp={event=>{
      if (drag.current !== event.pointerId) return;
      cancel();
      seek(position(event));
    }}
    onPointerCancel={event=>{ if (drag.current === event.pointerId) cancel(); }}
    onLostPointerCapture={event=>{ if (drag.current === event.pointerId) cancel(); }}
    onKeyDown={event=>{
      if (event.key === 'Escape' && drag.current !== null) {
        event.preventDefault();
        event.stopPropagation();
        return cancel();
      }
      const step = 5 / Math.max(1, duration);
      const values: Record<string,number> = { Home: 0, End: 1, ArrowLeft: progress-step,
        ArrowDown: progress-step, ArrowRight: progress+step, ArrowUp: progress+step };
      if (Object.hasOwn(values,event.key)) {
        event.preventDefault();
        seek(clamp(values[event.key]));
      }
    }}/>;
}
