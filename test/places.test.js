import { test } from "node:test";
import assert from "node:assert/strict";
import { placeAt, pickPlace, PLACES, POND_FROM, PARK_FROM } from "../src/places.js";
import { SCENES, HOME } from "../src/scenes.js";
import { POND, SOUTH } from "../src/town-pond.js";
import { FAIR_SIGN } from "../src/fair-sign.js";

const id = (scene, x, z) => placeAt(scene, x, z)?.id;

test("the town's spawn is on the main street", () => {
  const { x, z } = SCENES[HOME].spawn;
  assert.deepEqual(placeAt(HOME, x, z), { id: "street", name: "Main Street", scene: "Lofi Lobby" });
});

test("where you arrive from the Lago is the main street", () => {
  const back = SCENES.lago.portals.find((p) => p.to === HOME).arrive;
  assert.equal(id(HOME, back.x, back.z), "street");
});

test("the whole pond, island and both ways down its sides are the pond", () => {
  for (const l of POND.lobes) assert.equal(id(HOME, l.x, l.z), "pond", `lobe at ${l.z}`);
  assert.equal(id(HOME, POND.island.x, POND.island.z), "pond");
  for (const p of SOUTH.paths.slice(0, 2)) assert.equal(id(HOME, (p.x0 + p.x1) / 2, (POND.keep.z0 + PARK_FROM) / 2), "pond");
  // its water from the top edge to the southernmost lobe
  assert.ok(POND_FROM < POND.keep.z0);
  assert.ok(Math.max(...POND.lobes.map((l) => l.z + l.rz)) < PARK_FROM);
});

test("the fair's terrace, past its sign, is Lofi Park", () => {
  assert.equal(PARK_FROM, FAIR_SIGN.z, "the park starts at its sign");
  assert.equal(id(HOME, FAIR_SIGN.x, FAIR_SIGN.z), "park");
  assert.equal(id(HOME, FAIR_SIGN.x, FAIR_SIGN.z - 0.1), "pond");
  assert.equal(placeAt(HOME, 0, 76).name, "Lofi Park");
  assert.equal(id(HOME, 0, SOUTH.z1), "park"); // the last row of ground
});

test("the Lago is one place, named like its scene", () => {
  assert.deepEqual(placeAt("lago", SCENES.lago.spawn.x, SCENES.lago.spawn.z), { id: "lago", name: "Lago", scene: "" });
  assert.equal(id("lago", -40, -40), "lago");
});

test("nothing for a scene that doesn't exist or a spot that isn't a number", () => {
  for (const s of ["", "nope", "__proto__", undefined]) assert.equal(placeAt(s, 0, 0), null);
  assert.equal(placeAt(HOME, NaN, 0), null);
  assert.equal(placeAt(HOME, 0, Infinity), null);
});

// ---- the plan itself: so a new place is added the right way ----

test("places are only listed for real scenes, and every list ends with the rest of its scene", () => {
  for (const [scene, list] of Object.entries(PLACES)) {
    assert.ok(SCENES[scene], `${scene} is a scene`);
    assert.ok(list.length > 0, scene);
    assert.equal(list.at(-1).box, undefined, `the last place of ${scene} has no box, so every spot has a name`);
    for (const p of list.slice(0, -1)) assert.ok(p.box, `${p.id} has a box (only the last one is the rest)`);
  }
});

test("every place has a name and a box with its sides in order", () => {
  for (const list of Object.values(PLACES))
    for (const p of list) {
      assert.match(p.id, /^[a-z][a-z0-9-]*$/, p.id);
      assert.ok(typeof p.name === "string" && p.name.trim() && p.name.length <= 24, `${p.id}: a short name`);
      if (!p.box) continue;
      for (const k of Object.keys(p.box)) assert.ok(["x0", "x1", "z0", "z1"].includes(k), `${p.id}: ${k}`);
      for (const v of Object.values(p.box)) assert.ok(Number.isFinite(v), `${p.id}: a number`);
      if ("x0" in p.box && "x1" in p.box) assert.ok(p.box.x0 < p.box.x1, `${p.id}: x0 < x1`);
      if ("z0" in p.box && "z1" in p.box) assert.ok(p.box.z0 < p.box.z1, `${p.id}: z0 < z1`);
    }
});

test("ids are unique in the whole game, scenes included", () => {
  const ids = [...Object.values(PLACES).flat().map((p) => p.id), ...Object.keys(SCENES)];
  assert.equal(new Set(ids).size, ids.length);
});

test("no place is hidden behind one listed before it", () => {
  // a place every spot of which is already taken by the ones above it would never show
  for (const list of Object.values(PLACES))
    list.forEach((p, i) => {
      const b = p.box || {};
      const x = Number.isFinite(b.x0) && Number.isFinite(b.x1) ? (b.x0 + b.x1) / 2 : (b.x0 ?? b.x1 ?? 0) + (Number.isFinite(b.x0) ? 0.5 : -0.5);
      const z = Number.isFinite(b.z0) && Number.isFinite(b.z1) ? (b.z0 + b.z1) / 2 : (b.z0 ?? b.z1 ?? 0) + (Number.isFinite(b.z0) ? 0.5 : -0.5);
      assert.equal(pickPlace(list, x, z)?.id, p.id, `${p.id} shows somewhere`);
    });
});

test("a small place listed first wins inside a bigger one", () => {
  // how a future place would sit in the town: a tavern on the main street
  const list = [
    { id: "tavern", name: "The Tavern", box: { x0: -30, x1: -20, z0: -10, z1: 0 } },
    ...PLACES.lobby,
  ];
  assert.equal(pickPlace(list, -25, -5).id, "tavern");
  assert.equal(pickPlace(list, 0, -5).id, "street");
  assert.equal(pickPlace(list, -25, 40).id, "pond");
});

test("a scene with no list of places is one place, named like the scene", () => {
  for (const [id, s] of Object.entries(SCENES)) if (!Object.hasOwn(PLACES, id)) assert.equal(placeAt(id, 0, 0).name, s.name);
});
