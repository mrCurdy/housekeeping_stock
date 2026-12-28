import { cn } from '@/lib/cn';

/** Each box's place on the 24 × 24 canvas, stacked in one column and as two below, one on top. */
const BOXES = [
  { column: [9, 1.5], pyramid: [9, 5] },
  { column: [9, 9], pyramid: [4.5, 12.5] },
  { column: [9, 16.5], pyramid: [13.5, 12.5] },
] as const;

/**
 * The Fomka mark: three boxes that move between the two arrangements (CSS transitions, so nothing
 * moves on first render). `className` sets the timing. `public/favicon.svg` draws the column too.
 */
export function BoxesLogo({ open = false, className }: { open?: boolean; className?: string }) {
  const arrangement = open ? 'pyramid' : 'column';
  return (
    <svg
      aria-hidden
      data-arrangement={arrangement}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-5 w-5"
    >
      {BOXES.map((box, i) => {
        const [x, y] = box[arrangement];
        return (
          <g
            key={i}
            className={cn('motion-safe:transition-transform', className)}
            style={{ transform: `translate(${x}px, ${y}px)` }}
          >
            <rect width="6" height="6" rx="1" />
            <path d="M3 0v2" />
          </g>
        );
      })}
    </svg>
  );
}
