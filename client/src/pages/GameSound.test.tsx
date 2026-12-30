import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Button, Game as GameRules } from '@/game/engine';
import { FakeAudio } from '@/game/fakeAudio';
import { createMatrix } from '@/game/matrix';
import { defaultSaved, storeSaved } from '@/game/storage';
import Game from './Game';

vi.mock('@/game/games', () => {
  const game: GameRules<number> = {
    id: 'A',
    variants: 1,
    init: () => 0,
    input: (s: number, b: Button) => s + (b === 'left' ? 1 : 0),
    step: (s) => s,
    view: () => ({ matrix: createMatrix() }),
    result: () => ({ score: 0, status: 'running' }),
    demo: () => createMatrix(),
  };
  return { GAMES: [game] };
});

const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));
const type = (code: string) => fireEvent.keyDown(document.body, { code });
const notes = () => FakeAudio.made.flatMap((c) => c.notes);

function play() {
  const view = render(<Game />);
  type('KeyO');
  wait(2500);
  type('Enter');
  return view;
}

beforeEach(() => {
  vi.useFakeTimers();
  FakeAudio.made = [];
  vi.stubGlobal('AudioContext', FakeAudio);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  localStorage.clear();
});

const soundOn = () => storeSaved({ ...defaultSaved(), sound: true });

describe('Game sound', () => {
  it('is off by default: no context, nothing plays', () => {
    play();
    type('ArrowLeft');
    type('Space');
    expect(FakeAudio.made).toHaveLength(0);
  });

  it('creates the context only at a button press', () => {
    soundOn();
    render(<Game />);
    wait(1000);
    expect(FakeAudio.made).toHaveLength(0);
    type('KeyO');
    expect(FakeAudio.made).toHaveLength(1);
  });

  it('beeps once switched on with the Sound key, and no more once switched off', () => {
    play();
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Sound' }));
    type('ArrowLeft');
    const heard = notes().length;
    expect(heard).toBeGreaterThan(0);
    type('KeyM');
    type('ArrowLeft');
    expect(notes()).toHaveLength(heard);
  });

  it('wakes the context when a finger lifts (iOS)', () => {
    soundOn();
    play();
    FakeAudio.made[0]!.state = 'suspended';
    fireEvent.pointerUp(window);
    expect(FakeAudio.made[0]!.resumed).toBe(1);
  });

  it('releases the context when the page is left', () => {
    soundOn();
    const { unmount } = play();
    unmount();
    expect(FakeAudio.made.map((c) => c.closed)).toEqual([true]);
  });
});
