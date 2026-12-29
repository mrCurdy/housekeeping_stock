import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Game as GameRules } from '@/game/engine';
import { createMatrix, sprite, stamp } from '@/game/matrix';
import { loadSaved } from '@/game/storage';
import Game from './Game';

// Two games; the demo walks a dot along the bottom row
vi.mock('@/game/games', () => {
  const game = (id: string, variants: number): GameRules<null> => ({
    id,
    variants,
    init: () => null,
    input: (s) => s,
    step: (s) => s,
    view: () => ({ matrix: createMatrix() }),
    result: () => ({ score: 0, status: 'running' }),
    demo: (frame) => stamp(createMatrix(), sprite(['#']), frame % 10, 19),
  });
  return { GAMES: [game('A', 1), game('B', 3)] };
});

const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));
const type = (code: string) => fireEvent.keyDown(document.body, { code });
const cells = () =>
  [...screen.getByRole('img', { name: 'Game screen' }).querySelectorAll('[data-cell]')].map(
    (c) => c.getAttribute('data-lit') === 'true',
  );
const figure = (term: string) => screen.getByText(term).nextElementSibling?.textContent;

function turnOn() {
  const view = render(<Game />);
  type('KeyO');
  wait(2500);
  return view;
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('Game menu', () => {
  it('chooses the game, speed, level and variant', () => {
    turnOn();
    const a = cells().slice(0, 90);
    expect(a.some(Boolean)).toBe(true);
    expect(screen.queryByText('Variant')).toBeNull();
    type('ArrowRight');
    expect(cells().slice(0, 90)).not.toEqual(a);
    type('ArrowUp');
    type('ArrowDown');
    type('ArrowDown');
    expect(figure('Speed')).toBe('2');
    expect(figure('Level')).toBe('3');
    expect(figure('Variant')).toBe('1');
    type('Space');
    expect(figure('Variant')).toBe('2');
    type('ArrowLeft');
    expect(cells().slice(0, 90)).toEqual(a);
  });

  it('remembers the choice on the next visit', () => {
    const first = turnOn();
    type('ArrowRight');
    type('Space');
    type('ArrowUp');
    first.unmount();
    expect(loadSaved()).toMatchObject({ game: 'B', variants: { B: 1 }, speed: 2 });
    turnOn();
    expect(figure('Variant')).toBe('2');
    expect(figure('Speed')).toBe('2');
  });

  it('shows the menu at once and keeps the demo still with reduced motion', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('reduced-motion'),
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    render(<Game />);
    type('KeyO');
    const still = cells();
    expect(still.slice(0, 90).some(Boolean)).toBe(true);
    wait(1000);
    expect(cells()).toEqual(still);
  });
});
