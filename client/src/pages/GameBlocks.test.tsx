import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Game from './Game';

const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));
const type = (code: string, repeat = false) => fireEvent.keyDown(document.body, { code, repeat });
const rows = () => {
  const lit = [
    ...screen.getByRole('img', { name: 'Game screen' }).querySelectorAll('[data-cell]'),
  ].map((c) => (c.getAttribute('data-lit') === 'true' ? 1 : 0));
  return lit.reduce<number>((sum, on) => sum + on, 0);
};

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
});

function play() {
  render(<Game />);
  type('KeyO');
  wait(2500);
}

describe('Blocks on the device', () => {
  it('is named in the menu and shows the next piece in play', () => {
    play();
    expect(screen.getByText('Blocks')).toBeTruthy();
    type('Enter');
    expect(screen.queryByText('Blocks')).toBeNull();
    expect(screen.getByText('Next')).toBeTruthy();
  });

  it('drops one piece for one press of up, however long it is held', () => {
    play();
    type('Enter');
    type('ArrowUp');
    expect(rows()).toBe(8); // the landed piece and the new one
    type('ArrowUp', true);
    expect(rows()).toBe(8);

    fireEvent.pointerDown(screen.getByRole('button', { name: 'Up' }), { pointerId: 1, button: 0 });
    wait(600);
    expect(rows()).toBe(12);
  });

  it('names the chosen variant in the menu', () => {
    play();
    for (const [number, name] of [
      ['1', 'Classic'],
      ['2', 'New pieces'],
      ['3', 'Rising'],
      ['4', 'Both'],
    ]) {
      expect(screen.getByText(name!).parentElement!.textContent).toBe(`Blocks${number}${name}`);
      type('Space');
    }
    expect(screen.getByText('Classic')).toBeTruthy();
  });
});
