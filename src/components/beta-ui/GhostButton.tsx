import type { ComponentProps } from 'react';
import { cn } from '../../utils';

// ReUI c-button-4 uses shadcn/ui Button's ghost variant. Only the native button is needed here.
export function GhostButton({className,...props}:ComponentProps<'button'>) {
  return <button type="button" data-slot="button" data-variant="ghost" className={cn(
    'inline-flex shrink-0 items-center justify-center gap-2 rounded-md p-2 text-sm font-medium hover:bg-white/10 disabled:pointer-events-none disabled:opacity-50',className
  )} {...props}/>;
}
