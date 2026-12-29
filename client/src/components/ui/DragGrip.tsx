import { GripVertical } from 'lucide-react';
import type { ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

type Props = ButtonHTMLAttributes<HTMLButtonElement> & { dragging?: boolean };

/** The drag handle of every sortable list. Pass the drag-sort `handleProps`, a label and a position/height className. */
export function DragGrip({ dragging, className, ...rest }: Props) {
  return (
    <button
      type="button"
      data-grip=""
      className={cn(
        'focus-ring flex h-9 w-7 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-fg-muted select-none hover:text-fg',
        dragging && 'cursor-grabbing',
        className,
      )}
      {...rest}
    >
      <GripVertical className="h-4 w-4" />
    </button>
  );
}
