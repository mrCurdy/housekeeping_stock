import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = __dirname;
const files: string[] = [];
const walk = (dir: string) => {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)) files.push(p);
  }
};
walk(root);

const offenders = (re: RegExp, skip: string[] = []) =>
  files
    .filter((f) => !skip.some((s) => f.endsWith(s)))
    .flatMap((f) =>
      readFileSync(f, 'utf8')
        .split('\n')
        .map((l, i) => (re.test(l) ? `${relative(root, f)}:${i + 1}: ${l.trim()}` : ''))
        .filter(Boolean),
    );

describe('design tokens', () => {
  it('no raw black/white colours outside QrCard', () => {
    expect(offenders(/\b(bg|text|border|ring)-(white|black)\b/, ['QrCard.tsx'])).toEqual([]);
  });

  it('no one-off z-index, text size, tracking, border width or breakpoint values', () => {
    expect(offenders(/\b(z-\[|text-\[|tracking-\[|border-\[|min-\[)/)).toEqual([]);
  });

  it('cursor-grab is only styled in DragGrip (and the draggable cards)', () => {
    expect(offenders(/cursor-grab/, ['DragGrip.tsx', 'TaskCard.tsx', 'Library.tsx'])).toEqual([]);
  });
});
