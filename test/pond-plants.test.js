// The reeds and tufts by the pond (src/pond-plants.js): a few clumps at the corners of the stone
// edge, the reeds in the water and the tufts on the land, never on the duck's line or the pads.
import { test } from "node:test";
import assert from "node:assert/strict";
import { pondPlan, TOWN_GRID } from "../src/town-pond.js";
import { plantSpots } from "../src/pond-plants.js";

const plan = pondPlan(TOWN_GRID);
const isWater = (x, z) => plan.water.has(plan.key(...plan.cell(x, z)));

test("reeds stand in the water and tufts on the land, in pairs", () => {
  const spots = plantSpots(plan);
  assert.ok(spots.length >= 6);
  for (let i = 0; i < spots.length; i += 2) {
    assert.equal(spots[i].kind, "reeds");
    assert.equal(spots[i + 1].kind, "tuft");
    assert.ok(isWater(spots[i].x, spots[i].z), `reeds at ${spots[i].x}, ${spots[i].z}`);
    assert.ok(!isWater(spots[i + 1].x, spots[i + 1].z), `tuft at ${spots[i + 1].x}, ${spots[i + 1].z}`);
  }
});

test("a few clumps, apart from each other, and none where it must stay clear", () => {
  const avoid = [{ x: -5, z: 45, r: 4 }, { x: 10, z: 45, r: 3 }];
  const reeds = plantSpots(plan, avoid).filter((s) => s.kind === "reeds");
  assert.ok(reeds.length <= 8);
  for (const r of reeds) {
    for (const a of avoid) assert.ok(Math.hypot(r.x - a.x, r.z - a.z) >= a.r);
    for (const o of reeds) if (o !== r) assert.ok(Math.hypot(r.x - o.x, r.z - o.z) >= 7);
    assert.ok(r.v >= 0 && r.v < 3);
  }
});

test("the same pond gives the same plants", () => {
  assert.deepEqual(plantSpots(plan), plantSpots(plan));
});
