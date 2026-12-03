import test from "node:test";
import assert from "node:assert/strict";
import {
  KOI_VARIETIES,
  CRUMB_FLIGHT_MS,
  CRUMB_LIFE_MS,
  MAX_CRUMBS,
  TOWN_KOI_ANCHORS,
  LAKE_KOI_ANCHORS,
  createShoal,
  planFeedSpot,
  spawnFeedCrumbs,
  stepShoal,
} from "../src/koi-sim.js";
import { pondPlan, TOWN_GRID } from "../src/town-pond.js";
import { cellAt as lakeCellAt } from "../src/lake-layout.js";

test("createShoal distributes fish with valid varieties and sizes around open-water anchors", () => {
  const pond = pondPlan(TOWN_GRID);
  const padCheck = (fn) => (x, z) =>
    fn(x, z) &&
    fn(x + 1.1, z) &&
    fn(x - 1.1, z) &&
    fn(x, z + 1.1) &&
    fn(x, z - 1.1) &&
    fn(x + 0.8, z + 0.8) &&
    fn(x - 0.8, z + 0.8) &&
    fn(x + 0.8, z - 0.8) &&
    fn(x - 0.8, z - 0.8);
  const townOk = padCheck((x, z) => pond.wet(x, z));
  const lakeOk = padCheck((x, z) => lakeCellAt(x, z) === "~");

  for (const a of TOWN_KOI_ANCHORS) {
    assert.ok(townOk(a.x, a.z), `town anchor (${a.x}, ${a.z}) is inside padded town pond water`);
  }
  for (const a of LAKE_KOI_ANCHORS) {
    assert.ok(lakeOk(a.x, a.z), `lake anchor (${a.x}, ${a.z}) is inside padded open lake water`);
  }

  const shoal = createShoal({ count: 9, anchors: TOWN_KOI_ANCHORS, seed: 42, isWater: townOk });
  assert.equal(shoal.fish.length, 9);
  const varieties = new Set(shoal.fish.map((f) => f.variety));
  assert.equal(varieties.size, KOI_VARIETIES.length);
  for (const f of shoal.fish) {
    assert.ok(f.size >= 0.9 && f.size <= 1.3);
  }
});

test("planFeedSpot finds an open water point ahead of the player and rejects dry directions", () => {
  const pond = pondPlan(TOWN_GRID);
  const wetAt = (x, z) => pond.wet(x, z);
  // Standing on the north shore facing south into the pond
  const spot = planFeedSpot(0, 23.0, { dx: 0, dz: 1, wetAt });
  assert.ok(spot, "found water ahead");
  assert.ok(pond.wet(spot.x, spot.z), "landing spot is wet");
  assert.ok(spot.z > 24.4, "landing spot clears the north shore");

  // Facing north away from the pond into town street -> null
  const dry = planFeedSpot(0, 22.0, { dx: 0, dz: -1, wetAt });
  assert.equal(dry, null);
});

test("stepShoal keeps all koi strictly inside water over long wandering simulation", () => {
  const pond = pondPlan(TOWN_GRID);
  const isWater = (x, z) =>
    pond.wet(x, z) &&
    pond.wet(x + 0.75, z) &&
    pond.wet(x - 0.75, z) &&
    pond.wet(x, z + 0.75) &&
    pond.wet(x, z - 0.75);
  const anchors = [
    { x: -5.5, z: 31.5 },
    { x: 5.5, z: 31.5 },
    { x: -9.5, z: 43.0 },
  ];
  const shoal = createShoal({ count: 9, anchors, seed: 7 });
  // Ensure initial fish start inside padded water
  for (const f of shoal.fish) {
    if (!isWater(f.x, f.z)) {
      f.x = anchors[0].x;
      f.z = anchors[0].z;
    }
  }
  let now = 1000;
  for (let step = 0; step < 300; step++) {
    now += 50;
    stepShoal(shoal, 0.05, now, { isWater });
  }
  for (const f of shoal.fish) {
    assert.ok(isWater(f.x, f.z), `koi #${f.id} stayed in open water at (${f.x.toFixed(2)}, ${f.z.toFixed(2)})`);
  }
});

test("tossing food crumbs lands with splash, attracts koi shoal, and triggers nibbles", () => {
  const isWater = (x, z) => x > -20 && x < 20 && z > -20 && z < 20;
  const shoal = createShoal({ count: 6, anchors: [{ x: 0, z: 0 }], seed: 99 });
  let now = 1000;
  const spawned = spawnFeedCrumbs(shoal, {
    from: { x: 0, y: 2, z: -12 },
    target: { x: 4, z: 0 },
    now,
    count: 6,
    isWater,
    rand: () => 0.5,
  });
  assert.equal(spawned.length, 6);
  assert.equal(shoal.crumbs.length, 6);

  let landed = 0;
  let nibbled = 0;
  for (let step = 0; step < 200; step++) {
    now += 50;
    stepShoal(shoal, 0.05, now, {
      isWater,
      onLand: () => landed++,
      onNibble: () => nibbled++,
    });
  }
  assert.equal(landed, 6, "all 6 pellets landed on the water");
  assert.ok(nibbled >= 3, `koi swam over and nibbled crumbs (nibbled=${nibbled})`);
  assert.ok(shoal.crumbs.length < 6, "consumed crumbs removed from state");
});

test("spawnFeedCrumbs caps total crumbs at MAX_CRUMBS and crumbs expire naturally", () => {
  const isWater = () => true;
  const shoal = createShoal({ count: 2, anchors: [{ x: 50, z: 50 }], seed: 1 });
  let now = 1000;
  for (let i = 0; i < 12; i++) {
    spawnFeedCrumbs(shoal, {
      from: { x: 0, y: 2, z: 0 },
      target: { x: 0, z: 0 },
      now,
      count: 6,
      isWater,
      rand: () => 0.5,
    });
  }
  assert.equal(shoal.crumbs.length, MAX_CRUMBS);
  stepShoal(shoal, 0.05, now + CRUMB_FLIGHT_MS + CRUMB_LIFE_MS + 500, { isWater });
  assert.equal(shoal.crumbs.length, 0, "expired crumbs cleaned up");
});

test("spawnFeedCrumbs rejects non-water targets and frozen winter mode still attracts koi to ice holes", () => {
  const isWater = (x, z) => x > -15 && x < 15 && z > -15 && z < 15;
  const shoal = createShoal({ count: 4, anchors: [{ x: 0, z: 0 }], seed: 5, isWater });
  const dry = spawnFeedCrumbs(shoal, {
    from: { x: 0, y: 2, z: 0 },
    target: { x: 99, z: 99 },
    now: 1000,
    isWater,
  });
  assert.equal(dry.length, 0, "dry target spawns no crumbs");

  let now = 1000;
  spawnFeedCrumbs(shoal, {
    from: { x: 0, y: 2, z: -10 },
    target: { x: 3, z: 0 },
    now,
    count: 5,
    isWater,
    rand: () => 0.5,
  });
  let nibbled = 0;
  for (let i = 0; i < 200; i++) {
    now += 50;
    stepShoal(shoal, 0.05, now, { isWater, frozen: true, onNibble: () => nibbled++ });
  }
  assert.ok(nibbled >= 2, `koi still swim to nibble crumbs in winter ice mode (nibbled=${nibbled})`);
});
