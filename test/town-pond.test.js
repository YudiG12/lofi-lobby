import { test } from "node:test";
import assert from "node:assert/strict";
import { POND, SOUTH, TILE, pondPlan, pathTile } from "../src/town-pond.js";
import { CAROUSEL } from "../src/carousel.js";
import { WHEEL } from "../src/ferris-wheel.js";
import { COASTER } from "../src/roller-coaster.js";

// the model's grid: tiles TILE wide, one centred at (TILE / 2, 0)
const plan = pondPlan({ x0: 0, z0: -TILE / 2, size: TILE });

test("the new pond covers the old one, so no hole of the old pond is left", () => {
  const k = POND.keep;
  for (let x = k.x0 + 0.5; x < k.x1; x += 1) for (let z = k.z0 + 0.5; z < k.z1; z += 1) assert.ok(plan.inside(x, z), `${x},${z}`);
});

test("the pond is bigger than before, with an island nobody reaches and open water around it", () => {
  assert.ok(plan.water.size > 120);
  assert.ok(plan.island.size > 0);
  assert.ok(plan.inside(POND.island.x, POND.island.z) && !plan.wet(POND.island.x, POND.island.z));
  for (const k of plan.island) {
    const [i, j] = k.split(",").map(Number);
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) assert.ok(plan.island.has(plan.key(i + a, j + b)) || plan.water.has(plan.key(i + a, j + b)));
  }
  assert.ok(plan.deep.length > 40); // fish jump from there
});

test("the road and the benches in front of the pond stay dry", () => {
  for (const [x, z] of [[-4, 23], [4, 23], [-10.5, 24], [10.5, 24], [0, 20]]) assert.equal(plan.inside(x, z), false, `${x},${z}`);
});

test("the rides stand on the fair's terrace, off the water and inside the town", () => {
  const spots = [[CAROUSEL.x, CAROUSEL.z, CAROUSEL.base], [WHEEL.x, WHEEL.z, WHEEL.west], [(COASTER.station.x0 + COASTER.station.x1) / 2, COASTER.station.z0, 6]];
  for (const [x, z, r] of spots) {
    assert.ok(z - r > plan.box.z1, `${x},${z} below the pond`);
    assert.ok(z + r < SOUTH.z1, `${x},${z} inside the town`);
    for (let a = 0; a < 16; a++) assert.equal(plan.inside(x + Math.cos(a) * r, z + Math.sin(a) * r), false);
  }
  assert.ok(COASTER.exitZ < COASTER.station.z0);
});

test("the distance to the water is 0 on it and grows away from it", () => {
  const [x, z] = plan.center(...plan.deep[0].split(",").map(Number));
  assert.equal(plan.distance(x, z), 0);
  const near = plan.nearest(-30, 45);
  assert.ok(near.d > 0 && plan.wet(near.x + 0.01, near.z));
  assert.ok(plan.distance(0, 80) > plan.distance(0, 62));
});

test("the sand walk is only south of the pond", () => {
  for (const k of plan.water) assert.equal(pathTile(...plan.center(...k.split(",").map(Number))), false);
});

test("there is a wide way to walk down each side of the pond, from the road to the fair", () => {
  for (const side of [-1, 1])
    for (let z = 20; z <= 64; z += 0.5) {
      // at least 5 units of dry ground between the water and the pines' rows (x = ±27)
      let dry = 0;
      for (let x = 12; x <= 26; x += 0.5) if (!plan.inside(side * x, z)) dry += 0.5;
      assert.ok(dry >= 5, `side ${side} z ${z}: ${dry}`);
      assert.ok(pathTile(side * 22, z) || z >= 62.5, `sand at ${side * 22},${z}`);
    }
});
