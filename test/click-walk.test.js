import { test } from "node:test";
import assert from "node:assert/strict";
import { isTap, lineClear, corners, smoothPath, gridPath, nearestFree } from "../src/click-walk.js";

// a wall at x = 0 from z = -5 to z = 5 (one unit thick); everything else is open
const wall = (x, z) => !(Math.abs(x) < 0.75 && Math.abs(z) <= 5);

test("a quick press that barely moved is a click; a drag or a long press is not", () => {
  const down = { x: 100, y: 100, t: 0 };
  assert.ok(isTap(down, { x: 104, y: 103, t: 120 }));
  assert.ok(!isTap(down, { x: 140, y: 100, t: 120 }));
  assert.ok(!isTap(down, { x: 100, y: 100, t: 900 }));
  assert.ok(!isTap(null, { x: 100, y: 100, t: 10 }));
});

test("a line through the wall is not clear; one beside it is", () => {
  assert.ok(!lineClear({ x: -3, z: 0 }, { x: 3, z: 0 }, wall));
  assert.ok(lineClear({ x: -3, z: 7 }, { x: 3, z: 7 }, wall));
});

test("a straight run keeps only its ends", () => {
  const run = [0, 2, 4, 6].map((x) => ({ x, z: 0 }));
  assert.deepEqual(corners(run), [{ x: 0, z: 0 }, { x: 6, z: 0 }]);
  const ell = [{ x: 0, z: 0 }, { x: 2, z: 0 }, { x: 4, z: 0 }, { x: 4, z: 2 }, { x: 4, z: 4 }];
  assert.deepEqual(corners(ell), [{ x: 0, z: 0 }, { x: 4, z: 0 }, { x: 4, z: 4 }]);
});

test("an L-turn across open ground becomes one straight line", () => {
  const ell = [{ x: 0, z: 0 }, { x: 4, z: 0 }, { x: 4, z: 4 }];
  const open = () => true;
  assert.deepEqual(smoothPath(ell, (a, b) => lineClear(a, b, open)), [{ x: 0, z: 0 }, { x: 4, z: 4 }]);
});

test("the grid search goes around the wall, and every step of it is walkable", () => {
  const start = { x: -3, z: 0 }, goal = { x: 3, z: 0 };
  const path = gridPath(start, goal, wall);
  assert.ok(path && path.length > 0);
  const full = [start, ...path, goal];
  for (let i = 1; i < full.length; i++) assert.ok(lineClear(full[i - 1], full[i], wall), `step ${i}`);
  assert.ok(full.some((p) => Math.abs(p.z) > 5), "it goes round an end of the wall");
  const smooth = smoothPath(full, (a, b) => lineClear(a, b, wall));
  assert.ok(smooth.length >= 3 && smooth.length < full.length);
  for (let i = 1; i < smooth.length; i++) assert.ok(lineClear(smooth[i - 1], smooth[i], wall));
});

test("a goal that can't be reached gives no path", () => {
  const boxed = (x, z) => !(Math.abs(x - 10) <= 3 && Math.abs(z) <= 3 && (Math.abs(x - 10) >= 2 || Math.abs(z) >= 2));
  assert.equal(gridPath({ x: 0, z: 0 }, { x: 10, z: 0 }, boxed, { maxNodes: 2000 }), null);
  assert.equal(gridPath({ x: 0, z: 0 }, { x: 0, z: 3 }, (x, z) => z !== 3), null, "the goal itself is blocked");
});

test("the nearest free spot to a point inside the wall is just beside it", () => {
  const p = nearestFree(0, 0, wall);
  assert.ok(p && wall(p.x, p.z));
  assert.ok(Math.hypot(p.x, p.z) <= 1.5);
  assert.equal(nearestFree(0, 0, () => false, 2), null);
});
