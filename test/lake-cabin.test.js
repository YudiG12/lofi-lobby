import { test } from "node:test";
import assert from "node:assert/strict";
import { CABIN_EXTERIOR, CABIN_INTERIOR, isCabinInteriorFree, isCabinPcSeat } from "../src/lake-cabin-layout.js";

test("cabin exterior dimensions and doorway approach are valid", () => {
  assert.ok(CABIN_EXTERIOR.w > 8 && CABIN_EXTERIOR.d > 6);
  assert.ok(CABIN_EXTERIOR.doorRange >= 2.5);
});

test("cabin interior spawn and walkways are free while furniture and walls block", () => {
  // Spacious room proportions
  assert.ok(CABIN_INTERIOR.w >= 34 && CABIN_INTERIOR.d >= 26 && CABIN_INTERIOR.wallH >= 10);
  // Spawn point at entrance and spacious walkways (center, foyer, hearth lounge, gaming floor) are walkable
  assert.equal(isCabinInteriorFree(CABIN_INTERIOR.entry.x, CABIN_INTERIOR.entry.z), true);
  assert.equal(isCabinInteriorFree(0, 0), true);
  assert.equal(isCabinInteriorFree(5.2, 8.0), true);
  assert.equal(isCabinInteriorFree(-11.2, -2.2), true);
  assert.equal(isCabinInteriorFree(5.2, 0.0), true);
  // Outside walls are blocked
  assert.equal(isCabinInteriorFree(-18, 0), false);
  assert.equal(isCabinInteriorFree(0, -14), false);
  // Hearth, TV stand, floor console, and main sofa block walking through them
  for (const id of ["hearth", "tv-stand", "console", "sofa-main", "sofa-side", "coffee-table"]) {
    const obs = CABIN_INTERIOR.obstacles.find((o) => o.id === id);
    assert.ok(obs, `obstacle ${id} exists`);
    assert.equal(isCabinInteriorFree(obs.x, obs.z), false, `${id} blocks movement`);
  }
  // PC desks on the west and east walls of the south wing block movement
  for (const id of ["pc-w1", "pc-w2", "pc-e1", "pc-e2"]) {
    const obs = CABIN_INTERIOR.obstacles.find((o) => o.id === id);
    assert.ok(obs, `obstacle ${id} exists`);
    assert.equal(isCabinInteriorFree(obs.x, obs.z), false, `${id} blocks movement`);
  }
  // The walkway from the door to the PC chairs stays open
  assert.equal(isCabinInteriorFree(-13, 6.5), true);
  assert.equal(isCabinInteriorFree(13, 6.5), true);
  assert.equal(isCabinInteriorFree(0, 8.0), true);
});

test("cabin interior has seats on both sofas, floor cushions and PC chairs within room bounds", () => {
  assert.equal(CABIN_INTERIOR.seats.length, 11);
  const b = CABIN_INTERIOR.bounds;
  for (const s of CABIN_INTERIOR.seats) {
    assert.ok(s.x >= b.minX && s.x <= b.maxX, `${s.id} x in bounds`);
    assert.ok(s.z >= b.minZ && s.z <= b.maxZ, `${s.id} z in bounds`);
    assert.ok(["up", "down", "left", "right"].includes(s.dir), `${s.id} valid dir`);
  }
});

test("isCabinPcSeat marks exactly the four PC stations", () => {
  const pc = CABIN_INTERIOR.seats.map((s, i) => (isCabinPcSeat(i) ? s.id : null)).filter(Boolean);
  assert.deepEqual(pc, ["pc-1", "pc-2", "pc-3", "pc-4"]);
  assert.equal(isCabinPcSeat(-1), false);
  assert.equal(isCabinPcSeat(99), false);
});
