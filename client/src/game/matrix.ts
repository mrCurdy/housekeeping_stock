/** The LCD dot matrix. Rows from the top, `true` = lit. Every function returns a new matrix. */
export const WIDTH = 10;
export const HEIGHT = 20;

export type Matrix = readonly (readonly boolean[])[];

export interface Sprite {
  width: number;
  height: number;
  /** Lit cells as [x, y] from the sprite's top left corner, row by row. */
  cells: readonly (readonly [number, number])[];
}

const emptyRow = (): boolean[] => Array<boolean>(WIDTH).fill(false);

export const createMatrix = (): Matrix => Array.from({ length: HEIGHT }, emptyRow);

/** `sprite(['#.', '##'])`: `#` is a lit cell. */
export function sprite(rows: readonly string[]): Sprite {
  const cells: [number, number][] = [];
  rows.forEach((row, y) => {
    [...row].forEach((c, x) => {
      if (c === '#') cells.push([x, y]);
    });
  });
  return { width: Math.max(0, ...rows.map((r) => r.length)), height: rows.length, cells };
}

/** A quarter turn clockwise. */
export function rotate({ width, height, cells }: Sprite): Sprite {
  const turned = cells.map(([x, y]) => [height - 1 - y, x] as const);
  return { width: height, height: width, cells: turned.sort((a, b) => a[1] - b[1] || a[0] - b[0]) };
}

/** A side wall, the floor or a lit cell is in the way. Above the top edge is free space. */
export function collides(matrix: Matrix, { cells }: Sprite, x: number, y: number): boolean {
  return cells.some(([dx, dy]) => {
    const cx = x + dx;
    const cy = y + dy;
    return cx < 0 || cx >= WIDTH || cy >= HEIGHT || matrix[cy]?.[cx] === true;
  });
}

/** Lights the sprite's cells; those outside the matrix are dropped. */
export function stamp(matrix: Matrix, { cells }: Sprite, x: number, y: number): Matrix {
  const next = matrix.map((row) => [...row]);
  for (const [dx, dy] of cells) {
    const row = next[y + dy];
    const cx = x + dx;
    if (row && cx >= 0 && cx < WIDTH) row[cx] = true;
  }
  return next;
}

/** Removes full rows; the rows above fall down. */
export function clearLines(matrix: Matrix): { matrix: Matrix; cleared: number } {
  const kept = matrix.filter((row) => !row.every(Boolean));
  const cleared = matrix.length - kept.length;
  return { matrix: [...Array.from({ length: cleared }, emptyRow), ...kept], cleared };
}
