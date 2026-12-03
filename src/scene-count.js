// Where everyone is: the room tells every player how many people each scene has ({ t: "scenes" }),
// so the town knows the Lago has people in it (and the Lago, the town) without seeing who. Shown in
// the top card ("5 online", and below it "2 at the Lago") and on the sign at the path up to the Lago.
// No three.js here: the tests import it.
import { SCENES, ROOM_IDS, sceneAndInside } from "./scenes.js";

/** @returns {number} that scene's count, 0 for anything the room didn't send */
export const countIn = (counts, scene) => (Number.isSafeInteger(counts?.[scene]) && counts[scene] > 0 ? counts[scene] : 0);

// the other scenes with someone in them, the fullest first (a tie keeps the order of src/scenes.js)
const awayScenes = (counts, scene) =>
  ROOM_IDS.filter((s) => s !== scene && countIn(counts, s)).sort((a, b) => countIn(counts, b) - countIn(counts, a));

/**
 * The top card's count: everyone in the game, so nobody alone in a scene reads "1 online".
 * @param {number} here players in your scene, you included (what you see, before the room says)
 * @param {Record<string, number>} counts the room's counts per scene
 * @param {string} scene yours
 */
export function onlineLine(here, counts, scene) {
  const total = here + ROOM_IDS.filter((s) => s !== scene).reduce((sum, s) => sum + countIn(counts, s), 0);
  return `${total} online`;
}

/**
 * The line under it: only the fullest other place, so it never grows with the number of scenes
 * ("2 at the Lago · +1 place"), and still says where the others are, as an invitation to go.
 */
export function awayLine(counts, scene) {
  const away = awayScenes(counts, scene);
  if (!away.length) return "everyone is here";
  const more = away.length - 1;
  return `${countIn(counts, away[0])} ${SCENES[away[0]].at}${more ? ` · +${more} ${more === 1 ? "place" : "places"}` : ""}`;
}

/** Every other place with someone, for the line's tooltip ("2 at the Lago, 1 on the farm"). */
export function awayList(counts, scene) {
  return awayScenes(counts, scene)
    .map((s) => `${countIn(counts, s)} ${SCENES[s].at}`)
    .join(", ");
}

/** The sign at the path up to the Lago: where it goes, and who is there now (in its cabin too). */
export function lakeSignHtml(counts) {
  const n = sceneAndInside("lago").reduce((sum, s) => sum + countIn(counts, s), 0);
  const who = n ? `<b>${n}</b> ${n === 1 ? "person" : "people"} there now` : "quiet for now: be the first";
  return `the Lago ↑<br>${who}`;
}
