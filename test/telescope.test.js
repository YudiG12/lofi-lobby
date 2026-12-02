import { test } from "node:test";
import assert from "node:assert/strict";
import {
  SKY_W,
  SKY_H,
  VIEW_SIZE,
  ZOOM_LEVELS,
  SKY_PLANETS,
  CONSTELLATIONS,
  EASTER_EGGS,
  ALL_CATALOG,
  STORAGE_KEY,
  skySector,
  clampCam,
  entryCenter,
  skyToCoords,
  dynamicObjectPos,
  findTargetAt,
  edgeKey,
  createDiscoveryStore,
} from "../src/telescope-data.js";

test("expanded celestial catalog has 38 unique wonders across planets, constellations, and 26 easter eggs", () => {
  assert.equal(SKY_W, 3600);
  assert.equal(SKY_H, 1600);
  assert.equal(SKY_PLANETS.length, 6);
  assert.equal(CONSTELLATIONS.length, 6);
  assert.equal(EASTER_EGGS.length, 26);
  assert.equal(ALL_CATALOG.length, 38);

  const ids = new Set();
  for (const item of ALL_CATALOG) {
    assert.ok(item.id && item.name && item.lore && item.hint, `${item.id} has metadata`);
    assert.equal(ids.has(item.id), false, `duplicate id ${item.id}`);
    ids.add(item.id);

    const center = entryCenter(item);
    assert.ok(center.x >= 60 && center.x <= SKY_W - 60, `${item.id} x inside universe bounds`);
    assert.ok(center.y >= 60 && center.y <= SKY_H - 60, `${item.id} y inside universe bounds`);
    assert.match(skySector(center.x, center.y), /^[A-F][1-4]$/);
  }

  for (const expected of [
    "moon", "saturn", "jupiter", "mars", "neptune", "emerald-galaxy",
    "crux", "orion", "cassiopeia", "ursa-minor", "capybara", "triforce",
    "rayquaza", "ganeko-beacon", "tardis", "death-star", "nyan-cat", "astronaut", "ufo", "wormhole",
    "space-invader", "asteroids-ship", "luma-starbit", "kirby-warp", "space-core", "outer-wilds",
    "space-whale", "cosmic-hourglass", "all-seeing-eye", "yggdrasil",
    "russells-teapot", "space-car", "red-balloon", "stop-sign", "dead-pixel",
    "star-jellyfish", "cosmic-serpent", "great-atuin",
  ]) {
    assert.ok(ids.has(expected), `missing expected entry ${expected}`);
  }

  const probe = EASTER_EGGS.find((e) => e.id === "ganeko-beacon");
  assert.match(probe.lore, /yudiganeko/i);
  assert.match(probe.lore, /ganeko\.dev/i);
});

test("constellations have valid star coordinates and unique undirected edges", () => {
  for (const c of CONSTELLATIONS) {
    assert.ok(c.stars.length >= 4, `${c.id} has stars`);
    assert.ok(c.edges.length >= 3, `${c.id} has edges`);
    const seenEdges = new Set();
    for (const s of c.stars) {
      assert.ok(s.x > 0 && s.x < SKY_W, `${c.id} star x in bounds`);
      assert.ok(s.y > 0 && s.y < SKY_H, `${c.id} star y in bounds`);
    }
    for (const [a, b] of c.edges) {
      assert.ok(a >= 0 && a < c.stars.length && b >= 0 && b < c.stars.length && a !== b, `${c.id} valid edge`);
      const k = edgeKey(a, b);
      assert.equal(seenEdges.has(k), false, `${c.id} no duplicate edge ${k}`);
      seenEdges.add(k);
    }
  }
});

test("clampCam prevents viewport/backdrop desync across all zoom levels and skyToCoords formats sector & RA/DEC", () => {
  for (const z of ZOOM_LEVELS) {
    const half = VIEW_SIZE / (2 * z);
    const tl = clampCam(-500, -500, z);
    assert.equal(tl.x, half);
    assert.equal(tl.y, half);
    const br = clampCam(SKY_W + 500, SKY_H + 500, z);
    assert.equal(br.x, SKY_W - half);
    assert.equal(br.y, SKY_H - half);
  }

  assert.equal(skySector(10, 10), "A1");
  assert.equal(skySector(SKY_W - 10, SKY_H - 10), "F4");

  const c0 = skyToCoords(0, SKY_H / 2);
  assert.equal(c0.ra, "00h 00m");
  assert.equal(c0.dec, "+00°");
  assert.equal(c0.sector, "A3");
});

test("findTargetAt locates planets, constellation stars, drifting easter eggs, and macro illusions", () => {
  const moon = SKY_PLANETS.find((p) => p.id === "moon");
  assert.equal(findTargetAt(moon.x + 5, moon.y - 4, 1, 0)?.entry.id, "moon");

  const crux = CONSTELLATIONS.find((c) => c.id === "crux");
  const hitStar = findTargetAt(crux.stars[0].x + 2, crux.stars[0].y - 2, 1, 0);
  assert.equal(hitStar?.kind, "star");
  assert.equal(hitStar?.entry.id, "crux");

  const ray = EASTER_EGGS.find((e) => e.id === "rayquaza");
  const rayPos = dynamicObjectPos(ray, 4.2);
  assert.equal(findTargetAt(rayPos.x, rayPos.y, 1.8, 4.2)?.entry.id, "rayquaza");

  const whale = EASTER_EGGS.find((e) => e.id === "space-whale");
  assert.equal(findTargetAt(whale.x + 20, whale.y - 10, 0.5, 0)?.entry.id, "space-whale");

  const deadPixel = EASTER_EGGS.find((e) => e.id === "dead-pixel");
  assert.equal(findTargetAt(deadPixel.x, deadPixel.y, 2.8, 0)?.entry.id, "dead-pixel");
});

test("createDiscoveryStore persists discoveries and wishes safely and ignores invalid data", () => {
  const mem = new Map();
  const mockStorage = {
    getItem: (k) => (mem.has(k) ? mem.get(k) : null),
    setItem: (k, v) => mem.set(k, String(v)),
  };

  const s1 = createDiscoveryStore(mockStorage);
  assert.equal(s1.total(), 38);
  assert.equal(s1.discover("nonexistent-id"), false);
  assert.equal(s1.discover("rayquaza"), true);
  assert.equal(s1.discover("rayquaza"), false);
  assert.equal(s1.discover("ganeko-beacon"), true);
  assert.equal(s1.discover("space-whale"), true);
  assert.equal(s1.addWish(), 1);

  const s2 = createDiscoveryStore(mockStorage);
  assert.equal(s2.count(), 3);
  assert.equal(s2.has("space-whale"), true);
  assert.equal(s2.wishes(), 1);

  mockStorage.setItem(STORAGE_KEY, "{broken json");
  assert.equal(createDiscoveryStore(mockStorage).count(), 0);
});
