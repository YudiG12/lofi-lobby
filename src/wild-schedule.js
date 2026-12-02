// Wild Pokémon: where they hide. No three.js here, so the worker can import it too.
import { HOME } from "./scenes.js";
import { lakeLayout } from "./lake-layout.js";
import { POND_GROVE } from "./town-pond.js";

// a Pokémon hides just north of its tree (the camera never turns, so north is always behind): the
// small pines around the town's pond (the big ones are the edges of the world, and nobody reaches the
// island's) and the Lago's round trees
export const SPOTS = [
  ...POND_GROVE.map(([x, z]) => ({ scene: HOME, x, z })),
  ...lakeLayout().roundTrees.map(({ x, z }) => ({ scene: "lago", x, z })),
];
