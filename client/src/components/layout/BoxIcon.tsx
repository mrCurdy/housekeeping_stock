import { cn } from '@/lib/cn';

/**
 * The two halves of the lid. Each is a unit square mapped by `face` onto the top of the cube:
 * x goes from its hinge to the seam, y along the hinge. `open` swings the free edge up and out.
 */
const FLAPS = [
  { face: 'matrix(4 2 -8 4 12 6)', open: 'scaleX(-1.375) skewY(-23.6deg)' }, // back left
  { face: 'matrix(-4 -2 8 -4 12 14)', open: 'scaleX(0.375) skewY(23.6deg)' }, // front right
] as const;
// The same functions as `open`, so CSS can move between the two
const CLOSED = 'scaleX(1) skewY(0deg)';

/**
 * The menu button's cube-shaped box in projection: the flaps swing open and shut (CSS transitions,
 * so nothing moves on first render). `className` sets the timing.
 */
export function BoxIcon({ open, className }: { open: boolean; className?: string }) {
  return (
    <svg
      aria-hidden
      data-box={open ? 'open' : 'closed'}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.25"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-5 w-5"
    >
      {/* The opening, shaded as the inside of the box, with its far corner */}
      <path d="M12 6l8 4-8 4-8-4z" fill="currentColor" fillOpacity="0.35" />
      <path d="M12 6v4" />
      {/* The two sides we see */}
      <path d="M4 10v7l8 4 8-4v-7M4 10l8 4 8-4M12 14v7" />
      {FLAPS.map((flap) => (
        <g key={flap.face} transform={flap.face}>
          <path
            data-flap
            d="M0 0H1V1H0Z"
            vectorEffect="non-scaling-stroke"
            className={cn('fill-primary motion-safe:transition-transform', className)}
            style={{ transform: open ? flap.open : CLOSED }}
          />
        </g>
      ))}
    </svg>
  );
}
