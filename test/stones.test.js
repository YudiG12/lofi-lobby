// The splashes on the water (src/stones.js): what is over is used again and never disposed, since disposing
// the last material of a kind drops its shader, and building it again stops the game.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";

globalThis.document ??= { createElement: () => ({ getContext: () => ({ fillRect() {} }) }) }; // the stone's own picture
const { createStones } = await import("../src/stones.js");

function pond({ frozen = false } = {}) {
  const scene = new THREE.Scene();
  const stones = createStones(scene, { surfaceY: () => 0, camera: new THREE.PerspectiveCamera(), frozen: () => frozen });
  const run = (seconds) => { for (let t = 0; t < seconds; t += 1 / 60) stones.update(1 / 60); };
  const seen = new Set();
  let disposed = 0;
  const look = () => scene.children.forEach((o) => {
    if (seen.has(o)) return;
    seen.add(o);
    if (o.geometry.type === "BufferGeometry") o.geometry.addEventListener("dispose", () => disposed++);
    o.material.addEventListener("dispose", () => disposed++);
  });
  return { scene, stones, run, look, seen, disposed: () => disposed };
}

test("a splash is over in a while and leaves nothing in the scene", () => {
  const p = pond();
  p.stones.splash(1, 0, 2, true);
  assert.equal(p.scene.children.length, 4, "three rings and a burst");
  p.run(3);
  assert.equal(p.scene.children.length, 0);
});

test("one splash after another uses the same rings and drops, and disposes none", () => {
  const p = pond();
  for (let i = 0; i < 20; i++) {
    p.stones.splash(i, 0, i, i % 2 === 0);
    p.look();
    p.run(3);
  }
  assert.equal(p.seen.size, 4);
  assert.equal(p.disposed(), 0);
});

test("splashes at the same time don't share their rings and drops", () => {
  const p = pond();
  p.stones.splash(0, 0, 0, true);
  p.stones.splash(9, 0, 9, false);
  assert.equal(p.scene.children.length, 7, "four and three");
  assert.equal(new Set(p.scene.children.map((o) => o.material)).size, 7);
});

test("what is used again starts over: its place, its size, its strength, how many drops", () => {
  const p = pond();
  p.stones.splash(0, 0, 0, true);
  p.run(3);
  p.stones.splash(5, 1, 7, false);
  const rings = p.scene.children.filter((o) => o.isMesh), [drops] = p.scene.children.filter((o) => o.isPoints);
  assert.equal(rings.length, 2);
  for (const r of rings) {
    assert.deepEqual([r.position.x, r.position.z], [5, 7]);
    assert.equal(r.material.uniforms.uStrength.value, 0.8);
  }
  assert.equal(drops.material.opacity, 1);
  assert.equal(drops.geometry.drawRange.count, 5);
  const pos = drops.geometry.attributes.position;
  for (let i = 0; i < 5; i++) assert.deepEqual([pos.getX(i), pos.getZ(i)], [5, 7]);
  p.run(0.1);
  assert.equal(rings.filter((r) => r.visible).length, 1, "the second ring hasn't started");
  assert.ok(rings.every((r) => r.scale.x < 2.5), "they start small again");
});

test("a skipping stone: drops on the water, chips on the ice, each kind kept apart", () => {
  for (const frozen of [false, true]) {
    const p = pond({ frozen });
    for (let i = 0; i < 5; i++) {
      p.stones.launch({ x: 0, y: 1, z: 0 }, [[3, 0], [5, 0], [6, 0]]);
      for (let t = 0; t < 8; t += 1 / 60) p.stones.update(1 / 60), p.look();
    }
    const points = [...p.seen].filter((o) => o.isPoints);
    assert.ok(points.length > 0 && points.every((o) => o.material.size === (frozen ? 0.3 : 0.4)));
    assert.ok(points.length <= 3, "no more than one throw ever needs at once");
    assert.equal(p.disposed(), 0);
    assert.equal(p.scene.children.length, 0);
  }
});
