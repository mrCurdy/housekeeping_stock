import { useRef, type ComponentProps } from 'react';
import { cn } from '@/lib/cn';
import { useSideFade } from '@/lib/useSideFade';

/** A box that scrolls sideways, with soft edges (`useSideFade`). `th.sticky.left-0` in it stays whole. */
export function SideScroll({ className, ...props }: Omit<ComponentProps<'div'>, 'ref'>) {
  const ref = useRef<HTMLDivElement>(null);
  useSideFade(ref);
  return (
    <div
      ref={ref}
      className={cn('w-full overflow-x-auto scrollbar-thin fade-sides', className)}
      {...props}
    />
  );
}
