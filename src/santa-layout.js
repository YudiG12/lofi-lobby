// Santa's corner, at Christmas: Santa in his armchair at the bottom of the town, his sleigh, presents
// and a little tree, and a seat beside him (a big present) where anyone may sit for a photo, a
// minute at most. Where everything stands and the rules of the seat. Pure (no three.js): the town
// (src/santa.js, src/santa-photo.js), the server (worker/index.js) and the tests read the same.

// The seat, after the tic-tac-toe chairs (37, 38): the server keeps who sits where by this number
export const SANTA_SEAT = 39;
// How long anyone may sit beside Santa: the town stands you up then; the room frees the seat for the
// next one GRACE later, if a tab didn't (asleep, or not playing by the rules)
export const SANTA_MS = 60_000;
export const SANTA_GRACE_MS = 5_000;
// After your turn, a rest before you may sit there again, kept by the room per IP: standing up and
// sitting straight back down (or reconnecting) would otherwise start a new minute every time, and one
// player could keep the seat for good
export const SANTA_REST_MS = 60_000;
/** @returns {number} ms left before someone whose turn ended at `off` may sit beside Santa again (0: now) */
export const santaRestLeft = (off, now) => Math.max(0, (off ?? -Infinity) + SANTA_REST_MS - now);

// At the bottom of the town, on the grass past the sand walk behind the roller coaster, facing the
// camera (south), with the fair behind. The camera looks north from the south, over the row of pines
// that closes the town's bottom: the pines of that row in front of the corner step aside while it is
// out (pineHidesSanta), so whoever sits beside Santa is never hidden. x, z of each piece's middle (the town's ground is at its height there).
export const SANTA = {
  chair: { x: -16.5, z: 93.1 }, // the armchair, Santa in it
  seat: { x: -13.9, z: 93.4 }, // the present beside it, where you sit
  sleigh: { x: -21.6, z: 93.1 },
  tree: { x: -10.6, z: 93.3 },
  rug: { x0: -19, x1: -12.2, z0: 91.4, z1: 92.3 }, // in front of the chair, toward the walk
  presents: [
    [-19.4, 92.0, 0.6, "#2f6fb5"], [-24.3, 92.3, 0.6, "#c8312d"], [-24.4, 93.6, 0.5, "#efe9dc"],
    [-12.3, 92.1, 0.5, "#2f7d3a"], [-8.6, 93.6, 0.5, "#d9a92e"],
  ],
  canes: [[-25.3, 93.1], [-7.6, 92.6]],
};

// from the corner's westmost piece to its eastmost, and how far past them a pine still covers it
const SPAN = [SANTA.canes[0][0], SANTA.canes[1][0]];
const PINE_REACH = 3;
/** @returns {boolean} a pine of the town's bottom row at this x stands in front of Santa's corner */
export const pineHidesSanta = (x) => x > SPAN[0] - PINE_REACH && x < SPAN[1] + PINE_REACH;

/** @returns {boolean} that sit is over: whoever sat at `since` must stand up by `now` (grace: the room's slack) */
export const santaTimeUp = (since, now, grace = 0) => !(now - since < SANTA_MS + grace);
/** @returns {number} seconds left on the seat beside Santa (0 when time is up) */
export const santaSecondsLeft = (since, now) => Math.max(0, Math.ceil((SANTA_MS - (now - since)) / 1000));
/** @returns {number} the Christmas a moment belongs to: December's year, and the same into January */
export const santaYear = (t) => {
  const d = new Date(t);
  return d.getUTCMonth() === 0 ? d.getUTCFullYear() - 1 : d.getUTCFullYear();
};

// The name as the photo shows it: without control, invisible or direction-changing characters (the
// room takes them out of names it shows; a name kept in this browser may still have them), and no
// longer than a name can be. Drawn as text on the canvas, never as HTML.
export const photoName = (name) =>
  String(name ?? "")
    .replace(/[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u115f\u1160\u180e\u200b-\u200f\u202a-\u202e\u2060-\u206f\u3164\ufe00-\ufe0f\ufeff\uffa0]/g, "")
    .trim()
    .slice(0, 16) || "trainer";
