import { act, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useSplit } from './useSplit';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function Probe() {
  const [ref, split] = useSplit();
  return <div ref={ref}>{split ? 'side by side' : 'in place'}</div>;
}

it('is side by side from 560 px of content, whatever the window, and follows a resize', () => {
  let width = 627; // a 980 px window with the menu open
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
  width = 358;
  act(() => resized());
  expect(screen.getByText('in place')).toBeInTheDocument();
});
