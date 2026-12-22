/**
 * Every My day animation timing in one place (ms), so they can be made faster or slower together.
 * The CSS keyframes in `styles/index.css` take their durations from here (inline
 * `animationDuration`), so a change here is the only change needed.
 */

/** The "+35" float: rise, hold near the top, fade; the float and star burst stay mounted this long. */
export const FLOAT_MS = 1800;
/** The card's star burst. */
export const BURST_MS = 900;
/** A special Done's ⭐ flight to the month total, and its wait for the burst to play first. */
export const FLIGHT_MS = 700;
export const FLIGHT_DELAY_MS = 600;
/** The month points counting up or down to their new value. */
export const COUNT_UP_MS = 1200;
/**
 * The level-up badge flying from the tapped Done to the score strip's badge (~1.4 s in all): it
 * appears at `LEVEL_START_SCALE`, grows to `LEVEL_PEAK_SCALE` while rising `LEVEL_RISE_PX`
 * (`LEVEL_GROW_MS`), holds (`LEVEL_HOLD_MS`), then shrinks to the badge's size along an arc
 * (`LEVEL_FLY_MS`).
 */
export const LEVEL_GROW_MS = 450;
export const LEVEL_HOLD_MS = 250;
export const LEVEL_FLY_MS = 700;
export const LEVEL_START_SCALE = 0.6;
export const LEVEL_PEAK_SCALE = 1.6;
export const LEVEL_RISE_PX = 40;
/** Reduced motion: how long the switched badge keeps its static highlight. */
export const LEVEL_HIGHLIGHT_MS = 1500;
/** The score strip badge's single pulse when the level badge lands. */
export const BADGE_PULSE_MS = 600;
