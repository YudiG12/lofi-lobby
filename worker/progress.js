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

/**
 * Serialize per-account progress read-merge-write operations and retry failed
 * saves with exponential backoff, preserving pending snapshots across retries.
 */
export function createProgressSync({
  load,
  save,
  onSynced,
  maxRetries = 5,
  baseDelayMs = 1000,
  maxDelayMs = 30000,
  setTimer = (fn, ms) => {
    const t = setTimeout(fn, ms);
    t?.unref?.();
    return t;
  },
  clearTimer = (t) => clearTimeout(t),
}) {
  const queues = new Map();
  const pending = new Map();

  function enqueue(acct, fn) {
    const prev = queues.get(acct) || Promise.resolve();
    const run = prev.catch(() => {}).then(fn);
    const tail = run.finally(() => {
      if (queues.get(acct) === tail) queues.delete(acct);
    });
    queues.set(acct, tail);
    return run;
  }

  function sync(acct, incoming, attempt = 0) {
    return enqueue(acct, async () => {
      const prevPending = pending.get(acct);
      if (prevPending) {
        clearTimer(prevPending.timer);
        pending.delete(acct);
      }
      const snapshot = prevPending ? mergeProgress(prevPending.snapshot, incoming) : incoming;
      try {
        const current = await load(acct);
        const merged = mergeProgress(current, snapshot);
        await save(acct, merged);
        onSynced?.(acct, merged);
      } catch {
        if (attempt >= maxRetries) return;
        const latest = pending.get(acct);
        if (latest) {
          clearTimer(latest.timer);
          pending.delete(acct);
        }
        const combined = latest ? mergeProgress(latest.snapshot, snapshot) : snapshot;
        const delay = Math.min(maxDelayMs, baseDelayMs * 2 ** attempt);
        const timer = setTimer(() => sync(acct, combined, attempt + 1), delay);
        pending.set(acct, { snapshot: combined, timer });
      }
    });
  }

  return { sync, hasPending: (acct) => pending.has(acct) };
}
