import { act, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { SPLIT_COLS, useSplit } from './useSplit';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function Probe() {
  const [ref, split] = useSplit();
  return <div ref={ref}>{split ? 'side by side' : 'in place'}</div>;
}

it('gives the card beside a list at least 28rem', () => {
  expect(SPLIT_COLS).toBe('grid-cols-[minmax(0,1fr)_minmax(28rem,1.2fr)]');
});

it('is side by side from 696 px of content, whatever the window, and follows a resize', () => {
  let width = 696;
  let resized = () => {};
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => width);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(onResize: () => void) {
        resized = onResize;
      }
      observe() {}
      disconnect() {}
    },
  );
  render(<Probe />);
  expect(screen.getByText('side by side')).toBeInTheDocument();
  width = 627; // no room for a 448 px card and three tiles
  act(() => resized());
  expect(screen.getByText('in place')).toBeInTheDocument();
});
