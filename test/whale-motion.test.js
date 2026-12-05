import { test } from "node:test";
import assert from "node:assert/strict";
import { AIR_MS, DEPTH, KNOCKS, SPLASH_U, iceAt, icePieces, jumpAt, planJump, poseAt, whalePhase } from "../src/whale-motion.js";
import { BOUNDS, cellAt } from "../src/lake-layout.js";
import { TOWN_GRID, pondPlan } from "../src/town-pond.js";

const event = { at: 1_000, jumpAt: 4_000, until: 11_000 };
const lake = (x, z) => cellAt(x, z) === "~";
const plan = pondPlan(TOWN_GRID);
const pond = plan.wet;

test("the same event gives everyone the same jump", () => {
  const e = { ...event, a: { x: -12, z: -8 } };
  assert.deepEqual(planJump(e, lake), planJump(structuredClone(e), lake));
});

test("from any water of the lake, it leaves and lands on water and crosses only water", () => {
  let spots = 0;
  for (let x = BOUNDS.minX + 0.4; x < BOUNDS.maxX; x += 0.8)
    for (let z = BOUNDS.minZ + 0.4; z < BOUNDS.maxZ; z += 0.8) {
      if (!lake(x, z)) continue;
      spots++;
      for (const at of [1_000, 1_007]) {
        const { a, b, leap } = planJump({ at, a: { x, z } }, lake);
        assert.ok(leap >= 2.5, `no jump from ${x}, ${z}`);
        for (let i = 0; i <= 12; i++) assert.ok(lake(a.x + ((b.x - a.x) * i) / 12, a.z + ((b.z - a.z) * i) / 12), `over land from ${x}, ${z}`);
        // room for its body where it leaves and where it lands
        for (const p of [a, b]) for (let k = 0; k < 8; k++) assert.ok(lake(p.x + Math.cos((k * Math.PI) / 4) * 1.4, p.z + Math.sin((k * Math.PI) / 4) * 1.4), `too close to land from ${x}, ${z}`);
      }
    }
  assert.ok(spots > 500);
});

test("in the town pond it jumps from any bobber, even at the rim, and never over land or the island", () => {
  for (let x = plan.box.x0; x < plan.box.x1; x += 0.5)
    for (let z = plan.box.z0; z < plan.box.z1; z += 0.5) {
      if (!pond(x, z)) continue;
      for (const at of [1_000, 1_007]) {
        const { a, b, leap } = planJump({ at, a: { x, z } }, pond);
        assert.ok(leap >= 5, `${x}, ${z}: ${leap}`);
        for (let i = 0; i <= 12; i++) assert.ok(pond(a.x + ((b.x - a.x) * i) / 12, a.z + ((b.z - a.z) * i) / 12), `over land from ${x}, ${z}`);
        for (const p of [a, b]) for (let k = 0; k < 8; k++) assert.ok(pond(p.x + Math.cos((k * Math.PI) / 4) * 2, p.z + Math.sin((k * Math.PI) / 4) * 2), `too close to land from ${x}, ${z}`);
      }
    }
});

test("it doesn't always jump the same way", () => {
  const ways = new Set();
  for (let at = 0; at < 70; at++) ways.add(Math.sign(planJump({ at, a: { x: 0, z: 32 } }, pond).dx));
  assert.equal(ways.size, 2);
});

test("with no water around it goes straight up and down, and never fails", () => {
  assert.equal(planJump({ ...event, a: { x: 3, z: 4 } }, () => false).leap, 0);
  const puddle = (x, z) => Math.hypot(x, z) < 1;
  const p = planJump({ ...event, a: { x: 0, z: 0 } }, puddle);
  assert.ok(puddle(p.a.x, p.a.z) && puddle(p.b.x, p.b.z));
});

test("the jump starts and ends under the water, moves without gaps, and tilts with it", () => {
  assert.equal(jumpAt(0, 7).y, -DEPTH);
  assert.ok(Math.abs(jumpAt(1, 7).y + DEPTH) < 1e-9);
  assert.ok(Math.abs(jumpAt(1, 7).along - 1) < 1e-9);
  assert.ok(jumpAt(0.1, 7).tilt > 0.3 && jumpAt(0.9, 7).tilt < -0.3);
  let last = jumpAt(0, 7);
  for (let u = 0.01; u <= 1.0001; u += 0.01) {
    const j = jumpAt(u, 7);
    assert.ok(j.along > last.along && Math.abs(j.y - last.y) < 0.6 && j.tilt <= last.tilt + 1e-9);
    assert.ok([0, 1, 2, 3].includes(poseAt(u)));
    last = j;
  }
  // slower at the top than on the way out: it hangs there
  assert.ok(jumpAt(0.55, 7).along - jumpAt(0.45, 7).along < (jumpAt(0.1, 7).along - jumpAt(0, 7).along) * 0.7);
});

test("phases: waits, jumps, falls in, freezes over, and is gone", () => {
  assert.equal(whalePhase(event, 999), null);
  assert.equal(whalePhase(event, 11_000), null);
  assert.equal(whalePhase(event, 3_999).air, null);
  assert.equal(whalePhase(event, 4_000).air, 0);
  assert.equal(whalePhase(event, 4_000 + AIR_MS).air, null);
  assert.ok(Math.abs(whalePhase(event, 4_000 + AIR_MS * SPLASH_U).sinceLand) < 1e-9);
  assert.equal(whalePhase(event, 8_000).refreeze, 0);
  assert.ok(whalePhase(event, 10_990).refreeze > 0.99);
  // whoever arrives in the middle sees the same moment
  assert.deepEqual(whalePhase(structuredClone(event), 5_200), whalePhase(event, 5_200));
});

test("an event that makes no sense draws nothing", () => {
  for (const e of [null, undefined, {}, { at: 4, jumpAt: 4, until: 10 }, { at: 1, jumpAt: 9, until: 5 }, { at: 1, jumpAt: NaN, until: 5 }, { at: "1", jumpAt: 2, until: 3 }])
    assert.equal(whalePhase(e, 4), null);
  assert.equal(iceAt(null, true), null);
});

test("a very short event still lands before it ends", () => {
  const p = whalePhase({ at: 0, jumpAt: 100, until: 400 }, 399);
  assert.ok(p.air === null && p.sinceLand > 0 && p.refreeze > 0.9);
});

test("the ice cracks with each knock, breaks before the whale shows, and heals", () => {
  const at = (ms, exit = true) => iceAt(whalePhase(event, ms), exit);
  assert.equal(at(1_000).reach, 0);
  const reaches = KNOCKS.map((k) => at(1_000 + (k + 0.15) * 3_000).reach);
  assert.ok(reaches[0] > 0 && reaches[1] > reaches[0] && reaches[2] > reaches[1]);
  assert.ok(at(1_000 + (KNOCKS[0] + 0.035) * 3_000).bump > 0.4); // up with the blow
  assert.ok(at(3_999).since < 0 && at(4_000).since >= 0);
  assert.ok(jumpAt(whalePhase(event, 4_000).air, 7).y < -3); // still under when it breaks
  assert.equal(at(5_000, false), null); // where it lands is whole until it lands
  assert.equal(at(4_000 + AIR_MS * SPLASH_U + 1, false).since > 0, true);
  assert.ok(at(10_999).heal > 0.99 && at(10_999, false).heal > 0.99);
  let last = 0;
  for (let ms = 1_000; ms < 4_500; ms += 10) {
    const { reach } = at(ms);
    assert.ok(reach >= last - 1e-9, "the cracks never shrink");
    last = reach;
  }
});

test("the plates fill the hole exactly, and every crack is inside the cracked area", () => {
  const area = (p) => Math.abs(p.reduce((s, [x, z], i) => s + x * p[(i + 1) % p.length][1] - p[(i + 1) % p.length][0] * z, 0) / 2);
  const { plates, rim, edges, rays } = icePieces();
  assert.ok(plates.length >= 18);
  assert.ok(Math.abs(plates.reduce((s, p) => s + area(p), 0) - area(rim)) < 1e-6);
  for (const [a, b] of [...edges, ...rays]) for (const p of [a, b]) assert.ok(p.every(Number.isFinite) && Math.hypot(...p) < 1.8);
  assert.deepEqual(icePieces(), icePieces());
});

test("all four poses show over the water, each long enough to be seen, and it falls in wide open", () => {
  const seen = []; // [pose, ms]
  for (let u = 0; u <= 1; u += 0.001) {
    if (jumpAt(u, 7.5).y < -0.5) continue; // still mostly under the water
    const pose = poseAt(u);
    if (seen.at(-1)?.[0] !== pose) seen.push([pose, 0]);
    seen.at(-1)[1] += AIR_MS * 0.001;
  }
  assert.deepEqual(seen.map(([pose]) => pose), [0, 3, 1, 2]);
  for (let u = SPLASH_U - 0.2; u <= 1; u += 0.01) assert.equal(poseAt(u), 2);
  for (const [pose, ms] of seen) assert.ok(ms >= 350, `pose ${pose}: ${ms} ms`);
});
