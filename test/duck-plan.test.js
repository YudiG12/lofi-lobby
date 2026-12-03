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

import { CATCH_PHRASES, MISS_PHRASES, RIVAL_PHRASES, NEAR_PHRASES, ICE_PHRASES, FROG_FROZEN_PHRASES, NIGHT_PHRASES, RAIN_PHRASES, YOUR_CATCH_PHRASES, duckShout, nearPhrases } from "../src/duck-plan.js";

test("it shouts once per catch or miss, the same line for everyone, from the right list", () => {
  for (let t = 0; t < 20 * DUCK_CYCLE; t += 250) {
    const s = duckShout(t, hash);
    const { phase } = duckPhase(t, hash);
    if (phase === "catch") assert.ok(CATCH_PHRASES.includes(s.text));
    else if (phase === "miss") assert.ok(MISS_PHRASES.includes(s.text));
    else assert.equal(s, null);
    if (s) assert.deepEqual(s, duckShout(t, hash));
  }
});

test("near you it teases a rival with a line out, and talks about the night, the rain and the ice", () => {
  assert.deepEqual(nearPhrases({ fishing: true, night: true }), RIVAL_PHRASES);
  assert.deepEqual(nearPhrases({}), NEAR_PHRASES);
  const all = nearPhrases({ night: true, raining: true, frozen: false });
  for (const p of [...NIGHT_PHRASES, ...RAIN_PHRASES]) assert.ok(all.includes(p));
  const ice = nearPhrases({ raining: true, frozen: true });
  assert.ok(ICE_PHRASES.every((p) => ice.includes(p)));
  assert.ok(FROG_FROZEN_PHRASES.every((p) => ice.includes(p))); // the frog is frozen on its rock then
  assert.ok(!FROG_FROZEN_PHRASES.some((p) => all.includes(p)));
  assert.ok(!RAIN_PHRASES.some((p) => ice.includes(p))); // no rain on the ice: it snows
});

test("every line is short enough for a bubble, and none repeats", () => {
  const all = [CATCH_PHRASES, MISS_PHRASES, NEAR_PHRASES, RIVAL_PHRASES, YOUR_CATCH_PHRASES, NIGHT_PHRASES, RAIN_PHRASES, ICE_PHRASES, FROG_FROZEN_PHRASES].flat();
  assert.equal(new Set(all).size, all.length);
  for (const p of all) assert.ok(p.length <= 80, p);
});
