import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DateProvider, useSelectedDate } from './DateContext';

function Probe() {
  const d = useSelectedDate();
  return (
    <div>
      <span data-testid="date">{d.date}</span>
      <span data-testid="today">{d.today}</span>
      <span data-testid="min">{d.minDate}</span>
      <span data-testid="max">{d.maxDate}</span>
      <button onClick={() => d.setDate('2026-12-01')}>pick</button>
    </div>
  );
}

const text = (id: string) => screen.getByTestId(id).textContent;

describe('DateProvider rollover', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 2, 23, 59, 30));
  });
  afterEach(() => vi.useRealTimers());

  it('today rolls over at midnight and the selected today follows', () => {
    render(
      <DateProvider>
        <Probe />
      </DateProvider>,
    );
    expect(text('today')).toBe('2026-12-02');
    act(() => {
      vi.setSystemTime(new Date(2026, 11, 3, 0, 0, 10));
      vi.advanceTimersByTime(60_000);
    });
    expect(text('today')).toBe('2026-12-03');
    expect(text('date')).toBe('2026-12-03');
    expect(text('max')).toBe('2026-12-10');
  });

  it('a picked past day stays after midnight', () => {
    render(
      <DateProvider>
        <Probe />
      </DateProvider>,
    );
    act(() => screen.getByText('pick').click());
    act(() => {
      vi.setSystemTime(new Date(2026, 11, 3, 0, 0, 10));
      window.dispatchEvent(new Event('focus'));
    });
    expect(text('today')).toBe('2026-12-03');
    expect(text('date')).toBe('2026-12-01');
  });
});
