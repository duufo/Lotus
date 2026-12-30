import { memo, useContext } from 'react';
import Counter from './Counter';
import { DesktopMotion } from './CoverTilt';

export const Metric = memo(function Metric({ value }: { value: number }) {
  const active = useContext(DesktopMotion);
  if (!active) return <>{value}</>;
  return <Counter value={value} fontSize="inherit" format={{ useGrouping: false }}
    duration={0.36} bounce={0.05} stagger={0.025} motionBlur={false} intro={false} fade={0.12}/>;
});
