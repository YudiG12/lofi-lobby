// Golden hour at the Lago (src/main.js, applyLook): how far into it a moment of the day is.
// No three.js here: the tests import it.

/**
 * @param {number} daylight 0 at night .. 1 by day, as the day cycle goes
 * @returns {number} 0..1: strongest halfway through the change, none by full day or full night
 */
export const duskAt = (daylight) => Math.max(0, 1 - Math.abs(daylight - 0.5) / 0.35);
