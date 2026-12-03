// Where everyone is: the room tells every player how many people each scene has ({ t: "scenes" }),
// so the town knows the Lago has people in it (and the Lago, the town) without seeing who. Shown in
// the top card ("3 online · 2 at the Lago") and on the sign at the path up to the Lago.
// No three.js here: the tests import it.
import { SCENES, ROOM_IDS, sceneAndInside } from "./scenes.js";

/** @returns {number} that scene's count, 0 for anything the room didn't send */
export const countIn = (counts, scene) => (Number.isSafeInteger(counts?.[scene]) && counts[scene] > 0 ? counts[scene] : 0);

/**
 * The top card's line.
 * @param {number} here players in your scene, you included
 * @param {Record<string, number>} counts the room's counts per scene
 * @param {string} scene yours
 */
export function onlineLine(here, counts, scene) {
  const away = ROOM_IDS.filter((s) => s !== scene && countIn(counts, s)).map((s) => `${countIn(counts, s)} ${SCENES[s].at}`);
  return [`${here} online`, ...away].join(" · ");
}

/** The sign at the path up to the Lago: where it goes, and who is there now (in its cabin too). */
export function lakeSignHtml(counts) {
  const n = sceneAndInside("lago").reduce((sum, s) => sum + countIn(counts, s), 0);
  const who = n ? `<b>${n}</b> ${n === 1 ? "person" : "people"} there now` : "quiet for now: be the first";
  return `the Lago ↑<br>${who}`;
}
