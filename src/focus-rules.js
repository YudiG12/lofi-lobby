// The week's focus (ADR 031): how long each account kept a fishing line out on the water, as the room
// measured it, counted when the fish is pulled in. Pure rules, shared by the room and the paper.
//
// A week starts on Monday at 00:00 UTC. A line's time is cut at the week it crosses into, so each week
// only counts its own minutes. An account fishing from two browsers at once counts that time once.

export const DAY_MS = 86_400_000;
export const WEEK_MS = 7 * DAY_MS;
const FIRST_MONDAY = 4 * DAY_MS; // 1 January 1970 was a Thursday
export const LINE_MAX_MS = (180 + 1) * 60_000; // the longest focus the fishing box allows, and the minute to pull it in
export const BOARD_SIZE = 10;

/** @param {number} t ms @returns {number} when the week of `t` started (Monday, 00:00 UTC) */
export const weekOf = (t) => Math.floor((t - FIRST_MONDAY) / WEEK_MS) * WEEK_MS + FIRST_MONDAY;

/**
 * The part of a line's time that counts: never before the line went out, never longer than the longest
 * focus, and never time already counted for this account (`until`: the end of the last time counted).
 * @param {{start: number, end: number, until?: number}} line
 * @returns {[number, number] | null} [from, to], or null when nothing is left to count
 */
export function creditSpan({ start, end, until = 0 }) {
  if (![start, end, until].every(Number.isFinite)) return null;
  const from = Math.max(start, until, end - LINE_MAX_MS);
  return end > from ? [from, end] : null;
}

/**
 * A span of time, split at the start of each week it crosses.
 * @param {number} from
 * @param {number} to
 * @returns {{week: number, ms: number}[]}
 */
export function splitByWeek(from, to) {
  const parts = [];
  for (let t = from; t < to; ) {
    const week = weekOf(t);
    const next = Math.min(to, week + WEEK_MS);
    parts.push({ week, ms: next - t });
    t = next;
  }
  return parts;
}

/** @param {number} ms @returns {string} "45 min", "3 h", "12 h 05 min" */
export function focusTime(ms) {
  const minutes = Math.floor(Math.max(0, ms) / 60_000);
  const h = Math.floor(minutes / 60),
    m = minutes % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${String(m).padStart(2, "0")} min` : `${h} h`;
}

/** @param {number} weeks @returns {string} what the champion medal says */
export const championText = (weeks) =>
  `Focused the most in the town in ${weeks === 1 ? "one week" : `${weeks} weeks`}, fishing by the water.`;
