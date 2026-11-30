import { test } from "node:test";
import assert from "node:assert/strict";
import { MOUNTS, MOUNT_COUNT, mountOf, nextMount } from "../src/mount-kinds.js";
import { MOUNT_COUNT as SERVER_COUNT, mountOf as serverMountOf } from "../worker/mounts.js";

test("the room and the game agree on how many mounts there are", () => {
  assert.equal(SERVER_COUNT, MOUNT_COUNT);
  assert.equal(MOUNTS[0], null); // 0 is on foot
});

test("every mount has a name, a speed, legs and a full palette", () => {
  const keys = ["light", "base", "dark", "leg", "legDark", "accent", "ear", "tip", "nose", "outline", "saddle", "saddleLight", "saddleTrim"];
  const ids = new Set();
  for (const m of MOUNTS.slice(1)) {
    assert.ok(m.name && m.id && !ids.has(m.id));
    ids.add(m.id);
    assert.ok(m.speed > 1 && m.speed <= 2, `${m.id}: faster than walking, not absurd`);
    assert.ok(Number.isInteger(m.legs) && m.legs >= 3 && m.legs <= 12);
    for (const k of keys) assert.match(m.pal[k], /^#[0-9a-f]{6}$/, `${m.id}.${k}`);
  }
});

test("mountOf keeps only known mounts, on both sides", () => {
  for (const f of [mountOf, serverMountOf]) {
    for (let k = 0; k < MOUNT_COUNT; k++) assert.equal(f(k), k);
    for (const bad of [-1, MOUNT_COUNT, 1.5, "1", null, undefined, {}, [1], NaN, Infinity]) assert.equal(f(bad), 0);
  }
});

test("V goes through every mount and back to on foot", () => {
  const seen = [];
  let k = 0;
  do seen.push((k = nextMount(k)));
  while (k !== 0 && seen.length < 20);
  assert.deepEqual(seen, [...Array(MOUNT_COUNT).keys()].slice(1).concat(0));
});
