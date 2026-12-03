import { test } from "node:test";
import assert from "node:assert/strict";
import { storkAt, CYCLE, PHRASES, STORK_NEAR } from "../src/tuiuiu.js";
import { lakeLayout, cellAt, createBlocker, WATER_Y } from "../src/lake-layout.js";

const { stork } = lakeLayout();
const a = { x: 0, z: 0 },
  b = { x: -10, z: 4 };

test("the tuiuiú wades only in the Lago's water, along its whole round", () => {
  for (let ms = 0; ms < CYCLE; ms += 250) {
    const s = storkAt(ms, stork.a, stork.b);
    assert.equal(cellAt(s.x, s.z), "~", `in the water at ${ms} ms (${s.x.toFixed(1)}, ${s.z.toFixed(1)})`);
  }
});

test("it stays close to the shore, where the players can walk up to it and hear it", () => {
  for (const p of [stork.a, stork.b]) {
    const land = [-1, 0, 1].some((dx) => [-1, 0, 1].some((dz) => cellAt(p.x + dx * STORK_NEAR * 0.8, p.z + dz * STORK_NEAR * 0.8) === "g"));
    assert.ok(land, `grass within reach of ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
  }
});

test("one round: walk there, fish, walk back, fish, and again", () => {
  assert.deepEqual([storkAt(0, a, b).x, storkAt(0, a, b).pose], [0, "walk"]);
  const there = storkAt(CYCLE / 2 - 100, a, b); // fishing at b, before walking back
  assert.deepEqual([there.x, there.z], [b.x, b.z]);
  assert.notEqual(there.pose, "walk");
  const back = storkAt(CYCLE - 100, a, b); // fishing at a, before the next round
  assert.deepEqual([back.x, back.z], [a.x, a.z]);
  assert.deepEqual(storkAt(1234, a, b), storkAt(1234 + 3 * CYCLE, a, b), "the same on every round");
  // every player's clock gives the same bird
  const poses = new Set(Array.from({ length: CYCLE / 100 }, (_, i) => storkAt(i * 100, a, b).pose));
  assert.deepEqual([...poses].sort(), ["catch", "fish", "stand", "walk"]);
});

test("it faces where it walks, and the water while it fishes", () => {
  assert.equal(storkAt(1000, a, b).facing, -1); // a to b goes left
  assert.equal(storkAt(CYCLE / 2 + 1000, a, b).facing, 1); // and back right
  for (let ms = 0; ms < CYCLE; ms += 100) {
    const s = storkAt(ms, a, b, -1);
    if (s.pose !== "walk") assert.equal(s.facing, -1);
    else assert.ok(s.frame === 1 || s.frame === 2);
  }
});

test("its phrases are short enough for a bubble", () => {
  assert.ok(PHRASES.length >= 8);
  for (const p of PHRASES) assert.ok(p.length <= 90, p);
});

test("the tigre-d'água swims in the water, sunbathes on land, and the bank is between", async () => {
  const { turtleAt, turtleRound } = await import("../src/turtle.js");
  const { turtle } = lakeLayout();
  const cycle = turtleRound(turtle);
  const modes = new Set();
  for (let ms = 0; ms < cycle; ms += 200) {
    const s = turtleAt(ms, turtle);
    modes.add(s.mode);
    const cell = cellAt(s.x, s.z);
    if (s.mode === "swim") assert.equal(cell, "~", `swimming in the water at ${ms} ms`), assert.equal(s.wet, 1);
    if (s.mode === "walk" || s.mode === "rest") assert.ok(cell === "g" || cell === "d", `on land at ${ms} ms`), assert.equal(s.wet, 0);
    if (s.mode === "climb") assert.ok(s.wet >= 0 && s.wet <= 1);
    assert.ok([0, 1, 2, 3].includes(s.frame));
  }
  assert.deepEqual([...modes].sort(), ["climb", "rest", "swim", "walk"]);
  // on land it never walks into the shore's rocks, cattails or trees, nor sunbathes inside one
  const blocked = createBlocker(lakeLayout());
  for (let ms = 0; ms < cycle; ms += 200) {
    const s = turtleAt(ms, turtle);
    if (s.wet === 0) assert.equal(blocked(s.x, s.z, 0.7), false, `clear of obstacles at ${ms} ms (${s.x.toFixed(1)}, ${s.z.toFixed(1)})`);
  }
  assert.deepEqual(turtleAt(500, turtle), turtleAt(500 + 2 * cycle, turtle), "the same on every round");
  // it comes back where it started, so the next round goes on without a jump
  const end = turtleAt(cycle - 1, turtle);
  assert.ok(Math.hypot(end.x - turtle.start.x, end.z - turtle.start.z) < 0.01);
});

test("the tigre-d'água climbs over the shore's stone rim, never through it", async () => {
  const { turtleAt, turtleRound, turtleY } = await import("../src/turtle.js");
  const { turtle } = lakeLayout();
  const RIM_TOP = 0.55; // src/lake.js: the rim over the grass, along every edge between land and water
  let crossings = 0;
  for (let ms = 0, last = null; ms < turtleRound(turtle); ms += 20) {
    const s = turtleAt(ms, turtle);
    const cell = cellAt(s.x, s.z);
    if (last && cell !== last && s.mode === "climb") {
      crossings++;
      assert.ok(turtleY(s, WATER_Y) > RIM_TOP, `over the rim at ${ms} ms (y ${turtleY(s, WATER_Y).toFixed(2)})`);
    }
    if (s.mode === "swim") assert.ok(turtleY(s, WATER_Y) < WATER_Y, "in the water while it swims");
    if (s.mode === "rest") assert.equal(turtleY(s, WATER_Y), 0, "on the grass while it sunbathes");
    last = cell;
  }
  assert.equal(crossings, 2, "out and back in");
});
