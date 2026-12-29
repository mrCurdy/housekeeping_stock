import type { Game } from '../engine';
import { blocks } from './blocks';
import { breakout } from './breakout';
import { frogger } from './frogger';
import { pong } from './pong';
import { race } from './race';
import { build, shooter } from './rows';
import { snake } from './snake';
import { tanks } from './tanks';

/** The games of the menu, in its order; only finished ones are listed. */
export const GAMES: readonly Game[] = [
  blocks as Game,
  tanks as Game,
  race as Game,
  frogger as Game,
  snake as Game,
  shooter as Game,
  build as Game,
  breakout as Game,
  pong as Game,
];
