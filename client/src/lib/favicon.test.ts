import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const read = (path: string) => readFileSync(resolve(__dirname, '../..', path), 'utf8');

describe('favicon', () => {
  it('#252: the tab icon is one outlined box on a pink tile', () => {
    const svg = new DOMParser().parseFromString(read('public/favicon.svg'), 'image/svg+xml');
    const [tile, box, ...rest] = [...svg.documentElement.children];
    expect(rest).toHaveLength(0);
    expect(tile?.tagName).toBe('rect');
    expect(tile?.getAttribute('fill')).toBe('#f8bbd0');
    expect(box?.tagName).toBe('path');
    expect(box?.getAttribute('fill')).toBe('none');
    expect(Number(box?.getAttribute('stroke-width'))).toBeGreaterThanOrEqual(2.5);
  });

  it("#257: the tab icon's box is taped shut", () => {
    const svg = new DOMParser().parseFromString(read('public/favicon.svg'), 'image/svg+xml');
    // the tape crosses the lid, from the middle of one edge to the middle of the opposite one
    expect(svg.querySelector('path')?.getAttribute('d')).toContain('M11 7.375 21 13.125');
  });

  it('#252: the pink is the same in every look: nothing repaints the icon', () => {
    expect(read('src/context/ThemeContext.tsx')).not.toMatch(/favicon/i);
  });
});
