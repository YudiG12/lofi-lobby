// Shared Tetris casual, unverified Global Top-10 validation & merge logic.
// Imported by both the Cloudflare Durable Object (worker/index.js) and unit tests.

export const TETRIS_TOP_LIMIT = 10;
export const TETRIS_MAX_LINES = 2_000;
// Covers the existing plausibility ceiling at the maximum supported lines and level.
export const TETRIS_MAX_SCORE = (TETRIS_MAX_LINES + 1) * 1400 * 99 + 800;
export const TETRIS_MIN_DURATION_MS = 2_000;

/**
 * Validate a submitted Tetris game result with light anti-cheat coherence bounds.
 * @returns {{ score: number, lines: number, level: number, durationMs: number } | null}
 */
export function validateTetrisRun(m) {
  if (!m || typeof m !== "object") return null;
  const { score, lines, level, durationMs } = m;
  if (
    !Number.isSafeInteger(score) ||
    !Number.isSafeInteger(lines) ||
    !Number.isSafeInteger(level) ||
    !Number.isFinite(durationMs)
  ) {
    return null;
  }
  if (score <= 0 || score > TETRIS_MAX_SCORE) return null;
  if (lines < 0 || lines > TETRIS_MAX_LINES) return null;
  if (level < 1 || level > 99) return null;
  if (durationMs < TETRIS_MIN_DURATION_MS || durationMs > 24 * 60 * 60 * 1000) return null;
  // Level must match lines cleared (level = 1 + floor(lines / 10))
  const expectedLevel = Math.min(99, 1 + Math.floor(lines / 10));
  if (level !== expectedLevel) return null;
  // Cap line clear velocity (even world-record sprint stays well below 4 lines/sec)
  const maxLinesForTime = Math.ceil(durationMs / 250) + 4;
  if (lines > maxLinesForTime) return null;
  // Upper-bound score plausibility relative to lines cleared + reasonable soft/hard-drop bonus
  const maxPlausible = (lines + 1) * 1400 * level + 800;
  if (score > maxPlausible) return null;
  return { score, lines, level, durationMs: Math.round(durationMs) };
}

/**
 * Merge a player's validated run into the Top-10 global leaderboard.
 * Deduplicates by case-insensitive display name so each name holds at most one slot.
 * @param {Array<{ name: string, color: string, score: number, lines: number, level: number, at: number }>} current
 * @param {{ name: string, color?: string, score: number, lines: number, level: number, at?: number }} entry
 * @returns {{ top: Array, changed: boolean, rank: number }} `rank` is 1..10 if placed in Top 10, else 0
 */
export function mergeTetrisTop(current, entry) {
  const list = Array.isArray(current) ? current.map((e) => ({ ...e })) : [];
  const cleanName = String(entry.name || "trainer").trim().slice(0, 16) || "trainer";
  const key = cleanName.toLowerCase();
  const nextEntry = {
    name: cleanName,
    color: typeof entry.color === "string" ? entry.color.slice(0, 16) : "",
    score: entry.score,
    lines: entry.lines,
    level: entry.level,
    at: Number.isFinite(entry.at) ? entry.at : Date.now(),
  };

  const existingIdx = list.findIndex((e) => String(e.name || "").trim().toLowerCase() === key);
  let changed = false;
  if (existingIdx >= 0) {
    if (nextEntry.score > list[existingIdx].score) {
      list[existingIdx] = nextEntry;
      changed = true;
    } else if (nextEntry.color && list[existingIdx].color !== nextEntry.color) {
      list[existingIdx].color = nextEntry.color;
      changed = true;
    }
  } else {
    list.push(nextEntry);
    changed = true;
  }

  list.sort((a, b) => b.score - a.score || a.at - b.at);
  const top = list.slice(0, TETRIS_TOP_LIMIT);
  const rankIdx = top.findIndex((e) => String(e.name || "").trim().toLowerCase() === key);
  const rank = rankIdx >= 0 ? rankIdx + 1 : 0;
  // If pushed entry fell outside Top 10, nothing changed in the stored Top 10
  if (existingIdx < 0 && rank === 0) changed = false;
  return { top, changed, rank };
}
