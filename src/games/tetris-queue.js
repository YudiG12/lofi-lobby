// Client-side persistent retry queue for cabin Tetris score submissions.
// Binds each submission to its originating identity, pauses outside the cabin or before auth
// confirmation, and always honors server backoff deadlines on retries.

const STORAGE_KEY = "cabin-tetris-pending";
const SUBMISSION_ID_RE = /^[a-f0-9]{32}$/i;

/**
 * Create a persistent identity-scoped submission retry queue for Tetris scores.
 */
export function createTetrisSubmissionQueue({
  storage = typeof localStorage !== "undefined" ? localStorage : null,
  send,
  getRoom = () => "cabana",
  getIdentity = () => "local",
  getSubmitIdentity = getIdentity,
  now = () => performance.now(),
  setTimer = (fn, ms) => setTimeout(fn, ms),
  clearTimer = (id) => clearTimeout(id),
  onStatusChange = () => {},
} = {}) {
  const load = () => {
    const map = new Map();
    try {
      const rows = JSON.parse(storage?.getItem?.(STORAGE_KEY) || "[]");
      if (!Array.isArray(rows)) return map;
      for (const row of rows.slice(-10)) {
        if (!SUBMISSION_ID_RE.test(row?.submissionId || "") || !row.payload || typeof row.payload !== "object") continue;
        const identity = typeof row.payload.identity === "string" ? row.payload.identity.trim() : "";
        if (!identity || identity.length > 96) continue;
        map.set(row.submissionId, {
          score: row.payload.score,
          lines: row.payload.lines,
          level: row.payload.level,
          durationMs: row.payload.durationMs,
          identity,
          retryAt: 0,
          timer: 0,
        });
      }
    } catch {}
    return map;
  };

  const pending = load();

  const save = () => {
    try {
      const rows = [...pending].slice(-10).map(([submissionId, payload]) => ({
        submissionId,
        payload: {
          score: payload.score,
          lines: payload.lines,
          level: payload.level,
          durationMs: payload.durationMs,
          identity: payload.identity,
        },
      }));
      storage?.setItem?.(STORAGE_KEY, JSON.stringify(rows));
    } catch {}
  };

  const clearTimers = () => {
    for (const payload of pending.values()) {
      clearTimer(payload.timer);
      payload.timer = 0;
    }
  };

  const armTimer = (payload, currentNow) => {
    clearTimer(payload.timer);
    const delay = Math.max(50, Math.ceil((payload.retryAt || currentNow) - currentNow));
    payload.timer = setTimer(() => {
      payload.timer = 0;
      flush(now(), false);
    }, delay);
  };

  const flush = (currentNow = now(), force = false) => {
    if (getRoom() !== "cabana") {
      clearTimers();
      return;
    }
    const confirmedIdentity = getIdentity();
    if (!confirmedIdentity) {
      clearTimers();
      for (const submissionId of pending.keys()) onStatusChange(submissionId, "WAITING FOR AUTH…");
      return;
    }
    for (const [submissionId, payload] of pending) {
      if (payload.identity !== confirmedIdentity) {
        clearTimer(payload.timer);
        payload.timer = 0;
        onStatusChange(submissionId, "SWITCH ACCOUNT TO SAVE");
        continue;
      }
      if (!force && currentNow < (payload.retryAt || 0)) {
        if (!payload.timer) armTimer(payload, currentNow);
        continue;
      }
      clearTimer(payload.timer);
      const sent = send({
        t: "tetris-score",
        submissionId,
        score: payload.score,
        lines: payload.lines,
        level: payload.level,
        durationMs: payload.durationMs,
      });
      if (!sent) {
        payload.timer = 0;
        payload.retryAt = 0;
        onStatusChange(submissionId, "WAITING FOR CONNECTION…");
        continue;
      }
      payload.retryAt = currentNow + 5_000;
      armTimer(payload, currentNow);
      onStatusChange(submissionId, "SAVING…");
    }
  };

  const enqueue = (submissionId, run, preferredIdentity = "") => {
    if (!SUBMISSION_ID_RE.test(submissionId || "")) return false;
    const identity = preferredIdentity || getSubmitIdentity();
    if (!identity) {
      onStatusChange(submissionId, "LOGIN PENDING — CANNOT SAVE");
      return false;
    }
    pending.set(submissionId, {
      score: run.score,
      lines: run.lines,
      level: run.level,
      durationMs: Math.round(run.durationMs),
      identity,
      retryAt: 0,
      timer: 0,
    });
    save();
    flush(now(), true);
    return true;
  };

  const handleResult = (m) => {
    const entry = pending.get(m?.submissionId);
    if (!entry) return { handled: false };
    if (m.status === "retry" || (m.status === "rejected" && m.reason === "wrong-room")) {
      clearTimer(entry.timer);
      entry.timer = 0;
      if (m.status === "retry") {
        const retryDelay = Math.max(500, Number(m.retryAfterMs) || 1_000);
        const currentNow = now();
        entry.retryAt = currentNow + retryDelay;
        if (getRoom() === "cabana" && getIdentity() === entry.identity) {
          armTimer(entry, currentNow);
        }
        onStatusChange(m.submissionId, "RETRYING…");
      } else {
        onStatusChange(m.submissionId, "ENTER CABIN TO SAVE");
      }
      return { handled: true, terminal: false };
    }
    if (["ranked", "not-ranked", "rejected"].includes(m.status)) {
      clearTimer(entry.timer);
      pending.delete(m.submissionId);
      save();
      const rank = m.status === "ranked" && Number.isInteger(m.rank) ? m.rank : 0;
      const statusText = m.status === "ranked" ? `NEW #${m.rank}!` : m.status === "not-ranked" ? "OUTSIDE TOP 10" : "SCORE REJECTED";
      onStatusChange(m.submissionId, statusText, rank);
      return { handled: true, terminal: true, status: m.status, rank };
    }
    return { handled: false };
  };

  return {
    enqueue,
    flush,
    handleResult,
    clearTimers,
    has: (submissionId) => pending.has(submissionId),
    get: (submissionId) => pending.get(submissionId),
    size: () => pending.size,
  };
}
