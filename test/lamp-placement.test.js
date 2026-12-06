import test from "node:test";
import assert from "node:assert/strict";
import {
  findPairPlacement,
  findSingleRoadPlacement,
  findSpiralPlacement,
} from "../src/lamp-placement.js";

test("findPairPlacement finds mirrored pair in symmetric corridor without touching obstacles", () => {
  // Houses at x <= -8 and x >= +8 leave [±4.6, -14] clear
  const isOpen = (x, z) => Math.abs(x) + 2.4 < 8 && Math.abs(z) < 40;
  const pair = findPairPlacement({
    z0: -14,
    centerX: 0,
    offMax: 4.6,
    offMin: 3.8,
    isOpen,
    maxSlide: 6,
  });
  assert.deepEqual(pair, { left: [-4.6, -14], right: [4.6, -14] });
});

test("findPairPlacement returns null when asymmetric house protrudes on right side, allowing clean per-side placement", () => {
  // Model-like asymmetry: back-left house ends at x=-6.72, back-right small house protrudes to x=+5.39 for z in [-24..-12],
  // while left mailbox blocks z in [-12..-8.5] on the left.
  const rectHit = (x, z, x0, x1, z0, z1, r) => x > x0 - r && x < x1 + r && z > z0 - r && z < z1 + r;
  const isOpen = (x, z) =>
    !rectHit(x, z, -21.5, -6.72, -24.8, -11.1, 2.4) &&
    !rectHit(x, z, 5.39, 17.7, -23.8, -12.13, 2.4) &&
    !rectHit(x, z, -6.41, -3.85, -11.54, -8.97, 2.2) &&
    !rectHit(x, z, -0.05, 2.51, -7.11, -4.54, 2.2);

  const pair = findPairPlacement({
    z0: -14,
    centerX: 0,
    offMax: 4.6,
    offMin: 3.8,
    isOpen,
    maxSlide: 6,
  });
  assert.equal(pair, null);

  const left = findSingleRoadPlacement({
    sideSign: -1,
    z0: -14,
    centerX: 0,
    offMax: 4.6,
    offMin: 3.8,
    isOpen,
    placed: [],
  });
  const right = findSingleRoadPlacement({
    sideSign: 1,
    z0: -14,
    centerX: 0,
    offMax: 4.6,
    offMin: 3.8,
    isOpen,
    placed: left ? [left] : [],
  });

  assert.ok(left && isOpen(left[0], left[1]), "left lamp lands in open spot");
  assert.ok(right && isOpen(right[0], right[1]), "right lamp lands in open spot");
  assert.ok(right[1] > -12.13 + 1.5, "right lamp moves clear in front of protruding right house");
});

test("findSpiralPlacement finds nearest open spot away from houses and existing lamps", () => {
  const isOpen = (x, z) => x < 4 || z > -8;
  const pt = findSpiralPlacement({
    x0: 6,
    z0: -14,
    isOpen,
    placed: [[-4.1, -14]],
    minGap: 4,
  });
  assert.ok(pt);
  assert.equal(isOpen(pt[0], pt[1]), true);
  assert.ok(Math.hypot(pt[0] - -4.1, pt[1] - -14) > 4);
});
