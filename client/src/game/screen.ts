/** What the LCD shows: the splash, the menu, the game, the curtain. */
import type { Engine, GameView } from './engine';
import { letter } from './letters';
import { createMatrix, HEIGHT, stamp, type Matrix } from './matrix';

/** The menu's letter is above this row, the game's demo from it down. */
export const DEMO_TOP = 9;

/**
 * Frame 0 .. ANIMATION_FRAMES - 1 (engine.ts): the screen fills over `under` from the bottom up, then clears
 * from the top down. Each cell goes on and off once, so nothing flashes.
 */
export function curtain(under: Matrix, frame: number): Matrix {
  const clearing = frame - HEIGHT;
  return under.map((row, y) => {
    if (clearing >= 0) return row.map(() => y > clearing);
    return y >= HEIGHT - 1 - frame ? row.map(() => true) : row;
  });
}

export function screenOf({ games, game, run, mode, frame, reduced }: Engine): GameView {
  const current = games[game];
  if (mode === 'off' || !current) return { matrix: createMatrix() };
  if (mode === 'boot') {
    return { matrix: reduced ? createMatrix() : curtain(createMatrix(), frame) };
  }
  if (mode === 'menu') {
    const demo = current.demo(reduced ? 0 : frame);
    const lower = demo.map((row, y) => (y < DEMO_TOP ? row.map(() => false) : row));
    return { matrix: stamp(lower, letter(current.id), 2, 1) };
  }
  if (!run) return { matrix: createMatrix() };
  const view = current.view(run.state);
  // before the first tick of `over` the game's last view is still whole
  if (mode !== 'over' || reduced || frame === 0) return view;
  return { ...view, matrix: curtain(view.matrix, frame) };
}
