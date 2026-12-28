import { act, render } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider, useTheme } from '@/context/ThemeContext';
import { DEFAULT_ACCENT, DEFAULT_INK, faviconSvg } from './favicon';

const read = (path: string) => readFileSync(resolve(__dirname, '../..', path), 'utf8');

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
  document.head.querySelector('link[rel="icon"]')?.remove();
});

describe('favicon', () => {
  it('public/favicon.svg is the default mark', () => {
    expect(read('public/favicon.svg').trim()).toBe(faviconSvg(DEFAULT_ACCENT, DEFAULT_INK));
  });

  it('the tab icon follows palette and theme', () => {
    const link = document.head.appendChild(document.createElement('link'));
    link.rel = 'icon';
    link.href = '/favicon.svg';
    // jsdom applies no stylesheet: answer the tokens for whatever look is on <html>
    vi.spyOn(window, 'getComputedStyle').mockImplementation(
      (el) =>
        ({
          getPropertyValue: (name: string) => {
            const { theme, palette = 'aurora' } = (el as HTMLElement).dataset;
            if (name === '--check-fill') return ` accent-${theme}-${palette}`;
            return name === '--brand-ink' ? ' ink' : '';
          },
        }) as CSSStyleDeclaration,
    );
    let look!: ReturnType<typeof useTheme>;
    function Probe() {
      look = useTheme();
      return null;
    }
    render(
      <ThemeProvider>
        <Probe />
      </ThemeProvider>,
    );
    const icon = () => decodeURIComponent(link.getAttribute('href')!.split(',')[1]!);

    expect(icon()).toBe(faviconSvg('accent-light-aurora', 'ink'));
    act(() => look.setPalette('lagoon'));
    expect(icon()).toBe(faviconSvg('accent-light-lagoon', 'ink'));
    act(() => look.setTheme('dark'));
    expect(icon()).toBe(faviconSvg('accent-dark-lagoon', 'ink'));
  });
});
