/**
 * The device: its states, the menu, the fixed tick, stages, lives and records.
 * No time, no DOM: the page calls `press` for a button and `advance` with the elapsed ms,
 * and saves `engine.saved` when it changes.
 */
import type { Matrix, Sprite } from './matrix';
import { createRng, type Rng } from './rng';
import type { Sound } from './sound';
import { MAX_STEP, type Saved } from './storage';

export type Button =
  'left' | 'right' | 'up' | 'down' | 'rotate' | 'start' | 'sound' | 'power' | 'reset';

export type Mode = 'off' | 'boot' | 'menu' | 'play' | 'pause' | 'over';

/** `cleared` = stage passed, `lost` = a life lost, `over` = the game ends at once. */
export type GameStatus = 'running' | 'cleared' | 'lost' | 'over';

export interface GameOptions {
  speed: number;
  level: number;
  /** 0 .. variants - 1 */
  variant: number;
}

export interface GameView {
  matrix: Matrix;
  /** The next piece, for the side panel. */
  next?: Sprite;
}

export interface Game<S = unknown> {
  /** The letter in the menu; also the record's key. */
  id: string;
  variants: number;
  /** Keys that act once however long they are held, while this game is played. */
  once?: readonly Button[];
  /** A fresh stage. */
  init(options: GameOptions, rng: Rng): S;
  input(state: S, button: Button): S;
  /** One tick. */
  step(state: S): S;
  view(state: S): GameView;
  /** `score` = points earned since `init`. */
  result(state: S): { score: number; status: GameStatus };
  /**
   * The menu's loop, one frame per `DEMO_MS`; only the rows from `DEMO_TOP` (screen.ts) down are
   * shown. It must not flash more than 3 times a second.
   */
  demo(frame: number): Matrix;
  /**
   * What an `input` or `step` from `before` to `after` sounds like, if it is more than a move or a
   * turn: a cleared line, a shot, food eaten, a crash.
   */
  sound?(before: S, after: S): Extract<Sound, 'line' | 'fire' | 'eat' | 'crash'> | undefined;
}

export interface Run {
  state: unknown;
  speed: number;
  level: number;
  lives: number;
  /** Points of the earlier stages and lives. */
  banked: number;
}

export interface Engine {
  games: readonly Game[];
  rng: Rng;
  mode: Mode;
  /** Animation frame of `boot`, `menu` (demo) and `over` (curtain). */
  frame: number;
  /** Ms waiting for the next tick. */
  elapsed: number;
  /** Index into `games`. */
  game: number;
  /** The chosen variant of `game`. */
  variant: number;
  /** Reduced motion: no splash, a still demo, no curtain. The game itself moves as usual. */
  reduced: boolean;
  saved: Saved;
  /** The game being played; kept during `over` so the curtain has something to cover. */
  run: Run | null;
  /** The last sound asked for; a new object each time, played if `saved.sound`. */
  cue?: { name: Sound };
}

export const LIVES = 4;
/** Length of the boot screen and of the game-over curtain. */
export const ANIMATION_FRAMES = 40;
export const ANIMATION_MS = 50;
export const DEMO_MS = 200;
/** A longer gap (a sleeping tab) is not caught up on. */
const MAX_GAP_MS = 250;

/** 800 ms at speed 1 down to 100 ms at speed 15. */
export const tickMs = (speed: number): number => 800 - (speed - 1) * 50;

export function nextStage(speed: number, level: number): { speed: number; level: number } {
  if (speed < MAX_STEP) return { speed: speed + 1, level };
  return { speed: 1, level: (level % MAX_STEP) + 1 };
}

function variantOf(game: Game | undefined, saved: Saved): number {
  const variant = (game && saved.variants?.[game.id]) || 0;
  return game && variant < game.variants ? variant : 0;
}

export function createEngine(games: readonly Game[], saved: Saved, seed: number): Engine {
  const rng = createRng(seed);
  const game = Math.max(
    0,
    games.findIndex((g) => g.id === saved.game),
  );
  return {
    games,
    rng,
    saved,
    mode: 'off',
    frame: 0,
    elapsed: 0,
    game,
    variant: variantOf(games[game], saved),
    reduced: false,
    run: null,
  };
}

export function totalScore({ run, games, game }: Engine): number {
  const current = games[game];
  if (!run || !current) return 0;
  // once the game is over the last attempt is already banked
  return run.banked + (run.lives > 0 ? current.result(run.state).score : 0);
}

const goTo = (e: Engine, mode: Mode): Engine => ({ ...e, mode, frame: 0, elapsed: 0 });
const toMenu = (e: Engine): Engine => goTo({ ...e, run: null }, 'menu');

function begin(e: Engine, game: Game, stage: Omit<Run, 'state'>): Run {
  const { speed, level } = stage;
  return { ...stage, state: game.init({ speed, level, variant: e.variant }, e.rng) };
}

function record(e: Engine): Engine {
  const id = e.games[e.game]?.id;
  const score = totalScore(e);
  if (id === undefined || score <= (e.saved.records[id] ?? 0)) return e;
  return { ...e, saved: { ...e.saved, records: { ...e.saved.records, [id]: score } } };
}

const cued = (e: Engine, name: Sound | undefined): Engine => (name ? { ...e, cue: { name } } : e);

/** The key's own beep: moving or turning. */
const keyBeep = (button: Button): Sound => (button === 'rotate' ? 'rotate' : 'move');

/** Applies the game's new state and names its sound; `key` = the beep of the pressed key. */
function settle(before: Engine, state: unknown, key?: Sound): Engine {
  const game = before.games[before.game];
  if (!before.run || !game) return before;
  const e = apply(before, state);
  if (e.mode === 'over') return cued(e, 'over');
  const changed = state !== before.run.state;
  return cued(e, game.sound?.(before.run.state, state) ?? (changed ? key : undefined));
}

/** Records, stages, lives and the end. */
function apply(before: Engine, state: unknown): Engine {
  const game = before.games[before.game];
  if (!before.run || !game) return before;
  const e = record({ ...before, run: { ...before.run, state } });
  const run = e.run as Run;
  const { score, status } = game.result(state);
  if (status === 'running') return e;
  const banked = run.banked + score;
  if (status === 'cleared') {
    const stage = nextStage(run.speed, run.level);
    return { ...e, elapsed: 0, run: begin(e, game, { ...stage, lives: run.lives, banked }) };
  }
  const lives = status === 'lost' ? run.lives - 1 : 0;
  if (lives === 0) return goTo({ ...e, run: { ...run, banked, lives } }, 'over');
  const { speed, level } = run;
  return { ...e, elapsed: 0, run: begin(e, game, { speed, level, lives, banked }) };
}

const wrap = (n: number, length: number) => (length ? (n + length) % length : 0);

function pressInMenu(e: Engine, button: Button): Engine {
  const { saved, games } = e;
  switch (button) {
    case 'left':
    case 'right': {
      const game = wrap(e.game + (button === 'left' ? -1 : 1), games.length);
      const chosen = games[game];
      if (!chosen) return e;
      const variant = variantOf(chosen, saved);
      return { ...e, game, variant, saved: { ...saved, game: chosen.id }, frame: 0, elapsed: 0 };
    }
    case 'up':
      return { ...e, saved: { ...saved, speed: (saved.speed % MAX_STEP) + 1 } };
    case 'down':
      return { ...e, saved: { ...saved, level: (saved.level % MAX_STEP) + 1 } };
    case 'rotate': {
      const current = games[e.game];
      if (!current || current.variants < 2) return e;
      const variant = wrap(e.variant + 1, current.variants);
      const variants = { ...saved.variants, [current.id]: variant };
      return {
        ...e,
        variant,
        saved: { ...saved, game: current.id, variants },
        frame: 0,
        elapsed: 0,
      };
    }
    case 'start': {
      const game = games[e.game];
      if (!game) return e;
      const { speed, level } = saved;
      return goTo({ ...e, run: begin(e, game, { speed, level, lives: LIVES, banked: 0 }) }, 'play');
    }
    default:
      return e;
  }
}

export function press(e: Engine, button: Button): Engine {
  if (button === 'power') {
    const on = e.reduced ? 'menu' : 'boot';
    return goTo({ ...e, run: null }, e.mode === 'off' ? on : 'off');
  }
  if (e.mode === 'off') return e;
  if (button === 'sound') return { ...e, saved: { ...e.saved, sound: !e.saved.sound } };
  if (button === 'reset') return toMenu(e);
  if (e.mode === 'menu') {
    const next = pressInMenu(e, button);
    return next !== e && button !== 'start' ? cued(next, keyBeep(button)) : next;
  }
  if (button === 'start') {
    if (e.mode === 'play') return pause(e);
    return e.mode === 'pause' ? { ...e, mode: 'play' } : e;
  }
  const game = e.games[e.game];
  if (e.mode !== 'play' || !e.run || !game) return e;
  return settle(e, game.input(e.run.state, button), keyBeep(button));
}

/** For a hidden tab, an open menu, a resize…: only Start resumes. */
export const pause = (e: Engine): Engine => (e.mode === 'play' ? { ...e, mode: 'pause' } : e);

function tickLength({ mode, run, reduced }: Engine): number | null {
  if (mode === 'boot' || mode === 'over') return ANIMATION_MS;
  if (mode === 'menu') return reduced ? null : DEMO_MS;
  return mode === 'play' && run ? tickMs(run.speed) : null;
}

function tick(e: Engine): Engine {
  if (e.mode === 'play') {
    const game = e.games[e.game];
    return e.run && game ? settle(e, game.step(e.run.state)) : e;
  }
  const frame = e.frame + 1;
  if (e.mode === 'menu' || frame < ANIMATION_FRAMES) return { ...e, frame };
  return toMenu(e);
}

/** Lets `ms` pass. Off and paused, nothing moves. */
export function advance(e: Engine, ms: number): Engine {
  if (tickLength(e) === null) return e;
  let next: Engine = {
    ...e,
    elapsed: e.elapsed + Math.min(ms, Math.max(MAX_GAP_MS, tickLength(e)!)),
  };
  for (let length = tickLength(next); length !== null && next.elapsed >= length;) {
    next = tick({ ...next, elapsed: next.elapsed - length });
    length = tickLength(next);
  }
  return next;
}
