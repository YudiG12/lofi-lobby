// The land around the town as built (src/surroundings.js): the creeks' banks out past the town's edge.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { TILE, POND } from "../src/town-pond.js";

globalThis.document ??= { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) }; // the grass's picture
const { createSurroundings } = await import("../src/surroundings.js");

test("both banks of every creek face up, so the land's one-sided material shows them from above", () => {
  const s = createSurroundings({
    ground: { x0: -13 * TILE, x1: 13 * TILE, z0: -50, z1: 96.15, y: 1.282, tile: TILE },
    atlas: new THREE.Texture(), // not here yet: plain green, no forest
    grassUV: { u0: 0, u1: 0.1, v0: 0, v1: 0.1 },
    pine: null,
    renderer: null,
    coverSnow() {},
    creeks: { water: new THREE.MeshBasicMaterial(), waterY: POND.waterY, stoneColors: [1, 2, 3, 4].map(() => new THREE.Color()) },
  });
  const banks = s.group.getObjectByName("SurroundingCreekBanks");
  assert.ok(banks);
  const pos = banks.geometry.attributes.position, idx = banks.geometry.index.array;
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const n = new THREE.Vector3();
  let down = 0;
  for (let k = 0; k < idx.length; k += 3) {
    a.fromBufferAttribute(pos, idx[k]), b.fromBufferAttribute(pos, idx[k + 1]), c.fromBufferAttribute(pos, idx[k + 2]);
    n.subVectors(b, a).cross(c.sub(a));
    if (n.y < 0) down++;
  }
  assert.equal(down, 0, `${down} of ${idx.length / 3} bank triangles face down`);
});
