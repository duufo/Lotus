import type { PropsWithChildren } from 'react';
import { useReducedMotion } from './useReducedMotion';
import Magnet from './catalog/Magnet';

// Keep the button hit area and focus outline stationary.
export function MagneticContent({ enabled, motion, children }: PropsWithChildren<{ enabled: boolean; motion: boolean }>) {
  const reduced = useReducedMotion();
  if (!enabled || reduced || !motion) return <>{children}</>;
  return <Magnet padding={16} maxOffset={4} magnetStrength={5}
    wrapperClassName="pointer-events-none" innerClassName="flex items-center gap-2">
    {children}
  </Magnet>;
}
