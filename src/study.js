// Study tables at the café: the two people at a table share one focus timer. Either of them picks the
// minutes (the same choices as the fishing timer), whoever sits down later joins the time already
// running, and when it is up the table gets a short break, the moment to talk. The room keeps the
// cycle on each sitter ({ at, min }, the room's clock) and everyone works out the phase from it.
// No three.js here: the worker and the tests import it.

export const STUDY_MINUTES = [15, 25, 50];
export const BREAK_MS = 5 * 60_000;

// a café seat's table (src/cafe-layout.js: seat id = table * 2 + side)
export const tableOf = (seat) => (Number.isInteger(seat) && seat >= 0 ? seat >> 1 : -1);

// what the room keeps for one cycle, or null for anything else (a stop, or minutes nobody can pick)
export function studyCycle(min, at) {
  return STUDY_MINUTES.includes(min) && Number.isSafeInteger(at) ? { at, min } : null;
}

/**
 * Where a table's cycle is at `now`.
 * @param {{at: number, min: number} | null} cycle
 * @returns {{phase: "focus" | "break", left: number} | null} null: no cycle, or it is over
 */
export function studyPhase(cycle, now) {
  if (!cycle) return null;
  const focusEnd = cycle.at + cycle.min * 60_000;
  if (now < cycle.at) return null;
  if (now < focusEnd) return { phase: "focus", left: focusEnd - now };
  if (now < focusEnd + BREAK_MS) return { phase: "break", left: focusEnd + BREAK_MS - now };
  return null;
}

// mm:ss
export const studyClock = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};
