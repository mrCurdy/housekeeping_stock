/** The static default (`public/favicon.svg`): Aurora's lime and the dark ink (`--brand-ink`). */
export const DEFAULT_ACCENT = '#c9d77a';
export const DEFAULT_INK = '#161619';

/** Top left corner of each 12 × 12 box on the 32 × 32 tile: one on two. */
const BOXES = [
  [10, 3],
  [3, 17],
  [17, 17],
] as const;

/** The tab icon: three solid boxes on a tile of the accent; the rim keeps it visible on a light tab. */
export function faviconSvg(accent: string, ink: string) {
  const boxes = BOXES.map(
    ([x, y]) => `<rect x="${x}" y="${y}" width="12" height="12" rx="2"/>`,
  ).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect x=".5" y=".5" width="31" height="31" rx="7" fill="${accent}" stroke="${ink}" stroke-opacity=".35"/><g fill="${ink}">${boxes}</g></svg>`;
}

/** Puts the mark in the current look's colours on the page's icon link. */
export function paintFavicon(accent: string, ink: string) {
  document
    .querySelector('link[rel="icon"]')
    ?.setAttribute('href', `data:image/svg+xml,${encodeURIComponent(faviconSvg(accent, ink))}`);
}
