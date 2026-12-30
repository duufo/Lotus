import { createContext, useContext, type CSSProperties, type ReactNode } from 'react';
import TiltedCard from './TiltedCard';

// Outside the desktop player (including the phone build) keep the original markup.
export const DesktopMotion = createContext<boolean | null>(null);

export function CoverTilt({ children, className = 'w-full', large = true, radius }: {
  children: ReactNode;
  className?: string;
  large?: boolean;
  radius?: CSSProperties['borderRadius'];
}) {
  const enabled = useContext(DesktopMotion);
  if (enabled === null) return <>{children}</>;
  return <TiltedCard enabled={enabled} className={className} radius={radius}
    rotateAmplitude={large ? 8 : 3.5} scaleOnHover={1.03} glare={large ? 0.42 : 0.32}>
    {children}
  </TiltedCard>;
}
