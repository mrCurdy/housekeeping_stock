import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { I18nProvider } from '@/context/I18nContext';
import { ScoreStrip } from './ScoreStrip';
import { COUNT_UP_MS } from './motionTiming';

const today = { points: 10, stars: 0, possible: 100, ratio: 0.1, level: 'bronze' } as const;
const levels = { silver: 60, gold: 85 };

const strip = (points: number) => (
  <I18nProvider>
    <ScoreStrip today={today} month={{ points, stars: 2 }} levels={levels} />
  </I18nProvider>
);

describe('ScoreStrip points label', () => {
  beforeEach(() => {
    localStorage.setItem('lang', 'ru');
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
  });

  it('keeps the word and the number width steady while counting 340 → 375 (ru)', () => {
    const { rerender } = render(strip(340));
    const word = () => screen.getByTestId('points-word').textContent;
    const width = () => screen.getByTestId('points-number').style.minWidth;
    expect(word()).toBe('очков');
    expect(width()).toBe('3ch');
    rerender(strip(375));
    for (let ms = 0; ms <= COUNT_UP_MS + 100; ms += 100) {
      act(() => {
        vi.advanceTimersByTime(100);
      });
      expect(word()).toBe('очков');
      expect(width()).toBe('3ch');
    }
    expect(screen.getByTestId('points-number').textContent).toBe('375');
  });

  it('shows the word of the final value from the start (9 → 11 shows "очков" at once, width 2)', () => {
    const { rerender } = render(strip(9));
    expect(screen.getByTestId('points-word').textContent).toBe('очков');
    rerender(strip(11));
    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(screen.getByTestId('points-word').textContent).toBe('очков');
    expect(screen.getByTestId('points-number').style.minWidth).toBe('2ch');
  });

  it('glows above the word while rising, not after settling or when counting down', () => {
    const { rerender } = render(strip(340));
    const num = () => screen.getByTestId('points-number');
    expect(num().className).not.toContain('points-glow');
    rerender(strip(375));
    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(num().className).toContain('points-glow');
    expect(num().className).toContain('z-10');
    expect(num().className).toContain('rounded-full');
    act(() => {
      vi.advanceTimersByTime(COUNT_UP_MS + 100);
    });
    expect(num().className).not.toContain('points-glow');
    expect(num().className).toContain('rounded-full');
    rerender(strip(300));
    act(() => {
      vi.advanceTimersByTime(100);
    });
    expect(num().className).not.toContain('points-glow');
  });
});
