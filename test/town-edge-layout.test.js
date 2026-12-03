import { test } from "node:test";
import assert from "node:assert/strict";
import { WALK, NORTH_GATE, WEST_GATE, walkable } from "../src/town-pond.js";
import { EDGE, SEGMENT, edgeRuns, edgeLayout, edgeTriangles } from "../src/town-edge-layout.js";
import { SCENES, portalAt } from "../src/scenes.js";

const layout = edgeLayout();
const things = ["posts", "rocks", "pines", "roundTrees", "bushes"].flatMap((k) => layout[k].map((o) => ({ ...o, k })));
// how far a point is outside where anyone can walk (0 inside)
const outside = (x, z) => Math.hypot(Math.max(WALK.x0 - x, 0, x - WALK.x1), Math.max(WALK.z0 - z, 0, z - WALK.z1));

test("the town's spawn, the way back from the Lago and the middle of the town are walkable", () => {
  assert.ok(walkable(SCENES.lobby.spawn.x, SCENES.lobby.spawn.z));
  const back = SCENES.lago.portals[0].arrive;
  assert.ok(walkable(back.x, back.z));
  for (const [x, z] of [[0, 30], [-22, 40], [22, 40], [0, 80], [-28, -30], [28, 90]]) assert.ok(walkable(x, z), `${x}, ${z}`);
});

test("the dirt path at the top still leads into the Lago's portal, and only it goes past the edge", () => {
  let reached = false;
  for (let z = WALK.z0; z >= NORTH_GATE.z0; z -= 0.25) {
    assert.ok(walkable(0, z), `blocked at z ${z}`);
    if (portalAt("lobby", 0, z)?.to === "lago") reached = true;
  }
  assert.ok(reached);
  for (const x of [-10, 10, -30, 30]) assert.ok(!walkable(x, WALK.z0 - 1));
});

test("past the edge nobody walks", () => {
  for (const [x, z] of [[WALK.x1 + 0.5, 0], [WALK.x0 - 0.5, 50], [0, WALK.z1 + 0.5], [20, WALK.z0 - 0.5], [40, 0], [0, 100]]) assert.ok(!walkable(x, z), `${x}, ${z}`);
});

test("nothing of the edge stands where anyone can walk, or on the path to the Lago", () => {
  for (const o of things) {
    assert.ok(outside(o.x, o.z) >= EDGE - 1e-9, `${o.k} at ${o.x.toFixed(1)}, ${o.z.toFixed(1)}`);
    if (o.z < WALK.z0) assert.ok(o.x < NORTH_GATE.x0 - 0.3 || o.x > NORTH_GATE.x1 + 0.3 || o.z < NORTH_GATE.z0 - 4, `${o.k} on the path at ${o.x.toFixed(1)}, ${o.z.toFixed(1)}`);
  }
});

test("the edge goes all the way round: no long stretch of its line without anything on it", () => {
  for (const run of edgeRuns()) {
    const along = (o) => (run.axis === "x" ? o.x : o.z);
    const across = (o) => (run.axis === "x" ? o.z : o.x);
    const near = things.filter((o) => Math.abs(across(o) - run.at) < 4.5 && along(o) >= run.from - 1 && along(o) <= run.to + 1).map(along);
    for (const r of layout.rails) {
      if (Math.abs((run.axis === "x" ? r.z0 : r.x0) - run.at) > 0.01) continue;
      const mid = [0.25, 0.5, 0.75].map((f) => (run.axis === "x" ? r.x0 + (r.x1 - r.x0) * f : r.z0 + (r.z1 - r.z0) * f));
      if (mid[1] >= run.from && mid[1] <= run.to) near.push(...mid);
    }
    near.sort((a, b) => a - b);
    for (let i = 1; i < near.length; i++) assert.ok(near[i] - near[i - 1] < 4.2, `${run.side}: a gap from ${near[i - 1].toFixed(1)} to ${near[i].toFixed(1)}`);
  }
});

test("a fence's rails join its posts, one length at a time", () => {
  const post = (x, z) => layout.posts.some((p) => Math.abs(p.x - x) < 1e-9 && Math.abs(p.z - z) < 1e-9);
  for (const r of layout.rails) {
    assert.ok(post(r.x0, r.z0) && post(r.x1, r.z1));
    assert.ok(Math.abs(Math.hypot(r.x1 - r.x0, r.z1 - r.z0) - SEGMENT) < 1e-9);
  }
});

test("to the south, the camera's side, only low things: no tree hides the fair", () => {
  for (const t of [...layout.pines, ...layout.roundTrees]) assert.ok(t.z < WALK.z1, `tree at ${t.x.toFixed(1)}, ${t.z.toFixed(1)}`);
});

test("it is a mix, and lighter than the two rows of pines it replaces (~148 x 109 triangles)", () => {
  for (const k of ["posts", "rocks", "pines", "roundTrees", "bushes"]) assert.ok(layout[k].length > 4, k);
  const tris = edgeTriangles(layout, { post: 10, rail: 10, rock: 36, pine: 109, roundTree: 104, bush: 40 });
  assert.ok(tris < 148 * 109, `${tris} triangles`);
});

test("the same edge for every player", () => {
  assert.deepEqual(edgeLayout(), layout);
});

test("the road to the farm goes through the edge: nothing of it stands across the way west", () => {
  const L = edgeLayout();
  const across = (p) => p.x < WALK.x0 && p.z > WEST_GATE.z0 && p.z < WEST_GATE.z1;
  for (const kind of ["posts", "rocks", "pines", "roundTrees", "bushes"]) for (const p of L[kind]) assert.ok(!across(p), `a ${kind} piece on the road at ${p.x}, ${p.z}`);
  for (const r of L.rails) assert.ok(!across({ x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2 }), "a rail across the road");
  // the farm's portal is reached from inside where anyone can walk, on the road
  const farm = SCENES.lobby.portals.find((p) => p.to === "fazenda");
  const z = (WEST_GATE.z0 + WEST_GATE.z1) / 2;
  assert.ok(walkable(farm.box.maxX - 0.2, z) && portalAt("lobby", farm.box.maxX - 0.2, z)?.to === "fazenda");
});
