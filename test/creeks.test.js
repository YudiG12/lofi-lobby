import { test } from "node:test";
import assert from "node:assert/strict";
import { CREEKS, CREEK_LINES, BANK, BRIDGE, PIER, nearestCreek, inCreek, creekCut, openCreek, nearestOpenCreek, creekCastTarget, creekCells, creekOpenings, creekStoneSpots, stoneFree } from "../src/creeks.js";
import { TILE, TOWN_GRID, WALK, pondPlan, pathTile, walkable } from "../src/town-pond.js";
import { EDGE } from "../src/town-edge-layout.js";
const FISH_NEAR = 2.4; // src/fishing.js (it loads its CSS, so the tests can't import it)
import { heightAt, forestSpots, landGrid, MOUNTAINS, VALLEY } from "../src/surroundings-layout.js";

const pond = pondPlan(TOWN_GRID);
const ground = { x0: -13 * TILE, x1: 13 * TILE, z0: -50, z1: 96.15, y: 1.282 };
const lineOf = (name) => CREEK_LINES.find((l) => l.name === name).pts;

test("each creek starts in the pond and goes out through the town's edge: the one in to the northeast, the one out to the southwest", () => {
  for (const name of ["in", "out"]) {
    const [x, z] = CREEKS[name][0];
    assert.ok(pond.inside(x, z), `${name} starts in the pond`);
    const end = lineOf(name).at(-1);
    assert.ok(Math.abs(end.x) > 60, `${name} goes far out`);
  }
  const into = lineOf("in"), out = lineOf("out");
  assert.ok(into.at(-1).x > 60 && into.at(-1).z < -60); // northeast
  assert.ok(out.at(-1).x < -60 && out.at(-1).z > 80); // southwest
  // the one in leaves at the pond's top right, the one out at its bottom left
  assert.ok(CREEKS.in[0][0] > 0 && CREEKS.in[0][1] < 40);
  assert.ok(CREEKS.out[0][0] < 0 && CREEKS.out[0][1] > 50);
});

test("a creek is a creek, not a ditch: 2.5 to 6 wide, its width coming and going", () => {
  for (const { pts } of CREEK_LINES) {
    const hw = pts.map((p) => p.hw);
    assert.ok(Math.min(...hw) > 1.2 && Math.max(...hw) < 3, `${Math.min(...hw)}..${Math.max(...hw)}`);
    assert.ok(Math.max(...hw) - Math.min(...hw) > 1);
  }
});

test("the banks slope: the ground is cut all the way down in the water and not at all past the bank", () => {
  for (const { pts } of CREEK_LINES)
    for (const p of pts.filter((_, k) => k % 7 === 0)) {
      assert.equal(creekCut(p.x, p.z), 1);
      assert.equal(creekCut(p.x + p.nx * (p.hw + BANK + 0.6), p.z + p.nz * (p.hw + BANK + 0.6)) < 0.05, true);
    }
});

test("the newsstand keeps room in front to be read, and the bench by the creek's mouth stays dry", () => {
  // the newsstand (16, 26.8): read from in front of its counter (z ~28.6), a trainer 0.9 wide
  for (let x = 14; x <= 18; x += 0.5) assert.ok(!inCreek(x, 28.6 + 0.9), `${x}`);
  // the bench at (15.3, 37.4), 3 long along z
  for (let z = 35.9; z <= 38.9; z += 0.25) assert.equal(creekCut(15.3, z), 0, `${z}`);
});

test("the bridge and the pier cover the creeks wherever their ways cross them", () => {
  const cover = (box) => {
    for (const x of [box.x0 + 0.9, (box.x0 + box.x1) / 2, box.x1 - 0.9])
      for (let z = box.z0 - 6; z <= box.z1 + 6; z += 0.1)
        if (creekCut(x, z) > 0.02) assert.ok(z > box.z0 && z < box.z1, `cut at ${x}, ${z.toFixed(1)} past ${box.z0}..${box.z1}`);
  };
  cover(BRIDGE);
  cover(PIER);
  // and they stand on the ways
  assert.ok(pathTile((BRIDGE.x0 + BRIDGE.x1) / 2, BRIDGE.z0 - 1) && pathTile((BRIDGE.x0 + BRIDGE.x1) / 2, BRIDGE.z1 + 1));
  assert.ok(pathTile((PIER.x0 + PIER.x1) / 2, PIER.z0 - PIER.ramp - 0.5) && pathTile((PIER.x0 + PIER.x1) / 2, PIER.z1 + PIER.ramp + 0.5));
});

test("under the bridge and the pier the water isn't open; from their sides you can fish it", () => {
  assert.ok(inCreek((PIER.x0 + PIER.x1) / 2, 57.2) && !openCreek((PIER.x0 + PIER.x1) / 2, 57.2));
  // standing at the pier's rails (a trainer stops ~1 inside them), the open creek is within reach
  for (const x of [PIER.x0 + 1.3, PIER.x1 - 1.3]) assert.ok(nearestOpenCreek(x, 57, FISH_NEAR), `from ${x}`);
  assert.ok(nearestOpenCreek(BRIDGE.x1 - 1, 30, FISH_NEAR));
  // and not from the middle of the town
  assert.equal(nearestOpenCreek(0, 0, FISH_NEAR), null);
});

test("the creeks cut only the town's ground, never the pond's tiles, and go through the edge where it opens", () => {
  const cells = creekCells(TOWN_GRID, ground);
  assert.ok(cells.size > 40);
  for (const k of cells) {
    const [i, j] = k.split(",").map(Number);
    const x = TOWN_GRID.x0 + (i + 0.5) * TILE, z = TOWN_GRID.z0 + (j + 0.5) * TILE;
    assert.ok(x > ground.x0 && x < ground.x1 && z > ground.z0 && z < ground.z1);
  }
  const line = WALK.x1 + EDGE;
  assert.equal(creekOpenings(line, "east").length, 1);
  assert.equal(creekOpenings(-line, "west").length, 1);
  // where anyone walks by the edge, the creek is water: the edge's rule and the water's agree
  const [east] = creekOpenings(line, "east");
  assert.ok(walkable(WALK.x1 - 0.5, (east.from + east.to) / 2));
});

test("out past the edge they run in valleys: the land is low along them, and the mountains rise beside the one coming in", () => {
  const g = { ...ground };
  for (const { pts } of CREEK_LINES)
    for (const p of pts.filter((q, k) => k % 11 === 0 && Math.abs(q.x) > 40)) assert.ok(Math.abs(heightAt(p.x, p.z, g) - g.y) < 1e-6, `${p.x}, ${p.z}`);
  for (const m of MOUNTAINS) {
    assert.ok(heightAt(m.x, m.z, g) - g.y > 12, `mountain at ${m.x}, ${m.z}`);
    assert.ok(nearestCreek(m.x, m.z).d > VALLEY + 6);
  }
  // the creek coming in passes between them: on opposite sides of its line
  const [a, b] = MOUNTAINS;
  const side = (m) => { const c = nearestCreek(m.x, m.z); const p = lineOf("in").find((q) => Math.abs(q.s - c.s) < 0.6); return Math.sign((m.x - c.x) * p.nx + (m.z - c.z) * p.nz); };
  assert.notEqual(side(a), side(b));
  // and the forest keeps off them
  for (const p of forestSpots(g, landGrid(g))) assert.ok(nearestCreek(p.x, p.z).d >= VALLEY + 3 - 1e-9);
});

test("stones line both sides of the creeks' water, but not where the bridge and the pier cross, nor in the pond", () => {
  const stones = creekStoneSpots((x, z) => stoneFree(x, z) && !pond.inside(x, z));
  const sideOf = (s) => {
    const p = lineOf(s.creek).reduce((a, q) => (Math.abs(q.s - s.s) < Math.abs(a.s - s.s) ? q : a));
    return Math.sign((s.x - p.x) * p.nx + (s.z - p.z) * p.nz);
  };
  // in the town (|x| < 32): the creek coming in is long, the one going out mostly under the pier
  for (const [name, least] of [["in", 8], ["out", 2]])
    for (const side of [1, -1]) {
      const n = stones.filter((s) => s.creek === name && Math.abs(s.x) < 32 && sideOf(s) === side).length;
      assert.ok(n >= least, `${name} side ${side}: ${n}`);
    }
  for (const s of stones) {
    assert.ok(stoneFree(s.x, s.z));
    // on the bank, just past the water: a trainer stopped by them is still within reach to fish
    const c = nearestCreek(s.x, s.z);
    assert.ok(c.d > c.hw - 0.05 && c.d - c.hw < 0.8, `stone ${c.d - c.hw} from the water`);
  }
  assert.deepEqual(creekStoneSpots(stoneFree), creekStoneSpots(stoneFree)); // the same for everyone
});

test("a cast into a creek lands on its open water, facing it straight or at a slant", () => {
  const FACING = [[0, 1], [0, -1], [-1, 0], [1, 0]]; // src/main.js
  let casts = 0, slanted = 0;
  for (const line of CREEK_LINES)
    for (const p of line.pts)
      for (const side of [1, -1])
        for (const off of [0.3, 0.9, 1.6, 2.2]) {
          const x = p.x + side * p.nx * (p.hw + off), z = p.z + side * p.nz * (p.hw + off);
          const near = nearestOpenCreek(x, z, FISH_NEAR);
          if (!near || !near.d) continue;
          for (const [fx, fz] of FACING) {
            const cos = (fx * (near.x - x) + fz * (near.z - z)) / near.d;
            if (cos < 0.5) continue; // fishSpot: not facing the water
            casts++;
            if (cos < 0.9) slanted++;
            const t = creekCastTarget(x, z, fx, fz, near);
            assert.ok(openCreek(t.x, t.z), `a cast from ${x.toFixed(2)}, ${z.toFixed(2)} facing ${fx}, ${fz} lands at ${t.x.toFixed(2)}, ${t.z.toFixed(2)}`);
          }
        }
  assert.ok(casts > 500 && slanted > 50, `${casts} casts, ${slanted} at a slant`);
});
