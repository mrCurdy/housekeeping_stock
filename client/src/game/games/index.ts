import type { Game } from '../engine';
import { blocks } from './blocks';

/** The games of the menu, in its order; only finished ones are listed. */
export const GAMES: readonly Game[] = [blocks as Game];
