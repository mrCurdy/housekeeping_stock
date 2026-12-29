import { describe, expect, it } from 'vitest';
import {
  ANIMATION_FRAMES,
  ANIMATION_MS,
  LIVES,
  advance,
  createEngine,
  nextStage,
  pause,
  press,
  tickMs,
  totalScore,
  type Engine,
  type Game,
  type GameStatus,
} from './engine';
import { createMatrix } from './matrix';
import { defaultSaved } from './storage';

interface Fake {
  ticks: number;
  score: number;
  status: GameStatus;
  speed: number;
  level: number;
  variant: number;
  roll: number;
}

// up = +10 points, down = stage cleared, left = life lost, right = game over
const fake = (id: string, variants = 1): Game<Fake> => ({
  id,
  variants,
  init: ({ speed, level, variant }, rng) => ({
    ticks: 0,
    score: 0,
    status: 'running',
    speed,
    level,
    variant,
    roll: rng.int(1_000_000),
  }),
  input: (s, button) => {
    if (button === 'up') return { ...s, score: s.score + 10 };
    if (button === 'down') return { ...s, status: 'cleared' };
    if (button === 'left') return { ...s, status: 'lost' };
    if (button === 'right') return { ...s, status: 'over' };
    return s;
  },
  step: (s) => ({ ...s, ticks: s.ticks + 1 }),
  view: () => ({ matrix: createMatrix() }),
  result: (s) => ({ score: s.score, status: s.status }),
  demo: () => createMatrix(),
});

const games = [fake('A', 3), fake('B')];
const start = () => createEngine(games, defaultSaved(), 42);
/** Lets `frames` animation frames pass. */
const animate = (e: Engine, frames = ANIMATION_FRAMES) => {
  for (let i = 0; i < frames; i++) e = advance(e, ANIMATION_MS);
  return e;
};
const inMenu = () => animate(press(start(), 'power'));
const playing = () => press(inMenu(), 'start');
const run = (e: Engine) => e.run!.state as Fake;

describe('states', () => {
  it('off → boot → menu → play ⇄ pause', () => {
    let e = start();
    expect(e.mode).toBe('off');
    expect(press(e, 'start').mode).toBe('off');
    e = press(e, 'power');
    expect(e.mode).toBe('boot');
    e = animate(e, ANIMATION_FRAMES - 1);
    expect(e.mode).toBe('boot');
    expect(e.frame).toBe(ANIMATION_FRAMES - 1);
    e = animate(e, 1);
    expect(e.mode).toBe('menu');
    e = press(e, 'start');
    expect(e.mode).toBe('play');
    e = press(e, 'start');
    expect(e.mode).toBe('pause');
    e = press(e, 'start');
    expect(e.mode).toBe('play');
  });

  it('Reset goes back to the menu, On/Off turns off', () => {
    expect(press(playing(), 'reset').mode).toBe('menu');
    expect(press(playing(), 'reset').run).toBeNull();
    const off = press(playing(), 'power');
    expect(off.mode).toBe('off');
    expect(off.run).toBeNull();
    expect(press(start(), 'reset').mode).toBe('off');
  });

  it('game over runs the curtain, then the menu', () => {
    let e = press(playing(), 'right');
    expect(e.mode).toBe('over');
    expect(press(e, 'start').mode).toBe('over');
    e = animate(e);
    expect(e.mode).toBe('menu');
    expect(e.run).toBeNull();
  });

  it('toggles sound', () => {
    const e = press(inMenu(), 'sound');
    expect(e.saved.sound).toBe(true);
    expect(press(e, 'sound').saved.sound).toBe(false);
    expect(press(start(), 'sound').saved.sound).toBe(false);
  });

  it('pause() only pauses a running game', () => {
    expect(pause(playing()).mode).toBe('pause');
    expect(pause(pause(playing())).mode).toBe('pause');
    expect(pause(inMenu()).mode).toBe('menu');
  });

  it('gives games no input while paused', () => {
    const e = press(press(playing(), 'start'), 'up');
    expect(run(e).score).toBe(0);
  });
});

describe('menu', () => {
  it('chooses game, speed, level and variant, all wrapping', () => {
    let e = inMenu();
    expect(e.game).toBe(0);
    e = press(e, 'right');
    expect(e.game).toBe(1);
    expect(press(e, 'right').game).toBe(0);
    expect(press(inMenu(), 'left').game).toBe(1);

    e = press(press(inMenu(), 'up'), 'down');
    expect(e.saved).toMatchObject({ speed: 2, level: 2 });
    for (let i = 0; i < 14; i++) e = press(e, 'up');
    expect(e.saved.speed).toBe(1);

    e = press(inMenu(), 'rotate');
    expect(e.variant).toBe(1);
    expect(press(press(e, 'rotate'), 'rotate').variant).toBe(0);
    expect(press(e, 'right').variant).toBe(0);

    const p = press(press(e, 'up'), 'start');
    expect(run(p)).toMatchObject({ speed: 2, level: 1, variant: 1 });
  });

  it('counts demo frames and restarts them for another game', () => {
    const e = animate(inMenu(), 0);
    const later = advance(e, 1000);
    expect(later.frame).toBeGreaterThan(0);
    expect(press(later, 'right').frame).toBe(0);
  });

  it('does not start with no games', () => {
    const e = animate(press(createEngine([], defaultSaved(), 1), 'power'));
    expect(press(e, 'right').game).toBe(0);
    expect(press(e, 'start').mode).toBe('menu');
  });
});

describe('ticks', () => {
  it('steps once per tick of the speed, keeping the remainder', () => {
    let e = playing();
    e = advance(e, tickMs(1) - 1);
    expect(run(e).ticks).toBe(0);
    e = advance(e, 1);
    expect(run(e).ticks).toBe(1);
    e = advance(e, 500);
    expect(run(e).ticks).toBe(1);
    e = advance(e, 500);
    expect(run(e).ticks).toBe(2);
    e = advance(e, 600);
    expect(run(e).ticks).toBe(3);
  });

  it('never ticks while paused or off', () => {
    const e = advance(press(playing(), 'start'), 60_000);
    expect(run(e).ticks).toBe(0);
    expect(run(press(e, 'start')).ticks).toBe(0);
    expect(advance(start(), 60_000).frame).toBe(0);
  });

  it('does not catch up after a long gap', () => {
    expect(run(advance(playing(), 3_600_000)).ticks).toBeLessThan(5);
  });

  it('gets faster with every speed', () => {
    for (let speed = 2; speed <= 15; speed++) expect(tickMs(speed)).toBeLessThan(tickMs(speed - 1));
    expect(tickMs(15)).toBeGreaterThan(0);
  });

  it('is repeatable by seed', () => {
    const roll = (seed: number) =>
      run(press(animate(press(createEngine(games, defaultSaved(), seed), 'power')), 'start')).roll;
    expect(roll(3)).toBe(roll(3));
    expect(roll(3)).not.toBe(roll(4));
  });
});

describe('stages, lives and records', () => {
  it('a stage raises the speed; after 15 the speed is 1 and the level goes up', () => {
    expect(nextStage(1, 1)).toEqual({ speed: 2, level: 1 });
    expect(nextStage(15, 1)).toEqual({ speed: 1, level: 2 });
    expect(nextStage(15, 15)).toEqual({ speed: 1, level: 1 });
  });

  it('a cleared stage keeps score and lives and leaves the menu choice alone', () => {
    const e = press(press(playing(), 'up'), 'down');
    expect(e.mode).toBe('play');
    expect(e.run).toMatchObject({ speed: 2, level: 1, lives: LIVES });
    expect(run(e)).toMatchObject({ score: 0, status: 'running', speed: 2 });
    expect(totalScore(e)).toBe(10);
    expect(e.saved.speed).toBe(1);
  });

  it('a lost life restarts the stage; the fourth ends the game', () => {
    expect(LIVES).toBe(4);
    let e = press(press(playing(), 'up'), 'left');
    expect(e.run).toMatchObject({ lives: 3, speed: 1 });
    expect(totalScore(e)).toBe(10);
    e = press(press(press(e, 'left'), 'left'), 'left');
    expect(e.mode).toBe('over');
    expect(e.run!.lives).toBe(0);
    expect(totalScore(e)).toBe(10);
  });

  it('keeps the best score per game as it is earned', () => {
    let e = press(press(playing(), 'up'), 'up');
    expect(e.saved.records).toEqual({ A: 20 });
    e = press(press(e, 'reset'), 'start');
    expect(totalScore(e)).toBe(0);
    e = press(e, 'up');
    expect(e.saved.records).toEqual({ A: 20 });
    e = press(press(press(e, 'reset'), 'right'), 'start');
    expect(press(e, 'up').saved.records).toEqual({ A: 20, B: 10 });
  });
});
