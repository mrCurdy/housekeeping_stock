import { PALETTES, ROOM_COLORS, THEME_PREFERENCES } from '@app/shared';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(resolve(__dirname, 'index.css'), 'utf8');

/** The custom properties of the rule with exactly this selector (empty when there is none). */
function block(selector: string): Record<string, string> {
  const start = css.indexOf(`\n${selector} {\n`);
  if (start < 0) return {};
  const body = css.slice(start, css.indexOf('\n}', start));
  return Object.fromEntries(
    [...body.matchAll(/^\s*--([\w-]+):\s*([^;]+);/gm)].map((m) => [m[1], m[2]!]),
  );
}

/** `#rrggbb` or `oklch(L C H)` → linear sRGB. */
function linearRgb(color: string): [number, number, number] {
  const hex = /^#([0-9a-f]{6})$/i.exec(color);
  let rgb: number[];
  if (hex) {
    rgb = [0, 2, 4].map((i) => {
      const v = parseInt(hex[1]!.slice(i, i + 2), 16) / 255;
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
  } else {
    const m = /^oklch\(([\d.]+) ([\d.]+) ([\d.]+)\)$/.exec(color);
    if (!m) throw new Error(`Not an opaque colour: ${color}`);
    const [L, C, H] = [Number(m[1]), Number(m[2]), (Number(m[3]) * Math.PI) / 180];
    const [a, b] = [C * Math.cos(H), C * Math.sin(H)];
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const med = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    rgb = [
      4.0767416621 * l - 3.3077115913 * med + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * med - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * med + 1.707614701 * s,
    ].map((v) => Math.min(1, Math.max(0, v)));
  }
  return [rgb[0]!, rgb[1]!, rgb[2]!];
}

/** WCAG relative luminance. */
function luminance(color: string): number {
  const [r, g, b] = linearRgb(color);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function oklab(color: string): [number, number, number] {
  const [r, g, b] = linearRgb(color);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** Perceived difference (ΔE OK). */
function distance(a: string, b: string): number {
  const [x, y] = [oklab(a), oklab(b)];
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
}

/** Difference of the OKLCH hues, 0…180. */
function hueGap(a: string, b: string): number {
  const hue = (c: string) => (Math.atan2(oklab(c)[2], oklab(c)[1]) * 180) / Math.PI;
  const d = Math.abs(hue(a) - hue(b)) % 360;
  return Math.min(d, 360 - d);
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

const looks = THEME_PREFERENCES.flatMap((theme) => PALETTES.map((palette) => ({ theme, palette })));

function tokens({ theme, palette }: (typeof looks)[number]): Record<string, string> {
  return {
    ...block(':root'),
    ...(theme === 'dark' ? block("[data-theme='dark']") : {}),
    ...(palette === 'aurora' ? {} : block(`[data-theme='${theme}'][data-palette='${palette}']`)),
  };
}

describe('the six looks', () => {
  it('has its own gradient and accent for every theme and palette', () => {
    const own = looks.map((look) => {
      const t = tokens(look);
      return [t['glow-top'], t['glow-mid'], t['primary-soft'], t.ring].join();
    });
    expect(new Set(own).size).toBe(6);
    // both themes paint the gradient
    expect(css).toMatch(/\nbody \{\n\s*--page-glow: linear-gradient/);
    expect(css).toMatch(/background-image: var\(--page-glow\);/);
    expect(block("[data-theme='dark']")['glow-top']).toBeDefined();
  });

  it.each(looks)('keeps text at 4.5:1 in $theme $palette', (look) => {
    const t = tokens(look);
    const pairs: [string, string][] = [];
    for (const bg of ['bg', 'surface', 'surface-2', 'glow-top', 'glow-mid']) {
      pairs.push(['fg', bg], ['fg-muted', bg]);
    }
    pairs.push(['primary-fg', 'primary'], ['fg', 'primary-soft'], ['primary', 'primary-soft']);
    pairs.push(['danger-fg', 'danger'], ['untranslated', 'surface']);
    for (const c of ROOM_COLORS) {
      pairs.push([`status-${c}`, `status-${c}-soft`], [`status-${c}`, 'surface']);
    }
    for (const c of ['success', 'warning', 'danger', 'info']) {
      pairs.push([c, `${c}-soft`], [c, 'surface']);
    }
    const low = pairs
      .map(([fg, bg]) => ({ pair: `${fg} on ${bg}`, ratio: contrast(t[fg]!, t[bg]!) }))
      .filter((p) => p.ratio < 4.5);
    expect(low).toEqual([]);
  });

  it('has its own success colour in every theme and palette', () => {
    for (const name of ['success', 'success-soft']) {
      expect(new Set(looks.map((look) => tokens(look)[name])).size).toBe(6);
    }
  });

  it.each(looks)('keeps success readable in $theme $palette', (look) => {
    const t = tokens(look);
    // text, then the bar, stripe and dot
    const pairs: [string, string, number][] = [
      ['fg', 'success-soft', 4.5],
      ['fg-muted', 'success-soft', 4.5],
    ];
    for (const bg of ['surface', 'surface-2', 'bg', 'success-soft']) {
      pairs.push(['success', bg, 4.5]);
    }
    for (const bg of ['glow-top', 'glow-mid']) pairs.push(['success', bg, 3]);
    const low = pairs
      .map(([fg, bg, min]) => ({ pair: `${fg} on ${bg}`, ratio: contrast(t[fg]!, t[bg]!), min }))
      .filter((p) => p.ratio < p.min);
    expect(low).toEqual([]);
  });

  it.each(looks)('keeps success apart from the other colours in $theme $palette', (look) => {
    const t = tokens(look);
    // light ticks checkboxes with `primary-soft`, dark with `accent`
    const accent = t[look.theme === 'dark' ? 'accent' : 'primary-soft']!;
    for (const other of [t.warning!, t.danger!, t.primary!, accent]) {
      expect(distance(t.success!, other)).toBeGreaterThan(0.09);
    }
    expect(hueGap(t.success!, t.warning!)).toBeGreaterThan(60);
    expect(hueGap(t.success!, t.danger!)).toBeGreaterThan(90);
    expect(hueGap(t.success!, accent)).toBeGreaterThan(30);
  });
});
