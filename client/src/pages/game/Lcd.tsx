import type { Matrix } from '@/game/matrix';
import { cn } from '@/lib/cn';

/** Size of one segment in viewBox units. */
const CELL = 10;

/** The dot matrix as segments, lit and unlit: an outlined square with a filled one inside. */
export function Lcd({
  matrix,
  label,
  className,
}: {
  matrix: Matrix | readonly (readonly boolean[])[];
  /** Names the picture; without it, it is decoration. */
  label?: string;
  className?: string;
}) {
  const width = (matrix[0]?.length ?? 0) * CELL;
  const height = matrix.length * CELL;
  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className={className}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    >
      {matrix.map((row, y) =>
        row.map((on, x) => (
          <g
            key={`${x}-${y}`}
            data-cell
            data-lit={on}
            transform={`translate(${x * CELL} ${y * CELL})`}
            className={cn(on ? 'text-lcd-on' : 'text-lcd-off')}
          >
            <rect x="1" y="1" width="8" height="8" fill="none" stroke="currentColor" />
            <rect x="3" y="3" width="4" height="4" fill="currentColor" />
          </g>
        )),
      )}
    </svg>
  );
}
