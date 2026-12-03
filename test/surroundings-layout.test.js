import { test } from "node:test";
import assert from "node:assert/strict";
import { REACH, FLAT, FOREST, EDGE_GAP, SOUTH_GAP, noise, distanceOut, heightAt, shadeAt, landGrid, forestSpots } from "../src/surroundings-layout.js";
import { TILE } from "../src/town-pond.js";

// the town's ground as it is once loaded: 26 tiles across, from the top of the model down to the fair
const g = { x0: -13 * TILE, x1: 13 * TILE, z0: -50, z1: 96.15, y: 1.282 };
const land = landGrid(g);
const spots = forestSpots(g, land);
const near = (a, b) => Math.abs(a - b) < 1e-4;

test("the noise stays in 0..1 and is the same every time", () => {
  for (let i = 0; i < 500; i++) {
    const x = i * 1.37 - 300, z = i * -0.91 + 120;
    const n = noise(x, z);
    assert.ok(n >= 0 && n <= 1, `${n} at ${x}, ${z}`);
    assert.equal(noise(x, z), n);
  }
});

test("the land meets the town's grass exactly at its edge, and on a level meadow just past it", () => {
  // where they meet: exactly the grass's height (any step there would show as a seam)
  for (let x = g.x0; x <= g.x1; x += TILE)
    for (const z of [g.z0, g.z1]) assert.ok(near(land.surfaceAt(x, z), g.y), `drawn land off the grass at ${x}, ${z}`);
  for (let z = g.z0; z <= g.z1; z += TILE) {
    for (const x of [g.x0, g.x1]) assert.ok(near(land.surfaceAt(x, z), g.y), `drawn land off the grass at ${x}, ${z}`);
    assert.equal(shadeAt(g.x0, z, g), 1); // the same colour as the town's grass where they meet
  }
  // the meadow: level in the hills' formula, and within a hair of it as drawn (its grid starts to widen)
  for (let x = g.x0; x <= g.x1; x += 1.3)
    for (const z of [g.z0 - FLAT, g.z1 + FLAT]) {
      assert.equal(heightAt(x, z, g), g.y);
      assert.ok(Math.abs(land.surfaceAt(x, z) - g.y) < 0.1, `meadow not level at ${x}, ${z}`);
    }
});

test("the grid has lines on the town's edges and leaves exactly the town's ground open", () => {
  for (const v of [g.x0, g.x1]) assert.ok(land.xs.includes(v));
  for (const v of [g.z0, g.z1]) assert.ok(land.zs.includes(v));
  let open = 0;
  for (let j = 0; j < land.zs.length - 1; j++)
    for (let i = 0; i < land.xs.length - 1; i++)
      if (land.inTown(i, j)) open += (land.xs[i + 1] - land.xs[i]) * (land.zs[j + 1] - land.zs[j]);
  assert.ok(near(open, (g.x1 - g.x0) * (g.z1 - g.z0)));
  assert.ok(land.xs[0] <= g.x0 - REACH + 1e-6 && land.zs.at(-1) >= g.z1 + REACH - 1e-6);
});

test("the land is light: a few thousand triangles for all of it, with the ways' edges too", () => {
  const ways = [{ side: "west", at: g.x0, z0: 14, z1: 22 }, { side: "north", at: g.z0, x0: -4, x1: 4 }];
  for (const l of [land, landGrid({ ...g, ways })]) {
    let squares = 0;
    for (let j = 0; j < l.zs.length - 1; j++) for (let i = 0; i < l.xs.length - 1; i++) if (!l.inTown(i, j)) squares++;
    assert.ok(squares * 2 < 4000, `${squares * 2} triangles`);
  }
});

test("farther out the land rises into hills, never dips under the town's grass", () => {
  let highest = 0;
  for (let x = g.x0 - REACH; x <= g.x1 + REACH; x += 3)
    for (let z = g.z0 - REACH; z <= g.z1 + REACH; z += 3) {
      const h = heightAt(x, z, g);
      assert.ok(h >= g.y, `${h} at ${x}, ${z}`);
      highest = Math.max(highest, h - g.y);
    }
  assert.ok(highest > 10, `hills only ${highest} high`);
});

test("to the south, the camera's side, the hills stay low", () => {
  const north = [], south = [];
  for (let x = g.x0; x <= g.x1; x += 2) {
    north.push(heightAt(x, g.z0 - 40, g));
    south.push(heightAt(x, g.z1 + 40, g));
  }
  assert.ok(Math.max(...south) < Math.max(...north) * 0.6);
});

test("no pine stands on the town's ground, by its border rows or close in front of the camera", () => {
  assert.ok(spots.length > 300, `only ${spots.length} pines`);
  for (const p of spots) {
    const d = distanceOut(p.x, p.z, g);
    assert.ok(d >= EDGE_GAP && d <= FOREST, `pine at ${p.x}, ${p.z}`);
    if (p.z > g.z1) assert.ok(p.z - g.z1 >= SOUTH_GAP, `pine at ${p.x}, ${p.z} hides the fair`);
  }
});

test("every pine has its foot in the land as drawn, even on a slope", () => {
  for (const p of spots)
    for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) assert.ok(p.y < land.surfaceAt(p.x + a, p.z + b));
});

test("the forest is the same for every player", () => {
  assert.deepEqual(forestSpots(g, land), spots);
});

test("the road to the farm goes on west into the land: level, and no pine on it", () => {
  const w = { ...g, ways: [{ side: "west", at: g.x0, z0: 14, z1: 22 }] };
  for (const d of [6, 15, 30, 60]) {
    assert.equal(heightAt(g.x0 - d, 18, w), g.y, `${d} out on the road`);
    assert.ok(heightAt(g.x0 - d, 18, w) <= heightAt(g.x0 - d, 18 + 20, w) + 1e-9);
  }
  const wland = landGrid(w);
  // level as drawn too, right out to its edges
  for (const d of [6, 15, 30, 60]) for (const z of [14, 18, 22]) assert.ok(near(wland.surfaceAt(g.x0 - d, z), g.y), `drawn road not level ${d} out at z ${z}`);
  for (const p of forestSpots(w, wland)) assert.ok(!(p.x < g.x0 && p.z > 14 - 1 && p.z < 22 + 1), `a pine on the road at ${p.x}, ${p.z}`);
  // elsewhere the forest is as it was
  assert.ok(forestSpots(w, wland).length > spots.length * 0.9);
});

test("the path up to the Lago goes on north into the land: level, and no pine on it", () => {
  const w = { ...g, ways: [{ side: "north", at: g.z0, x0: -4, x1: 4 }] };
  for (const d of [6, 15, 30]) assert.equal(heightAt(0, g.z0 - d, w), g.y, `${d} out on the path`);
  const wland = landGrid(w);
  for (const d of [6, 15, 30, 60]) for (const x of [-4, 0, 4]) assert.ok(near(wland.surfaceAt(x, g.z0 - d), g.y), `drawn path not level ${d} out at x ${x}`);
  for (const p of forestSpots(w, wland)) assert.ok(!(p.z < g.z0 && Math.abs(p.x) < 4 + 1), `a pine on the path at ${p.x}, ${p.z}`);
});
