import { fireEvent, render, screen } from '@testing-library/react';
import { useRef } from 'react';
import { expect, it } from 'vitest';
import { useSideFade } from './useSideFade';

function Strip({ width }: { width: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useSideFade(ref);
  return (
    <div
      ref={(el) => {
        ref.current = el;
        if (!el) return;
        Object.defineProperty(el, 'scrollWidth', { value: width, configurable: true });
        Object.defineProperty(el, 'clientWidth', { value: 400, configurable: true });
      }}
      data-testid="strip"
    />
  );
}

it('a strip is soft only on a side with more behind it (#158)', () => {
  const { rerender } = render(<Strip width={400} />);
  const strip = screen.getByTestId('strip');
  const sides = () => [strip.hasAttribute('data-more-left'), strip.hasAttribute('data-more-right')];
  const scroll = (left: number) => {
    strip.scrollLeft = left;
    fireEvent.scroll(strip);
    return sides();
  };
  expect(sides()).toEqual([false, false]);
  rerender(<Strip width={1000} />);
  expect(sides()).toEqual([false, true]);
  expect(scroll(200)).toEqual([true, true]);
  expect(scroll(600)).toEqual([true, false]);
});
