// Wild Pokémon: where they hide. No three.js here, so the worker can import it too.
import { HOME } from "./scenes.js";
import { lakeLayout } from "./lake-layout.js";

// the small pines around the town's pond (POND_GROVE in src/main.js), not the island's: nobody
// reaches it, and in December it is the Christmas tree. The big pines are the edges of the world.
const TOWN_PINES = [[-15.5, 26.5], [-27.6, 33], [27.6, 33.5], [-27.6, 43.5], [27.6, 44], [-27.6, 54], [27.6, 54.5]];

// a Pokémon hides just north of its tree (the camera never turns, so north is always behind)
export const SPOTS = [
  ...TOWN_PINES.map(([x, z]) => ({ scene: HOME, x, z })),
  ...lakeLayout().roundTrees.map(({ x, z }) => ({ scene: "lago", x, z })),
];
