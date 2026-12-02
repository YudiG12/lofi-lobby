import { test } from "node:test";
import assert from "node:assert/strict";
import { garland } from "../src/garland.js";

const posts = [
  { x: 4, z: 0 },
  { x: 0, z: 0 },
  { x: 0, z: 3 },
  { x: 4, z: 3 },
];

test("a string hangs along each row of posts, a bulb on every post", () => {
  const bulbs = garland(posts, { y: 1, step: 1 });
  for (const p of posts) assert.ok(bulbs.some((b) => b.x === p.x && b.z === p.z && b.y === 1), `a bulb on ${p.x},${p.z}`);
  assert.equal(bulbs.length, 2 * 5); // two rows, 4 apart, a bulb every 1
  for (const b of bulbs) assert.ok(b.z === 0 || b.z === 3, "never across from one row to the other");
});

test("it sags between the posts, lowest halfway, never above them", () => {
  const bulbs = garland([{ x: 0, z: 0 }, { x: 4, z: 0 }], { y: 1, sag: 0.3, step: 1 });
  const mid = bulbs.find((b) => b.x === 2);
  assert.ok(Math.abs(mid.y - 0.7) < 1e-9);
  for (const b of bulbs) assert.ok(b.y <= 1 && b.y >= 0.7 - 1e-9);
});

test("no posts, no bulbs; one post, one bulb", () => {
  assert.deepEqual(garland([], { y: 1 }), []);
  assert.deepEqual(garland([{ x: 1, z: 2 }], { y: 1 }), [{ x: 1, y: 1, z: 2 }]);
});
