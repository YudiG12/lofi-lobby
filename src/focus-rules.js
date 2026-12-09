// The week's focus (ADR 032): how long each account kept a fishing line out on the water, as the room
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
 * The part of a line's time that can count: never before the line went out, never longer than the longest focus.
 * @param {number} start when the line went out
 * @param {number} end when the fish came in
 * @returns {[number, number] | null} [from, to], or null when there is nothing to count
 */
export function lineSpan(start, end) {
  if (![start, end].every(Number.isFinite)) return null;
  const from = Math.max(start, end - LINE_MAX_MS);
  return end > from ? [from, end] : null;
}

/**
 * The pieces of `span` not yet counted for an account, so two browsers fishing at once count that time once.
 * @param {[number, number]} span
 * @param {[number, number][]} counted the account's spans already counted, in order and apart
 * @returns {[number, number][]}
 */
export function uncounted([from, to], counted) {
  const pieces = [];
  let t = from;
  for (const [a, b] of counted) {
    if (b <= t || a >= to) continue;
    if (a > t) pieces.push([t, a]);
    t = Math.max(t, b);
  }
  if (t < to) pieces.push([t, to]);
  return pieces;
}

/**
 * The spans counted after adding `span`: merged, in order, and only those a later line could still overlap.
 * @param {[number, number][]} counted
 * @param {[number, number]} span
 * @returns {[number, number][]}
 */
export function withCounted(counted, span) {
  const merged = [];
  for (const [a, b] of [...counted, span].sort((x, y) => x[0] - y[0])) {
    const lastSpan = merged.at(-1);
    if (lastSpan && a <= lastSpan[1]) lastSpan[1] = Math.max(lastSpan[1], b);
    else merged.push([a, b]);
  }
  return merged.filter(([, b]) => b > span[1] - LINE_MAX_MS);
}

/**
 * The first week a line could still add time to. A week is over for the medal and for last week's
 * first place only once the longest line out across its end has been pulled in.
 * @param {number} now
 * @returns {number}
 */
export const openWeek = (now) => weekOf(now - LINE_MAX_MS);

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

/**
 * How long until the week's focus starts over: "ends in 3 days", "ends in 5 h", "ends in 40 min".
 * @param {number} ends when the week starts over
 * @param {number} [now]
 * @returns {string}
 */
export function endsIn(ends, now = Date.now()) {
  const left = Math.max(0, ends - now);
  const days = Math.floor(left / DAY_MS),
    hours = Math.floor(left / 3_600_000);
  if (days) return `ends in ${days} ${days === 1 ? "day" : "days"}`;
  if (hours) return `ends in ${hours} h`;
  return `ends in ${Math.max(1, Math.ceil(left / 60_000))} min`;
}

/** @param {number} weeks @returns {string} what the champion medal says */
export const championText = (weeks) =>
  `Focused the most in the town in ${weeks === 1 ? "one week" : `${weeks} weeks`}, fishing by the water.`;
