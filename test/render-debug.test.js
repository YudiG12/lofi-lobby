import { test } from "node:test";
import assert from "node:assert/strict";
import { trianglesOf } from "../src/render-debug.js";

const plane = (extra = {}) => ({ index: { count: 6 }, attributes: { position: { count: 4 } }, ...extra });

test("a plain mesh counts its own triangles", () => {
  assert.equal(trianglesOf({ isMesh: true, geometry: plane() }), 2);
});

test("an InstancedMesh counts every copy", () => {
  assert.equal(trianglesOf({ isMesh: true, isInstancedMesh: true, count: 10, geometry: plane() }), 20);
});

test("a plain mesh on instanced geometry counts every drawn copy", () => {
  const geometry = plane({ isInstancedBufferGeometry: true, instanceCount: 400 });
  assert.equal(trianglesOf({ isMesh: true, geometry }), 800);
});

test("instanced geometry left at the default count counts once", () => {
  const geometry = plane({ isInstancedBufferGeometry: true, instanceCount: Infinity });
  assert.equal(trianglesOf({ isMesh: true, geometry }), 2);
});
