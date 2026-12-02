import { test } from "node:test";
import assert from "node:assert/strict";
import {
  waiterAt, catAt, cafeLine, ORDER_SPOT, ORDER_NEAR, CAT_PET_NEAR, WAITER_Z, SPEAKERS, CAFE_PHRASES, CAFE_TALKS, ORDER_REPLIES, PET_PHRASES,
} from "../src/cafe-life.js";
import { COUNTER, TILL_X, createBlocker } from "../src/cafe-layout.js";

const blocked = createBlocker({ tree: () => true }); // with the Christmas tree up: the cat goes round it too
const T0 = 1_796_000_000_000; // some room time
const samples = (from, span, step) => Array.from({ length: Math.floor(span / step) }, (_, i) => from + i * step);
// the barista's stretch of the counter (src/cafe.js: machineX -8 to handX -2.6) and her depth (z)
const BARISTA = { maxX: -2.6, z: COUNTER.z - COUNTER.d / 2 - 0.45 };

test("the waiter keeps the till: behind the counter, at its right end, clear of the barista", () => {
  assert.ok(WAITER_Z < COUNTER.z - COUNTER.d / 2, "behind the counter");
  assert.notEqual(WAITER_Z, BARISTA.z, "never at her depth: one would flicker over the other");
  for (const t of samples(T0, 120_000, 250)) {
    const w = waiterAt(t);
    assert.equal(w.z, WAITER_Z);
    assert.ok(w.x < COUNTER.x + COUNTER.w / 2 - 0.4, `on the counter's length: x ${w.x}`);
    assert.ok(w.x - BARISTA.maxX >= 1.6, `clear of the barista: x ${w.x}`);
    assert.ok(Math.abs(w.x - TILL_X) < 2.2, "near the till, where you order");
    assert.ok(["stand", "walk", "wipe"].includes(w.pose), w.pose);
    assert.ok(["down", "up", "left", "right"].includes(w.dir), w.dir);
  }
});

test("the waiter walks, never jumps, and is the same for everyone", () => {
  let prev = waiterAt(T0);
  for (const t of samples(T0 + 50, 120_000, 50)) {
    const w = waiterAt(t);
    assert.ok(Math.abs(w.x - prev.x) < 0.25, `a jump at ${t}: ${prev.x} -> ${w.x}`);
    prev = w;
  }
  assert.deepEqual(waiterAt(T0 + 12_345), waiterAt(T0 + 12_345));
});

test("the cat roams the floor, never inside the furniture or the tree, and never jumps", () => {
  let prev = catAt(T0);
  const poses = new Set();
  for (const t of samples(T0 + 100, 600_000, 100)) {
    const c = catAt(t);
    poses.add(c.pose);
    assert.equal(blocked(c.x, c.z, 0.3), false, `the cat at ${c.x.toFixed(2)},${c.z.toFixed(2)}`);
    assert.ok(Math.hypot(c.x - prev.x, c.z - prev.z) < 0.2, "walks");
    prev = c;
  }
  assert.deepEqual([...poses].sort(), ["sit", "walk"]);
  assert.ok(CAT_PET_NEAR > 0);
});

test("ordering: a free spot in front of the till, within reach of it", () => {
  assert.equal(blocked(ORDER_SPOT.x, ORDER_SPOT.z, 0.72), false);
  assert.ok(ORDER_SPOT.z > COUNTER.z + COUNTER.d / 2, "in front of the counter");
  assert.equal(ORDER_SPOT.x, TILL_X);
  assert.ok(ORDER_NEAR > 1);
});

test("everyone hears the same lines at the same time; the barista and the waiter take turns", () => {
  const lines = samples(T0, 900_000, 500).map(cafeLine).filter(Boolean);
  const byKey = new Map(lines.map((l) => [l.key, l]));
  assert.ok(byKey.size >= 15, "a new line every minute or so");
  const said = [...byKey.values()];
  assert.deepEqual([...new Set(said.map((l) => l.who))].sort(), [...SPEAKERS].sort(), "both of them talk");
  // the lines one says alone: from the list, never the same twice in a row
  const alone = said.filter((l) => !/[ab]$/.test(l.key));
  for (const l of alone) assert.ok(CAFE_PHRASES.includes(l.text), l.text);
  for (let i = 1; i < alone.length; i++) assert.notEqual(alone[i].text, alone[i - 1].text, "never the same line twice in a row");
  // a word between the two: the answer comes from the other one, right after
  const asked = said.filter((l) => l.key.endsWith("a"));
  assert.ok(asked.length >= 3, "they talk to each other now and then");
  for (const a of asked) {
    const answer = byKey.get(a.key.replace(/a$/, "b"));
    assert.ok(answer, `an answer to ${a.text}`);
    assert.notEqual(answer.who, a.who);
    assert.ok(CAFE_TALKS.some(([say, reply]) => say === a.text && reply === answer.text));
  }
  assert.ok(samples(T0, 600_000, 1000).some((t) => cafeLine(t) === null), "quiet most of the time");
});

test("there is always something to say", () => {
  assert.equal(new Set(CAFE_PHRASES).size, CAFE_PHRASES.length);
  assert.ok(CAFE_PHRASES.length >= 20);
  assert.ok(CAFE_TALKS.length >= 5 && CAFE_TALKS.every((t) => t.length === 2 && t.every((s) => typeof s === "string" && s)));
  assert.equal(new Set(CAFE_TALKS.flat()).size, CAFE_TALKS.length * 2);
  assert.ok(ORDER_REPLIES.length >= 3 && PET_PHRASES.length >= 4);
});
