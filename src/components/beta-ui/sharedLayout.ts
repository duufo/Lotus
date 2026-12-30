export const spring = { type: 'spring', stiffness: 330, damping: 32, mass: .85 } as const;
export const travel = (id: string, enabled: boolean) =>
  enabled ? { layoutId: 'lotus-' + id, transition: spring } : {};
