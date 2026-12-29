import type { Game } from '../engine';
import { blocks } from './blocks';
import { race } from './race';
import { snake } from './snake';

/** The games of the menu, in its order; only finished ones are listed. */
export const GAMES: readonly Game[] = [blocks as Game, race as Game, snake as Game];
