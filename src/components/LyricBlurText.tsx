// React Bits BlurText, adapted to reuse Lotus' timed word nodes.
// https://reactbits.dev/r/BlurText-TS-TW.json
import { memo, useLayoutEffect, useRef } from 'react';

// Keep cue spans in place: PhoneLyrics updates --sung on these same elements.
export function revealWords(line: HTMLElement) {
  const words = Array.from(line.children);
  const delay = Math.min(32, 145 / Math.max(1, words.length - 1));
  const animations = words.map((word, i) => word.animate([
    { filter: 'blur(6px)', opacity: .48, transform: 'translateY(5px)' },
    { filter: 'blur(3px)', opacity: .76, transform: 'translateY(-0.5px)' },
    { filter: 'blur(0px)', opacity: 1, transform: 'translateY(0)' }
  ], { duration: 260, delay: i * delay, fill: 'backwards', easing: 'ease-out' }));
  return () => animations.forEach(animation => animation.cancel());
}

export const BlurText = memo(function BlurText({ text, active, motion }: {
  text: string;
  active?: boolean;
  motion: boolean;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const line = ref.current;
    if (!line || !motion || active === false || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (active) return revealWords(line);
    // Without timestamps, reveal each line once as it scrolls into view.
    let stop: (() => void) | undefined;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      stop = revealWords(line);
    });
    observer.observe(line);
    return () => { observer.disconnect(); stop?.(); };
  }, [text, active, motion]);

  return <span ref={ref} className="blur-text">
    {text.split(/(\s+)/).map((part, i) => i % 2 ? part :
      <span key={i} style={{ display: 'inline-block', maxWidth: '100%' }}>{part}</span>)}
  </span>;
});
