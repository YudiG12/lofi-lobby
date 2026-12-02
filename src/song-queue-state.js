// Pure helpers for the song queue panel (src/song-queue.js): no DOM, so they can be tested against
// the real shape worker/song-queue.js sends, instead of a guessed one.

// Matches the codes worker/song-queue.js actually sends (its err() calls, listed in its own header
// comment): a code missing here falls back to the room's own message, or a generic one.
const ERRORS = {
  "login-required": "log in with GitHub to request a song",
  "invalid-link": "that's not a YouTube video link",
  "limit-reached": "you already have too many songs waiting",
  "queue-full": "the queue is full: wait for a song to play",
  "rate-limited": "slow down: wait a bit before requesting again",
  gone: "that song isn't in the queue any more",
  "not-admin": "that admin password isn't right",
  unavailable: "that video doesn't exist, is private, or can't be embedded",
};

export const errorText = (code, msg) => ERRORS[code] || msg || "couldn't request that song";

/** @returns {string} the item's title, or a readable fallback when the room never learned one (it
 *  only knows what the requester's browser reports, and only once it reports it) */
export function displayTitle({ title, videoId }) {
  return title || `youtu.be/${videoId}`;
}

/** @returns {string} "m:ss", or "" for a non-positive/missing length */
export function secondsLabel(s) {
  if (!(s > 0)) return "";
  const m = Math.floor(s / 60), r = Math.floor(s % 60);
  return `${m}:${String(r).padStart(2, "0")}`;
}

/**
 * @param {{perAccount:number, maxSeconds:number}} limits the room's own `limits` (songQueueMsg())
 * @param {number} mineWaiting how many of my own requests are in `waiting` right now
 * @returns {{atLimit:boolean, hint:string}} whether a new request should be blocked, and the line
 *   under the form ("", when nobody is logged in: the caller decides whether to show the hint at all)
 */
export function limitStatus(limits, mineWaiting) {
  return {
    atLimit: mineWaiting >= limits.perAccount,
    hint: `${mineWaiting}/${limits.perAccount} of your songs waiting · up to ${secondsLabel(limits.maxSeconds)} each`,
  };
}
