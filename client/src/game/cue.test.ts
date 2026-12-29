import { describe, expect, it } from 'vitest';
import { advance, createEngine, press, type Button, type Engine, type Game } from './engine';
import { createMatrix } from './matrix';
import { defaultSaved } from './storage';

interface S {
  x: number;
  lines: number;
  status: 'running' | 'cleared' | 'over';
}

// left moves, right is a wall, rotate fires, down clears a line, up clears the stage
const game: Game<S> = {
  id: 'A',
  variants: 1,
  init: () => ({ x: 0, lines: 0, status: 'running' }),
  input: (s, b: Button) => {
    if (b === 'left') return { ...s, x: s.x - 1 };
    if (b === 'rotate') return { ...s, x: s.x + 10 };
    if (b === 'down') return { ...s, lines: s.lines + 1 };
    if (b === 'up') return { ...s, lines: s.lines + 1, status: 'cleared' };
    return s;
  },
  step: (s) => (s.x < 0 ? { ...s, status: 'over' } : { ...s }),
  view: () => ({ matrix: createMatrix() }),
  result: (s) => ({ score: 0, status: s.status }),
  demo: () => createMatrix(),
  sound: (before, after) => (after.lines > before.lines ? 'line' : undefined),
};

const menu = (): Engine => ({
  ...press(
    { ...createEngine([game, { ...game, id: 'B' }], defaultSaved(), 1), reduced: true },
    'power',
  ),
});
const playing = () => press(menu(), 'start');
/** The sound a change asks for, if any. */
const heard = (before: Engine, after: Engine) =>
  after.cue !== before.cue ? after.cue?.name : undefined;
const hear = (e: Engine, button: Button) => heard(e, press(e, button));

describe('engine cues', () => {
  it('beeps in the menu', () => {
    expect(hear(menu(), 'left')).toBe('move');
    expect(hear(menu(), 'up')).toBe('move');
    // Rotate chooses a variant, so it is silent for a game that has only one
    expect(hear(menu(), 'rotate')).toBeUndefined();
    const two = createEngine([{ ...game, variants: 2 }], defaultSaved(), 1);
    expect(hear(press({ ...two, reduced: true }, 'power'), 'rotate')).toBe('rotate');
  });

  it('beeps for a move or a turn that changes something', () => {
    expect(hear(playing(), 'left')).toBe('move');
    expect(hear(playing(), 'rotate')).toBe('rotate');
    expect(hear(playing(), 'right')).toBeUndefined();
    expect(hear(press(playing(), 'start'), 'left')).toBeUndefined();
  });

  it('lets the game name its own sound, even when the stage is replaced', () => {
    expect(hear(playing(), 'down')).toBe('line');
    expect(hear(playing(), 'up')).toBe('line');
  });

  it('is quiet on a plain tick and sounds the end of the game', () => {
    const e = playing();
    expect(heard(e, advance(e, 800))).toBeUndefined();
    let lost = press(e, 'left');
    const before = lost;
    lost = advance(lost, 800);
    expect(lost.mode).toBe('over');
    expect(heard(before, lost)).toBe('over');
  });
});
