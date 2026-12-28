import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { SidePanel } from './SidePanel';

afterEach(() => vi.restoreAllMocks());

const edges = () => {
  const panel = screen.getByTestId('side-panel');
  return [panel.hasAttribute('data-more-above'), panel.hasAttribute('data-more-below')];
};
const scrollTo = (top: number) => {
  const panel = screen.getByTestId('side-panel');
  panel.scrollTop = top;
  fireEvent.scroll(panel);
};

it('fades only the edges with more behind them', () => {
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(300);
  const height = vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(300);
  const { rerender } = render(<SidePanel>short</SidePanel>);
  expect(screen.getByTestId('side-panel')).toHaveClass('fade-edges');
  expect(edges()).toEqual([false, false]);

  height.mockReturnValue(900);
  rerender(<SidePanel>long</SidePanel>);
  expect(edges()).toEqual([false, true]);
  scrollTo(200);
  expect(edges()).toEqual([true, true]);
  scrollTo(600);
  expect(edges()).toEqual([true, false]);
});
