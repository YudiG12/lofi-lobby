// Places: the parts of a scene that get their name on the screen when you walk into them, like the
// old top-down games. No three.js here, so the tests read the same plan the game uses.
//
// Adding a place:
// - A new scene (src/scenes.js) needs nothing here: a scene with no list below is one place, named
//   like the scene (the Lago).
// - A new part of a scene: one line in its list, with a box in that scene's coordinates (world units,
//   z grows southward). A side left out of the box is open, so { z0: 60 } is everything south of 60.
//   The first place whose box holds you wins: put a small place before the bigger one around it (a
//   tavern on the main street goes above "street"). The last place has no box: the rest of the scene.
// - An id is unique in the whole game (a place shown a minute ago stays quiet, by its id).

import { POND } from "./town-pond.js";
import { SCENES, isScene } from "./scenes.js";

// where each part of the town starts, going south (the town runs north to south: the houses on the main
// street, where everyone starts; the pond in the middle; the fair's terrace at the bottom)
export const POND_FROM = POND.keep.z0 - 3.4; // the benches on the road look at the water from here
export const PARK_FROM = 60.6; // past the LOFI PARK sign (FAIR_SIGN.z in src/fair-sign.js, which needs three.js; a test keeps them equal)

/** @type {Record<string, { id: string, name: string, box?: { x0?: number, x1?: number, z0?: number, z1?: number } }[]>} */
export const PLACES = {
  lobby: [
    { id: "park", name: "Lofi Park", box: { z0: PARK_FROM } },
    { id: "pond", name: "The Pond", box: { z0: POND_FROM } },
    { id: "street", name: "Main Street" }, // the rest of the town
  ],
  onsen: [
    { id: "onsen-ryokan", name: "Ryokan", box: { x0: -16, x1: 14, z0: -26.5, z1: -12 } },
    { id: "onsen-cove", name: "Maple Cove", box: { x0: 15 } },
    { id: "onsen-springs", name: "Hot Springs" },
  ],
};

const inBox = (b, x, z) => !b || ((b.x0 ?? -Infinity) <= x && x < (b.x1 ?? Infinity) && (b.z0 ?? -Infinity) <= z && z < (b.z1 ?? Infinity));

/** The first place of a list whose box holds (x, z), or null. */
export const pickPlace = (list, x, z) => list.find((p) => inBox(p.box, x, z)) || null;

/**
 * The place at (x, z) in a scene.
 * @returns {{ id: string, name: string, scene: string } | null} scene: the scene's own name, shown under a part of it
 */
export function placeAt(scene, x, z) {
  if (!isScene(scene) || !Number.isFinite(x) || !Number.isFinite(z)) return null;
  const list = Object.hasOwn(PLACES, scene) ? PLACES[scene] : null;
  if (!list) return { id: scene, name: SCENES[scene].name, scene: "" }; // the whole scene is one place
  const p = pickPlace(list, x, z);
  return p && { id: p.id, name: p.name, scene: SCENES[scene].name };
}
