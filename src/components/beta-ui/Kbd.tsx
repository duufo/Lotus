import type { ComponentProps } from 'react';
import { cn } from '../../utils';

// shadcn/ui new-york-v4/kbd, using the Lotus palette.
export function Kbd({className,...props}:ComponentProps<'kbd'>) {
  return <kbd data-slot="kbd" className={cn(
    'pointer-events-none inline-flex h-5 min-w-5 items-center justify-center rounded-sm bg-panel2 px-1 font-sans text-xs font-medium text-dim select-none',className
  )} {...props}/>;
}
