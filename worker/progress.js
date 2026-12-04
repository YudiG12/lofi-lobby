// Validation and additive merging for per-account fishing and telescope progress.
// Shared by the Worker room (D1 sync) and unit tests; zero browser or Three.js dependencies.
import { SPECIES } from "../src/fish-species.js";
import { ALL_CATALOG } from "../src/telescope-data.js";

const VALID_FISH = new Set(SPECIES.map((s) => s.id));
const VALID_TELESCOPE = new Set(ALL_CATALOG.map((e) => e.id));
const MAX_COUNT = 99999;

/** Sanitize a fish-log map `{ [speciesId]: positiveInteger }`. */
export function sanitizeFishLog(raw) {
  const out = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const id of VALID_FISH) {
    const n = raw[id];
    if (Number.isInteger(n) && n > 0) out[id] = Math.min(MAX_COUNT, n);
  }
  return out;
}

/** Sanitize a telescope discovery payload `{ discovered: string[], wishes: number }`. */
export function sanitizeTelescope(raw) {
  const seen = new Set();
  if (Array.isArray(raw?.discovered)) {
    for (const id of raw.discovered) {
      if (typeof id === "string" && VALID_TELESCOPE.has(id)) seen.add(id);
    }
  }
  const w = raw?.wishes;
  const wishes = Number.isInteger(w) && w > 0 ? Math.min(MAX_COUNT, w) : 0;
  return { discovered: [...seen], wishes };
}

/** Merge two progress objects additively so neither device loses catches or discoveries. */
export function mergeProgress(server, client) {
  const sFish = sanitizeFishLog(server?.fishLog);
  const cFish = sanitizeFishLog(client?.fishLog);
  const fishLog = {};
  for (const id of VALID_FISH) {
    const n = Math.max(sFish[id] || 0, cFish[id] || 0);
    if (n > 0) fishLog[id] = n;
  }

  const sTele = sanitizeTelescope(server?.telescope);
  const cTele = sanitizeTelescope(client?.telescope);
  const discovered = [...new Set([...sTele.discovered, ...cTele.discovered])];
  const wishes = Math.max(sTele.wishes, cTele.wishes);
  return { fishLog, telescope: { discovered, wishes } };
}

/** True when `a` and `b` represent the exact same sanitized progress. */
export function progressEqual(a, b) {
  const af = sanitizeFishLog(a?.fishLog);
  const bf = sanitizeFishLog(b?.fishLog);
  for (const id of VALID_FISH) if ((af[id] || 0) !== (bf[id] || 0)) return false;

  const at = sanitizeTelescope(a?.telescope);
  const bt = sanitizeTelescope(b?.telescope);
  if (at.wishes !== bt.wishes || at.discovered.length !== bt.discovered.length) return false;
  const bSet = new Set(bt.discovered);
  return at.discovered.every((id) => bSet.has(id));
}
