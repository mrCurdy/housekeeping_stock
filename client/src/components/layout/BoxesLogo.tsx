/** Each box's top left corner on the 24 × 24 canvas. */
const BOXES = [1.5, 9, 16.5];

/** The Fomka mark: three stacked boxes (the tab icon has its own, `public/favicon.svg`). */
export function BoxesLogo() {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-5 w-5"
    >
      {BOXES.map((y) => (
        <g key={y} transform={`translate(9 ${y})`}>
          <rect width="6" height="6" rx="1" />
          <path d="M3 0v2" />
        </g>
      ))}
    </svg>
  );
}
