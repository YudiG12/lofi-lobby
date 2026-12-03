// The duck fishing off the island's pier: what it is doing at a moment comes only from the room's
// clock (main.js passes roomNow()) and the room's shared hash, so everyone sees the same bite and
// the same catch, with no message. No three.js here, so the tests read the same plan the game uses.

export const DUCK_CYCLE = 45000; // a cast, a wait, a bite and what comes of it
export const BITE_MS = 2400; // the bobber dips and the rod bends
export const HOLD_MS = 3600; // the fish held up (let go after), or the empty hook looked at
const WAIT_MIN = 16000,
  WAIT_SPREAD = 20000; // the bite comes somewhere in here, a different moment every cycle
const BOB_MS = 900; // the bobber rocks on the water
const BLINK_EVERY = 4200,
  BLINK_MS = 160;

// frames of the sprite, in order (main.js and the art in src/duck.js share them)
export const FRAMES = ["wait", "waitLow", "blink", "biteDown", "biteUp", "catch", "miss"];

/**
 * @param {number} t the room's clock (ms)
 * @param {(a: number, b: number) => number} hash the room's shared hash (catHash): a non-negative integer
 * @returns {{ phase: "wait" | "bite" | "catch" | "miss", k: number }} k: ms since the phase began
 */
export function duckPhase(t, hash) {
  const n = Math.floor(t / DUCK_CYCLE),
    k = t - n * DUCK_CYCLE;
  const biteAt = WAIT_MIN + (hash(11, n) % WAIT_SPREAD);
  if (k < biteAt) return { phase: "wait", k };
  if (k < biteAt + BITE_MS) return { phase: "bite", k: k - biteAt };
  if (k < biteAt + BITE_MS + HOLD_MS) return { phase: hash(12, n) % 3 ? "catch" : "miss", k: k - biteAt - BITE_MS }; // one in three gets away
  return { phase: "wait", k: k - biteAt - BITE_MS - HOLD_MS }; // cast again
}

/**
 * The frame to show at a moment.
 * @param {number} t the room's clock (ms)
 * @param {(a: number, b: number) => number} hash
 * @returns {number} index into FRAMES
 */
export function duckFrame(t, hash) {
  const { phase, k } = duckPhase(t, hash);
  if (phase === "bite") return FRAMES.indexOf(Math.floor(k / 300) % 2 ? "biteUp" : "biteDown");
  if (phase !== "wait") return FRAMES.indexOf(phase);
  if (t % BLINK_EVERY < BLINK_MS) return FRAMES.indexOf("blink");
  return FRAMES.indexOf(Math.floor(t / BOB_MS) % 2 ? "waitLow" : "wait");
}
