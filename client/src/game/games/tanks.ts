/**
 * B — Tanks: the player's 3×3 tank drives the field and fires the way it faces; enemies come from
 * the corners and fire back. A hit or a ram costs a life, a quota of enemies passes the stage.
 */
import type { Button, Game } from '../engine';
import { createMatrix, HEIGHT, sprite, stamp, WIDTH, type Matrix, type Sprite } from '../matrix';
import { DEMO_TOP } from '../screen';
import type { Rng } from '../rng';

export type Direction = 'left' | 'right' | 'up' | 'down';

const SIZE = 3;
const SPRITES: Record<Direction, Sprite> = {
  up: sprite(['.#.', '###', '#.#']),
  down: sprite(['#.#', '###', '.#.']),
  left: sprite(['.##', '##.', '.##']),
  right: sprite(['##.', '.##', '##.']),
};
const MOVES: Record<Direction, readonly [x: number, y: number]> = {
  left: [-1, 0],
  right: [1, 0],
  up: [0, -1],
  down: [0, 1],
};
const DIRECTIONS = Object.keys(MOVES) as Direction[];
const DOT = sprite(['#']);

export const CORNERS: readonly (readonly [x: number, y: number])[] = [
  [0, 0],
  [WIDTH - SIZE, 0],
  [0, HEIGHT - SIZE],
  [WIDTH - SIZE, HEIGHT - SIZE],
];
export const ENEMIES_PER_STAGE = 10;
/** The player's bullets in flight at once. */
export const MAX_SHOTS = 2;
const KILL_POINTS = 100;
/** Cells a bullet flies in a tick. */
const BULLET_SPEED = 2;
/** Enemies drive every second tick. */
const ENEMY_PACE = 2;
const SPAWN_WAIT = 4;
/** An enemy does not appear this close to the player (on both axes). */
const SPAWN_DISTANCE = 5;

export interface Tank {
  /** The top left corner. */
  x: number;
  y: number;
  dir: Direction;
}

export interface Enemy extends Tank {
  /** Ticks until it may fire. */
  reload: number;
}

export interface Bullet {
  x: number;
  y: number;
  dir: Direction;
}

export interface TanksState {
  rng: Rng;
  level: number;
  player: Tank;
  enemies: readonly Enemy[];
  /** The player's bullets. */
  shots: readonly Bullet[];
  /** The enemies' bullets. */
  hostile: readonly Bullet[];
  /** Bullets the player has fired, for the sound. */
  fired: number;
  kills: number;
  /** Ticks until the next enemy. */
  wait: number;
  clock: number;
  lost: boolean;
}

/** 2 enemies at once at level 1, up to 4. */
const atOnce = (level: number) => 2 + Math.floor((level - 1) / 5);
/** A higher level fires more often. */
const reloadTime = (level: number) => Math.max(4, 10 - Math.floor((level - 1) / 2));

const over = ({ lost, kills }: TanksState) => lost || kills >= ENEMIES_PER_STAGE;

const inside = (x: number, y: number) =>
  x >= 0 && x <= WIDTH - SIZE && y >= 0 && y <= HEIGHT - SIZE;
const onField = ({ x, y }: Bullet) => x >= 0 && x < WIDTH && y >= 0 && y < HEIGHT;
/** Two 3×3 tanks share a cell. */
const overlap = (a: Pick<Tank, 'x' | 'y'>, b: Pick<Tank, 'x' | 'y'>) =>
  Math.abs(a.x - b.x) < SIZE && Math.abs(a.y - b.y) < SIZE;
/** A bullet inside the tank's 3×3 box. */
const hits = (bullet: Bullet, { x, y }: Tank) =>
  bullet.x >= x && bullet.x < x + SIZE && bullet.y >= y && bullet.y < y + SIZE;

/** The cell just ahead of the barrel. */
function muzzle({ x, y, dir }: Tank): Bullet {
  const [dx, dy] = MOVES[dir];
  return { x: x + 1 + dx * 2, y: y + 1 + dy * 2, dir };
}

const fly = ({ x, y, dir }: Bullet): Bullet => ({
  x: x + MOVES[dir][0],
  y: y + MOVES[dir][1],
  dir,
});

/** Bullets meet tanks; an enemy against the player is a ram. */
function collide(state: TanksState): TanksState {
  const { player } = state;
  let { enemies, kills } = state;
  const shots = state.shots.filter((shot) => {
    const target = enemies.find((e) => hits(shot, e));
    if (!target) return true;
    enemies = enemies.filter((e) => e !== target);
    kills += 1;
    return false;
  });
  const lost =
    state.lost ||
    state.hostile.some((b) => hits(b, player)) ||
    enemies.some((e) => overlap(e, player));
  return { ...state, enemies, kills, shots, lost };
}

/** An arrow turns the tank and drives it a cell, if the wall lets it. */
function input(state: TanksState, button: Button): TanksState {
  if (over(state)) return state;
  const { player } = state;
  if (button === 'rotate') {
    const bullet = muzzle(player);
    if (state.shots.length >= MAX_SHOTS || !onField(bullet)) return state;
    return collide({ ...state, shots: [...state.shots, bullet], fired: state.fired + 1 });
  }
  if (!(button in MOVES)) return state;
  const dir = button as Direction;
  const [dx, dy] = MOVES[dir];
  const free = inside(player.x + dx, player.y + dy);
  if (!free && dir === player.dir) return state;
  const next = free ? { x: player.x + dx, y: player.y + dy, dir } : { ...player, dir };
  return collide({ ...state, player: next });
}

function flyAll(state: TanksState): TanksState {
  let next = state;
  for (let i = 0; i < BULLET_SPEED && !over(next); i++) {
    next = collide({
      ...next,
      shots: next.shots.map(fly).filter(onField),
      hostile: next.hostile.map(fly).filter(onField),
    });
  }
  return next;
}

/** Towards the player along the longer axis. */
function towards(enemy: Tank, player: Tank): Direction {
  const dx = player.x - enemy.x;
  const dy = player.y - enemy.y;
  if (Math.abs(dx) > Math.abs(dy)) return dx < 0 ? 'left' : 'right';
  return dy < 0 ? 'up' : 'down';
}

function driveEnemies(state: TanksState): TanksState {
  const { rng, player } = state;
  const enemies = [...state.enemies];
  enemies.forEach((enemy, i) => {
    let { dir } = enemy;
    if (rng.int(4) === 0) dir = rng.int(2) ? towards(enemy, player) : rng.pick(DIRECTIONS);
    const moved = { ...enemy, dir, x: enemy.x + MOVES[dir][0], y: enemy.y + MOVES[dir][1] };
    const free = inside(moved.x, moved.y) && !enemies.some((e, j) => j !== i && overlap(e, moved));
    // blocked: it turns, and tries again next time
    enemies[i] = free ? moved : { ...enemy, dir: rng.pick(DIRECTIONS) };
  });
  return collide({ ...state, enemies });
}

/** The player is straight ahead of the enemy's barrel. */
function aimed(enemy: Tank, player: Tank): boolean {
  const { x, y, dir } = muzzle(enemy);
  if (dir === 'left' || dir === 'right') {
    const ahead = dir === 'left' ? player.x <= x : player.x + SIZE > x;
    return ahead && y >= player.y && y < player.y + SIZE;
  }
  const ahead = dir === 'up' ? player.y <= y : player.y + SIZE > y;
  return ahead && x >= player.x && x < player.x + SIZE;
}

function enemiesFire(state: TanksState): TanksState {
  const { rng, level, player } = state;
  const hostile = [...state.hostile];
  const enemies = state.enemies.map((enemy) => {
    if (enemy.reload > 0) return { ...enemy, reload: enemy.reload - 1 };
    const bullet = muzzle(enemy);
    if (!onField(bullet) || (!aimed(enemy, player) && rng.int(4) !== 0)) return enemy;
    hostile.push(bullet);
    return { ...enemy, reload: reloadTime(level) };
  });
  return collide({ ...state, enemies, hostile });
}

/** A new enemy in a free corner, while the quota needs more. */
function spawn(state: TanksState): TanksState {
  const { rng, level, player, enemies, kills } = state;
  if (state.wait > 1) return { ...state, wait: state.wait - 1 };
  if (enemies.length >= Math.min(atOnce(level), ENEMIES_PER_STAGE - kills)) return state;
  const free = CORNERS.filter(([x, y]) => {
    const near = Math.abs(x - player.x) < SPAWN_DISTANCE && Math.abs(y - player.y) < SPAWN_DISTANCE;
    return !near && !enemies.some((e) => overlap(e, { x, y }));
  });
  if (!free.length) return state;
  const [x, y] = rng.pick(free);
  const enemy: Enemy = { x, y, dir: y === 0 ? 'down' : 'up', reload: reloadTime(level) };
  return { ...state, enemies: [...enemies, enemy], wait: SPAWN_WAIT };
}

function step(state: TanksState): TanksState {
  if (over(state)) return state;
  const clock = state.clock + 1;
  let next = flyAll({ ...state, clock });
  if (!over(next) && clock % ENEMY_PACE === 0) next = driveEnemies(next);
  if (!over(next)) next = enemiesFire(next);
  return over(next) ? next : spawn(next);
}

const stampTank = (matrix: Matrix, { x, y, dir }: Tank) => stamp(matrix, SPRITES[dir], x, y);
const stampBullet = (matrix: Matrix, { x, y }: Bullet) => stamp(matrix, DOT, x, y);

function view({ player, enemies, shots, hostile }: TanksState): { matrix: Matrix } {
  const tanksOnly = [player, ...enemies].reduce(stampTank, createMatrix());
  return { matrix: [...shots, ...hostile].reduce(stampBullet, tanksOnly) };
}

// The demo: an enemy drives in from one side, the player shoots it
const DEMO_LAP = 16;
const DEMO_Y = DEMO_TOP + 1;

function demo(frame: number): Matrix {
  const right = Math.floor(frame / DEMO_LAP) % 2 === 1;
  const at = frame % DEMO_LAP;
  const player: Tank = { x: 3, y: HEIGHT - SIZE, dir: 'up' };
  let matrix = stampTank(createMatrix(), player);
  // the shot flies at frames 4 and 5, and hits at 6
  if (at < 6) {
    const drive = Math.min(at, 3);
    matrix = stampTank(matrix, {
      x: right ? WIDTH - SIZE - drive : drive,
      y: DEMO_Y,
      dir: right ? 'left' : 'right',
    });
  }
  if (at === 4 || at === 5) {
    matrix = stampBullet(matrix, { ...muzzle(player), y: muzzle(player).y - (at - 4) * 2 });
  }
  return matrix;
}

export const tanks: Game<TanksState> = {
  id: 'B',
  variants: 1,
  init({ level }, rng) {
    return {
      rng,
      level,
      player: { x: 3, y: HEIGHT - SIZE, dir: 'up' },
      enemies: [],
      shots: [],
      hostile: [],
      fired: 0,
      kills: 0,
      wait: 1,
      clock: 0,
      lost: false,
    };
  },
  input,
  step,
  view,
  result: (state) => ({
    score: state.kills * KILL_POINTS,
    status: state.lost ? 'lost' : state.kills >= ENEMIES_PER_STAGE ? 'cleared' : 'running',
  }),
  demo,
  sound(before, after) {
    if (after.lost && !before.lost) return 'crash';
    if (after.kills > before.kills) return after.kills >= ENEMIES_PER_STAGE ? 'line' : 'eat';
    return after.fired > before.fired ? 'fire' : undefined;
  },
};
