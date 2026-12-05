import { test } from "node:test";
import assert from "node:assert/strict";
import { BOUNDS, PLOTS, REACH, createBlocker, farmLayout, plotAt } from "../src/farm-layout.js";
import { SCENES } from "../src/scenes.js";

const layout = farmLayout();
const blocked = createBlocker(layout);
const RAD = 0.72; // the trainer's width as main.js checks it

// every spot a trainer can walk to from the arrival, on a half-unit grid
function reachable() {
  const start = SCENES.lobby.portals.find((p) => p.to === "fazenda").arrive;
  const key = (x, z) => `${x},${z}`;
  const seen = new Set([key(start.x, start.z)]),
    todo = [[start.x, start.z]];
  while (todo.length) {
    const [x, z] = todo.pop();
    for (const [dx, dz] of [[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]]) {
      const nx = x + dx,
        nz = z + dz;
      if (!seen.has(key(nx, nz)) && !blocked(nx, nz, RAD)) seen.add(key(nx, nz)), todo.push([nx, nz]);
    }
  }
  return [...seen].map((k) => k.split(",").map(Number));
}

test("twelve beds, none within reach of two at once from its middle", () => {
  assert.equal(PLOTS.length, 12);
  PLOTS.forEach((p, i) => assert.equal(plotAt(p.x, p.z), i));
  for (const a of PLOTS) for (const b of PLOTS) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > REACH);
  assert.equal(plotAt(18, 0), -1);
});

test("every bed can be walked to from the way in", () => {
  const spots = reachable();
  PLOTS.forEach((p, i) => assert.ok(spots.some(([x, z]) => Math.hypot(x - p.x, z - p.z) < 1), `bed ${i}`));
});

test("the way back to the town can be walked to", () => {
  const { box } = SCENES.fazenda.portals.find((p) => p.to === "lobby");
  assert.ok(reachable().some(([x, z]) => x >= box.minX && x <= box.maxX && z >= box.minZ && z <= box.maxZ));
});

test("the edges and the fence stop you, the gate lets you in", () => {
  assert.ok(blocked(BOUNDS.minX, 0, RAD));
  assert.ok(blocked(0, BOUNDS.maxZ, RAD));
  assert.ok(blocked(7.5, 6, RAD), "the fence");
  assert.ok(!blocked(7.5, 0, RAD), "the gate");
});

test("spawn, arrival and the seats' fronts are clear", () => {
  const s = SCENES.fazenda.spawn;
  assert.ok(!blocked(s.x, s.z, RAD));
  for (const b of layout.seats) assert.ok(!blocked(b.x, b.z + (b.face === "up" ? -2 : 2), RAD));
});
