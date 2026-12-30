import { useMediaMenu } from '../MediaMenu';
import type { Track } from '../../types';
import { useEffect, useRef, useState, type PropsWithChildren } from 'react';
import { MoreIcon } from '../icons';
import { useT } from '../../i18n';

export function PlayerTools({ children, track }: PropsWithChildren<{ track: Track }>) {
  const openMenu = useMediaMenu();
  const { lang } = useT();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const dismiss = (event: PointerEvent) => {
      if (!trigger.current?.parentElement?.contains(event.target as Node)
          && !(event.target as Element).closest('.tone-layer')) setOpen(false);
    };
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [open]);
  return <>
    <button className="bits-more" ref={trigger} aria-haspopup="menu" onClick={event => {
      if (open || !openMenu) setOpen(!open);
      else openMenu(event, track, () => setOpen(true));
    }}
      aria-label={lang === 'ru' ? 'Ещё' : 'More'}><MoreIcon size={22}/></button>
    <div className="bits-tools" data-open={open} onKeyDown={event=>{
      if (event.key === 'Escape' && !(event.target as Element).closest('.tone-layer')) {
        setOpen(false);
        trigger.current?.focus();
      }
    }}>{children}</div>
  </>;
}
