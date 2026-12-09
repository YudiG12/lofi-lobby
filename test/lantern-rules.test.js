import { test } from "node:test";
import assert from "node:assert/strict";
import { FADE_MS, LANTERN_MS, WISHES, flying, isWish, lanternAt, waterWay } from "../src/lantern-rules.js";
import { POND } from "../src/town-pond.js";
import { SCENES } from "../src/scenes.js";

const NOW = 1_000_000_000;

test("only a wish from the list", () => {
  assert.ok(WISHES.length >= 6);
  WISHES.forEach((_, i) => assert.ok(isWish(i)));
  for (const w of [-1, WISHES.length, 0.5, "0", null, undefined, [0], { valueOf: () => 0 }]) assert.equal(isWish(w), false, String(w));
});

test("the town's water is found from the shore, and not from the middle of the road", () => {
  const shore = { x: 0, z: POND.keep.z0 - 2 }; // the benches look at the water from here
  const w = waterWay("lobby", shore.x, shore.z);
  assert.ok(w && w.d < 4.5);
  assert.ok(w.dz > 0.9, "the water is south of the road");
  assert.equal(waterWay("lobby", 0, 0), null);
});

test("the Lago's water is found from its pier and its shore, not from the path", () => {
  assert.ok(waterWay("lago", -6, -2), "the pier");
  assert.equal(waterWay("lago", SCENES.lago.spawn.x, SCENES.lago.spawn.z), null);
});

test("no water anywhere else, and nothing from bad numbers", () => {
  assert.equal(waterWay("fazenda", 0, 0), null);
  assert.equal(waterWay("nowhere", 0, 0), null);
  assert.equal(waterWay("lobby", NaN, 30), null);
});

test("a lantern rises, goes out over the water, fades and is gone", () => {
  const l = { x: 0, z: 20, dx: 0, dz: 1, at: NOW };
  const start = lanternAt(l, NOW);
  const later = lanternAt(l, NOW + 60_000);
  assert.ok(start.y < later.y, "it rises");
  assert.ok(later.z > l.z + 5, "it goes out the way of the water");
  assert.ok(later.alpha === 1);
  assert.ok(lanternAt(l, NOW + LANTERN_MS - FADE_MS / 2).alpha < 0.6, "it fades");
  assert.equal(lanternAt(l, NOW + LANTERN_MS), null);
  assert.equal(lanternAt(l, NOW - 1), null);
});

test("lanterns let go from the same spot a moment apart spread out", () => {
  const spots = Array.from({ length: 6 }, (_, i) => lanternAt({ x: 0, z: 20, dx: 0, dz: 1, at: NOW + i * 7000 }, NOW + 120_000));
  let closest = Infinity;
  for (let i = 0; i < spots.length; i++) for (let j = i + 1; j < spots.length; j++) closest = Math.min(closest, Math.hypot(spots[i].x - spots[j].x, spots[i].z - spots[j].z));
  const xs = spots.map((p) => p.x);
  assert.ok(Math.max(...xs) - Math.min(...xs) > 4, "they fan out sideways");
  assert.ok(closest > 0.8, `no two on top of each other (closest ${closest.toFixed(2)})`);
});

test("everyone sees it in the same place at the same moment", () => {
  const l = { x: 3, z: 25, dx: 0.6, dz: 0.8, at: NOW };
  assert.deepEqual(lanternAt(l, NOW + 12_345), lanternAt({ ...l }, NOW + 12_345));
});

test("flying: only the ones still in the air", () => {
  const list = [{ at: NOW - LANTERN_MS - 1 }, { at: NOW - 1000 }, null, { at: NOW }];
  assert.equal(flying(list, NOW).length, 2);
  assert.deepEqual(flying("nope", NOW), []);
});
