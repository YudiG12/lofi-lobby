// Where everyone is: the room tells every player how many people each scene has ({ t: "scenes" }),
// so the town knows the Lago has people in it (and the Lago, the town) without seeing who. Shown in
// the top card ("3 online · 2 at the Lago") and on the sign at the path up to the Lago.
// No three.js here: the tests import it.

// how the other scene is named after a count
const AT = { lobby: "in town", lago: "at the Lago", fazenda: "on the farm", cafe: "at the café", cabana: "in the cabin" };

/** @returns {number} that scene's count, 0 for anything the room didn't send */
export const countIn = (counts, scene) => (Number.isSafeInteger(counts?.[scene]) && counts[scene] > 0 ? counts[scene] : 0);

/**
 * The top card's line.
 * @param {number} here players in your scene, you included
 * @param {Record<string, number>} counts the room's counts per scene
 * @param {string} scene yours
 * @param {boolean} [expanded=false] show per-scene counts instead of a compact "+N" summary
 */
export function onlineLine(here, counts, scene, expanded = false) {
  if (!expanded) {
    const awayTotal = Object.keys(AT)
      .filter((s) => s !== scene)
      .reduce((sum, s) => sum + countIn(counts, s), 0);
    return awayTotal > 0 ? `${here} online · +${awayTotal}` : `${here} online`;
  }
  const away = Object.keys(AT)
    .filter((s) => s !== scene && countIn(counts, s))
    .map((s) => `${countIn(counts, s)} ${AT[s]}`);
  return [`${here} online`, ...away].join(" · ");
}

/** The sign at the path up to the Lago: where it goes, and who is there now. */
export function lakeSignHtml(counts) {
  const n = countIn(counts, "lago");
  const who = n ? `<b>${n}</b> ${n === 1 ? "person" : "people"} there now` : "quiet for now: be the first";
  return `the Lago ↑<br>${who}`;
}
