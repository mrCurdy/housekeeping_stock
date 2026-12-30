import { describe, expect, it } from 'vitest';
import { createEngine, press } from '../engine';
import { collides, createMatrix, HEIGHT, sprite, WIDTH, type Matrix } from '../matrix';
import { createRng } from '../rng';
import { DEMO_TOP } from '../screen';
import { defaultSaved } from '../storage';
import { blocks, EXTRA_PIECES, PIECES, RISE_EVERY, type BlocksState } from './blocks';
import { GAMES } from '.';

const [I, O] = PIECES as [(typeof PIECES)[number], (typeof PIECES)[number]];
const init = (level = 1, seed = 1) => blocks.init({ speed: 1, level, variant: 0 }, createRng(seed));

/** Rows from the bottom of the matrix up, the last one given at the bottom. */
const floor = (...rows: string[]): Matrix =>
  createMatrix().map((row, y) => {
    const text = rows[y - (HEIGHT - rows.length)];
    return text ? [...text].map((c) => c === '#') : row;
  });
const lit = (matrix: Matrix) => matrix.flat().filter(Boolean).length;
const rowsOf = (matrix: Matrix) => matrix.map((r) => r.map((c) => (c ? '#' : '.')).join(''));

/** A state with the given piece on the given floor. */
const at = (piece: BlocksState['piece'], matrix = createMatrix()): BlocksState => ({
  ...init(),
  matrix,
  piece,
});

const tall = sprite(['#', '#', '#', '#']);

describe('blocks', () => {
  it('is the first game of the menu', () => {
    expect(GAMES[0]).toBe(blocks);
    expect(blocks.id).toBe('A');
    expect(blocks.variants).toBe(4);
  });

  it('has 7 different pieces of 4 cells', () => {
    expect(PIECES).toHaveLength(7);
    expect(PIECES.every((p) => p.cells.length === 4)).toBe(true);
    expect(new Set(PIECES.map((p) => JSON.stringify(p.cells))).size).toBe(7);
    const seen = new Set<unknown>();
    for (let seed = 0; seed < 100; seed++) seen.add(init(1, seed).piece.sprite);
    expect(seen.size).toBe(7);
  });

  it('starts at the top with the next piece shown', () => {
    const state = init();
    const view = blocks.view(state);
    expect(state.piece.y).toBe(0);
    expect(lit(view.matrix)).toBe(4);
    expect(view.next).toBe(state.next);
  });

  it('falls, moves and stops at the walls', () => {
    let state = at({ sprite: O, x: 4, y: 0 });
    expect(blocks.step(state).piece.y).toBe(1);
    expect(blocks.input(state, 'down').piece.y).toBe(1);
    for (let i = 0; i < 4; i++) state = blocks.input(state, 'left');
    expect(state.piece.x).toBe(0);
    expect(blocks.input(state, 'left')).toBe(state);
    for (let i = 0; i < 8; i++) state = blocks.input(state, 'right');
    expect(state.piece.x).toBe(WIDTH - 2);
  });

  it('turns, pushing away from a wall', () => {
    for (const x of [0, WIDTH - 1]) {
      const turned = blocks.input(at({ sprite: tall, x, y: 5 }), 'rotate');
      expect(turned.piece.sprite.width).toBe(4);
      expect(collides(turned.matrix, turned.piece.sprite, turned.piece.x, turned.piece.y)).toBe(
        false,
      );
    }
    // four turns bring a piece back where it was
    for (const piece of PIECES) {
      let state = at({ sprite: piece, x: 4, y: 5 });
      for (let i = 0; i < 4; i++) state = blocks.input(state, 'rotate');
      expect(state.piece.x).toBe(4);
      expect(state.piece.y).toBe(5);
      expect(state.piece.sprite.cells).toEqual(piece.cells);
    }
  });

  it('does not turn without room', () => {
    const well = floor(...Array<string>(6).fill('####.#####'));
    const state = at({ sprite: tall, x: 4, y: 16 }, well);
    expect(blocks.input(state, 'rotate')).toBe(state);
  });

  it('locks a landed piece and brings the next one', () => {
    const before = at({ sprite: O, x: 0, y: HEIGHT - 2 });
    const after = blocks.step(before);
    expect(after.matrix[HEIGHT - 1]!.slice(0, 2)).toEqual([true, true]);
    expect(lit(after.matrix)).toBe(4);
    expect(after.piece.sprite).toBe(before.next);
    expect(after.piece.y).toBe(0);
    expect(lit(blocks.input(before, 'down').matrix)).toBe(4);
  });

  it('drops to the bottom with up', () => {
    const after = blocks.input(at({ sprite: O, x: 0, y: 0 }), 'up');
    expect(rowsOf(after.matrix).slice(-2)).toEqual(['##........', '##........']);
    expect(after.piece.y).toBe(0);
    expect(blocks.once).toContain('up');
  });

  it.each([
    [1, 100],
    [2, 300],
    [3, 700],
    [4, 1500],
  ])('scores %i cleared rows as %i', (rows, points) => {
    const full = Array<string>(rows).fill('.#########');
    const before = at({ sprite: tall, x: 0, y: 0 }, floor(...full));
    const after = blocks.input(before, 'up');
    expect(blocks.result(after)).toEqual({ score: points, status: 'running' });
    expect(lit(after.matrix)).toBe(4 - rows);
    expect(blocks.sound?.(before, after)).toBe('line');
    expect(blocks.sound?.(before, blocks.input(before, 'right'))).toBeUndefined();
  });

  it.each([1, 2, 8, 15])('starts level %i with garbage rows', (level) => {
    const { matrix } = init(level);
    const garbage = level - 1;
    expect(matrix.slice(0, HEIGHT - garbage).some((r) => r.some(Boolean))).toBe(false);
    for (const row of matrix.slice(HEIGHT - garbage)) {
      expect(row.some(Boolean)).toBe(true);
      expect(row.every(Boolean)).toBe(false);
    }
  });

  it('ends when the new piece has no room', () => {
    const rows = Array<string>(HEIGHT - 2).fill('#########.');
    const state = { ...at({ sprite: I, x: 3, y: 0 }, floor(...rows)), next: O };
    // the flat I fills row 1 and stays there, over the new piece's place
    const over = blocks.step({ ...state, piece: { ...state.piece, y: 1 } });
    expect(blocks.result(over).status).toBe('over');
    expect(blocks.step(over)).toBe(over);
    expect(blocks.input(over, 'left')).toBe(over);
  });

  it('keeps the record of a played game', () => {
    let engine = press({ ...createEngine(GAMES, defaultSaved(), 3), reduced: true }, 'power');
    engine = press(engine, 'start');
    for (let i = 0; i < 40 && engine.mode === 'play'; i++) engine = press(engine, 'up');
    expect(engine.mode).toBe('over');
    expect(engine.saved.records.A ?? 0).toBe(blocks.result(engine.run!.state as never).score);
  });

  it('has a moving demo in the lower part', () => {
    const frames = Array.from({ length: 30 }, (_, i) => blocks.demo(i));
    expect(new Set(frames.map((f) => rowsOf(f).join())).size).toBeGreaterThan(5);
    for (const frame of frames) {
      expect(frame.slice(0, DEMO_TOP).some((r) => r.some(Boolean))).toBe(false);
      expect(frame.slice(DEMO_TOP).some((r) => r.some(Boolean))).toBe(true);
    }
  });
});

describe('blocks variants', () => {
  const start = (variant: number, seed = 1, level = 1) =>
    blocks.init({ speed: 1, level, variant }, createRng(seed));
  const drawn = (variant: number) => {
    const seen = new Set<unknown>();
    for (let seed = 0; seed < 300; seed++) seen.add(start(variant, seed).piece.sprite);
    return seen;
  };
  const O = PIECES[1]!;

  /** Locks `count` squares, each on an empty field, keeping the rest of the state. */
  const lock = (state: BlocksState, count: number, matrix = createMatrix()): BlocksState => {
    let next = state;
    for (let i = 0; i < count; i++) {
      next = blocks.input({ ...next, matrix, piece: { sprite: O, x: 0, y: 0 } }, 'up');
    }
    return next;
  };
  /** The field under the falling piece after `count` locks. */
  const after = (variant: number, count: number) => lock(start(variant), count).matrix;
  /** A field with only the two landed squares' cells. */
  const square = floor('##........', '##........');

  it('has a dot, a corner, a cross and other new shapes', () => {
    const shapes = EXTRA_PIECES.map((p) => JSON.stringify(p.cells));
    expect(shapes).toContain(JSON.stringify(sprite(['#']).cells));
    expect(shapes).toContain(JSON.stringify(sprite(['#.', '##']).cells));
    expect(shapes).toContain(JSON.stringify(sprite(['.#.', '###', '.#.']).cells));
    const all = [...PIECES, ...EXTRA_PIECES].map((p) => JSON.stringify(p.cells));
    expect(new Set(all).size).toBe(all.length);
  });

  it('turns each new piece four times back to itself', () => {
    for (const piece of EXTRA_PIECES) {
      let state: BlocksState = { ...start(1), piece: { sprite: piece, x: 4, y: 5 } };
      for (let i = 0; i < 4; i++) state = blocks.input(state, 'rotate');
      expect(state.piece.sprite.cells).toEqual(piece.cells);
      expect(state.piece.sprite.width).toBe(piece.width);
    }
  });

  it('variant 1 is classic: the 7 pieces and no rising rows', () => {
    expect(drawn(0)).toEqual(new Set(PIECES));
    expect(after(0, RISE_EVERY * 3)).toEqual(square);
  });

  it('variant 2 adds the new pieces, without rising rows', () => {
    expect(drawn(1)).toEqual(new Set([...PIECES, ...EXTRA_PIECES]));
    expect(after(1, RISE_EVERY * 3)).toEqual(square);
  });

  it('variant 3 raises the stack every few pieces, with the usual 7', () => {
    expect(drawn(2)).toEqual(new Set(PIECES));
    expect(after(2, RISE_EVERY - 1)).toEqual(square);

    const risen = after(2, RISE_EVERY);
    // the stack moved one row up over a new row with a hole
    expect(rowsOf(risen).slice(-3, -1)).toEqual(['##........', '##........']);
    const bottom = risen[HEIGHT - 1]!;
    expect(bottom.some(Boolean)).toBe(true);
    expect(bottom.every(Boolean)).toBe(false);
  });

  it('variant 3 raises again only after as many pieces more', () => {
    const rise = lock(start(2), RISE_EVERY);
    const waiting = lock(rise, RISE_EVERY - 1);
    expect(waiting.matrix).toEqual(square);
    const second = lock(waiting, 1);
    expect(second.matrix[HEIGHT - 1]!.some(Boolean)).toBe(true);
  });

  it('counts only landed pieces', () => {
    let state = start(2);
    for (let i = 0; i < 5; i++) state = blocks.input(blocks.input(state, 'left'), 'down');
    expect(state.pieces).toBe(0);
  });

  it('variant 4 has both', () => {
    expect(drawn(3)).toEqual(new Set([...PIECES, ...EXTRA_PIECES]));
    expect(rowsOf(after(3, RISE_EVERY)).slice(-3, -1)).toEqual(['##........', '##........']);
  });

  it('ends when a rising row pushes the stack out of the top', () => {
    const tower = floor(...Array<string>(HEIGHT).fill('.........#'));
    const state = lock(start(2), RISE_EVERY - 1);
    const over = lock(state, 1, tower);
    expect(blocks.result(over).status).toBe('over');
    expect(blocks.result(lock(lock(start(0), RISE_EVERY - 1), 1, tower)).status).toBe('running');
  });

  it('keeps the level garbage in every variant', () => {
    for (const variant of [1, 2, 3]) {
      expect(start(variant, 1, 4).matrix).toEqual(start(0, 1, 4).matrix);
    }
  });
});
