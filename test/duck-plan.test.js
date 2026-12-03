// The duck on the island's pier (src/duck-plan.js): what it does comes only from the room's clock,
// so every player sees the same wait, bite and catch.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DUCK_CYCLE, BITE_MS, HOLD_MS, FRAMES, duckPhase, duckFrame } from "../src/duck-plan.js";

// a stand-in for the room's catHash: any non-negative integer per (a, b)
const hash = (a, b) => (Math.imul(a * 7919 + 1, b * 104729 + 17) >>> 0);

test("every cycle has a wait, one bite, then a catch or a miss, and a wait again", () => {
  for (let n = 0; n < 50; n++) {
    const seen = [];
    for (let t = n * DUCK_CYCLE; t < (n + 1) * DUCK_CYCLE; t += 100) {
      const { phase } = duckPhase(t, hash);
      if (seen.at(-1) !== phase) seen.push(phase);
    }
    assert.equal(seen[0], "wait");
    assert.equal(seen[1], "bite");
    assert.ok(["catch", "miss"].includes(seen[2]));
    assert.equal(seen[3], "wait");
    assert.equal(seen.length, 4);
  }
});

test("the bite and what comes of it last as long as planned", () => {
  let bite = 0,
    after = 0;
  for (let t = 0; t < DUCK_CYCLE; t += 10) {
    const { phase } = duckPhase(t, hash);
    if (phase === "bite") bite += 10;
    if (phase === "catch" || phase === "miss") after += 10;
  }
  assert.equal(bite, BITE_MS);
  assert.equal(after, HOLD_MS);
});

test("it catches more often than it misses, and both happen", () => {
  const ends = { catch: 0, miss: 0 };
  for (let n = 0; n < 300; n++) {
    for (let t = n * DUCK_CYCLE; t < (n + 1) * DUCK_CYCLE; t += 200) {
      const { phase } = duckPhase(t, hash);
      if (phase === "catch" || phase === "miss") { ends[phase]++; break; }
    }
  }
  assert.ok(ends.catch > ends.miss && ends.miss > 0, JSON.stringify(ends));
});

test("the same moment gives the same frame, and a frame is always one of the sprite's", () => {
  for (let t = 0; t < 3 * DUCK_CYCLE; t += 37) {
    const f = duckFrame(t, hash);
    assert.equal(f, duckFrame(t, hash));
    assert.ok(f >= 0 && f < FRAMES.length);
  }
});
