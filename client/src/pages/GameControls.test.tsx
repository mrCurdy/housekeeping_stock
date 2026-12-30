import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Button, Game as GameRules } from '@/game/engine';
import { createMatrix, sprite, stamp } from '@/game/matrix';
import { loadSaved } from '@/game/storage';
import Game from './Game';

// No real games yet: a dot that the arrows move, one point per tick
vi.mock('@/game/games', () => {
  interface Dot {
    x: number;
    ticks: number;
  }
  const dot: GameRules<Dot> = {
    id: 'A',
    variants: 1,
    init: () => ({ x: 4, ticks: 0 }),
    input: (s: Dot, b: Button) => ({
      ...s,
      x: s.x + (b === 'left' ? -1 : b === 'right' || b === 'rotate' ? 1 : 0),
    }),
    step: (s) => ({ ...s, ticks: s.ticks + 1 }),
    view: (s) => ({ matrix: stamp(createMatrix(), sprite(['#']), s.x, 0) }),
    result: (s) => ({ score: s.ticks, status: 'running' }),
    demo: () => createMatrix(),
  };
  return { GAMES: [dot] };
});

const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));
/** A key on the keyboard; false when the page took it (preventDefault). */
const type = (code: string, more: KeyboardEventInit = {}, target: Element = document.body) =>
  fireEvent.keyDown(target, { code, ...more });
const dot = () =>
  [...screen.getByRole('img', { name: 'Game screen' }).querySelectorAll('[data-cell]')].findIndex(
    (c) => c.getAttribute('data-lit') === 'true',
  );
const score = () => Number(screen.getByText('Score').nextElementSibling?.textContent);
const paused = () => screen.queryByRole('img', { name: 'Paused' }) !== null;
const change = (fn: () => void) => act(async () => fn());

/** On, through the boot screen, into the game. */
function play() {
  const view = render(<Game />);
  type('KeyO');
  wait(2500);
  type('Enter');
  return view;
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.querySelectorAll('[data-test]').forEach((e) => e.remove());
  localStorage.clear();
});

function outside(tag: string, attrs: Record<string, string>) {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries({ ...attrs, 'data-test': '' })) {
    element.setAttribute(name, value);
  }
  document.body.append(element);
  return element;
}

describe('Game controls', () => {
  it('turns on, starts a game that ticks, and turns off', () => {
    play();
    expect(dot()).toBe(4);
    wait(2000);
    expect(score()).toBeGreaterThanOrEqual(2);
    type('KeyO');
    expect(dot()).toBe(-1);
    expect(score()).toBe(0);
  });

  it('plays from the keyboard: arrows, Space, Z, P, R', () => {
    play();
    expect(type('ArrowLeft')).toBe(false);
    expect(dot()).toBe(3);
    type('ArrowRight');
    type('Space');
    type('KeyZ');
    expect(dot()).toBe(6);
    expect(type('ArrowUp')).toBe(false);
    expect(type('ArrowDown')).toBe(false);

    type('KeyP');
    expect(paused()).toBe(true);
    const held = score();
    wait(2000);
    expect(score()).toBe(held);
    type('KeyP');
    expect(paused()).toBe(false);

    type('KeyR');
    expect(dot()).toBe(13); // back in the menu: the top of its letter A
  });

  it('plays from the keyboard: W A S D move like the arrows', () => {
    play();
    expect(type('KeyA')).toBe(false);
    expect(dot()).toBe(3);
    type('KeyD');
    type('KeyD');
    expect(dot()).toBe(5);
    expect(type('KeyW')).toBe(false);
    expect(type('KeyS')).toBe(false);
    // a held one repeats, as an arrow does
    type('KeyA', { repeat: true });
    expect(dot()).toBe(4);
  });

  it('plays from the keys on the screen and keeps the sound choice', () => {
    play();
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Left' }));
    fireEvent.pointerUp(screen.getByRole('button', { name: 'Left' }));
    expect(dot()).toBe(3);
    type('KeyM');
    expect(screen.getByRole('img', { name: 'Sound on' })).toBeInTheDocument();
    expect(loadSaved().sound).toBe(true);
  });

  it('does not repeat Rotate or Start for a key held down', () => {
    play();
    type('Space', { repeat: true });
    type('KeyP', { repeat: true });
    expect(dot()).toBe(4);
    expect(paused()).toBe(false);
  });

  it('leaves a focused button its own Space and Enter', () => {
    play();
    const key = screen.getByRole('button', { name: 'Left' });
    expect(type('Space', {}, key)).toBe(true);
    expect(type('Enter', {}, key)).toBe(true);
    expect(dot()).toBe(4);
    expect(paused()).toBe(false);
    // a mouse press doesn't take the focus, so the keyboard goes on playing
    expect(fireEvent.mouseDown(key)).toBe(false);
  });

  it.each(['ctrlKey', 'metaKey', 'altKey'])('ignores keys with %s', (modifier) => {
    play();
    expect(type('ArrowLeft', { [modifier]: true })).toBe(true);
    expect(dot()).toBe(4);
  });

  it.each([
    ['a dialog', 'dialog', { open: '' }],
    ['a sheet', 'div', { role: 'dialog' }],
    ['a menu', 'div', { role: 'menu' }],
    ['the phone menu', 'div', { 'data-overlay': '' }],
  ] as const)('pauses and takes no keys while %s is open', async (_, tag, attrs) => {
    play();
    let overlay!: Element;
    await change(() => (overlay = outside(tag, attrs)));
    expect(paused()).toBe(true);
    expect(type('ArrowLeft')).toBe(true);
    expect(type('KeyP')).toBe(true);
    expect(paused()).toBe(true);
    await change(() => overlay.remove());
    expect(paused()).toBe(true); // only Start resumes
    type('KeyP');
    expect(paused()).toBe(false);
  });

  it('pauses when the menu button opens or closes the menu, not for a toast', async () => {
    const button = outside('button', { 'aria-expanded': 'true' });
    play();
    await change(() => outside('div', { role: 'status' }));
    expect(paused()).toBe(false);
    await change(() => button.setAttribute('aria-expanded', 'false'));
    expect(paused()).toBe(true);
  });

  it('pauses when the tab is hidden', () => {
    play();
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    fireEvent(document, new Event('visibilitychange'));
    expect(paused()).toBe(false);
    hidden.mockReturnValue(true);
    fireEvent(document, new Event('visibilitychange'));
    expect(paused()).toBe(true);
  });

  it.each(['blur', 'resize', 'orientationchange'])('pauses on window %s', (event) => {
    play();
    fireEvent(window, new Event(event));
    expect(paused()).toBe(true);
  });

  it('cancels the loop and lets go of the keys when the page is left, keeping the record', () => {
    const { unmount } = play();
    wait(2000);
    const record = score();
    const frames = vi.spyOn(window, 'requestAnimationFrame');
    const cancel = vi.spyOn(window, 'cancelAnimationFrame');
    unmount();
    frames.mockClear();
    wait(1000);
    expect(cancel).toHaveBeenCalled();
    expect(frames).not.toHaveBeenCalled();
    expect(type('ArrowLeft')).toBe(true);
    expect(loadSaved().records).toEqual({ A: record });
  });
});
