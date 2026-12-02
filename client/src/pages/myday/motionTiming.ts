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
/** The level-up overlay stays this long (unless tapped) before it flies to the score strip. */
export const LEVEL_UP_MS = 3000;
/** The overlay's badge shrinking and flying into the score strip's badge. */
export const LEVEL_FLY_MS = 600;
/** One beat of the score strip badge's pulse after the overlay lands (it beats twice). */
export const BADGE_PULSE_MS = 600;
