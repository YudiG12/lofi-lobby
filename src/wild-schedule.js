// Wild Pokémon: where they hide, and which one shows up when. Everything comes from the room's clock
// (roomNow()), like the jumping fish, so every browser sees the same one at the same second with no
// message. No three.js here, so the worker can import it too.
import { HOME } from "./scenes.js";
import { lakeLayout } from "./lake-layout.js";
import { POND_GROVE, TOWN_GRID, pondPlan } from "./town-pond.js";

// a Pokémon hides just north of its tree (the camera never turns, so north is always behind): the
// small pines around the town's pond (the big ones are the edges of the world, and nobody reaches the
// island's) and the Lago's round trees, but the one by the south edge: the edge's pines stand between
// it and the camera
export const SPOTS = [
  ...POND_GROVE.map(([x, z]) => ({ scene: HOME, x, z })),
  ...lakeLayout()
    .roundTrees.filter(({ z }) => z < 30)
    .map(({ x, z }) => ({ scene: "lago", x, z })),
];
// Magikarp comes up in the town's pond, from a tile with water all around it
const pond = pondPlan(TOWN_GRID);
export const WATER_SPOTS = pond.deep.map((k) => {
  const [x, z] = pond.center(...k.split(",").map(Number));
  return { scene: HOME, x, z };
});

export const WINDOW_MS = 45_000; // at most one Pokémon in each stretch this long
export const CHANCE = 0.6; // the share of stretches that have one
// weight: how many tickets each one has in the draw
export const SPECIES = [
  { id: "pidgey", weight: 6 },
  { id: "zigzagoon", weight: 6 },
  { id: "yamper", weight: 5 },
  { id: "eevee", weight: 4 },
  { id: "magikarp", weight: 4, water: true },
  { id: "snorlax", weight: 2, walks: true },
  { id: "celebi", weight: 1 }, // the forest's guardian: the rarest
];
const TICKETS = SPECIES.reduce((n, s) => n + s.weight, 0);
// what it does, in order, and for how long (ms)
export const TREE_PHASES = [["rustle", 1500], ["come-out", 600], ["out", 6000], ["go-back", 1500]]; // hops out, walks back
export const WALK_PHASES = [["rustle", 1500], ["come-out", 2500], ["out", 6000], ["go-back", 2500]]; // Snorlax takes his time
export const WATER_PHASES = [["rise", 500], ["splash", 4000], ["sink", 500]];
export const phasesOf = (id) => {
  const species = SPECIES.find((s) => s.id === id);
  return species.water ? WATER_PHASES : species.walks ? WALK_PHASES : TREE_PHASES;
};
const lengthOf = (phases) => phases.reduce((n, [, ms]) => n + ms, 0);

// catHash from src/main.js, copied: the worker cannot import main.js
export function hash(a, b) {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b ^ 0xc2b2ae35, 0x27d4eb2f);
  h ^= h >>> 16;
  h = Math.imul(h, 0x7feb352d);
  h ^= h >>> 15;
  h = Math.imul(h, 0x846ca68b);
  h ^= h >>> 16;
  return h >>> 0;
}

/** @returns the Pokémon of stretch k (k = floor(roomNow() / WINDOW_MS)), or null if it has none */
export function sightingOf(k) {
  const roll = (n) => hash(k, n) / 2 ** 32; // 0 <= roll < 1, the same everywhere
  if (roll(1) >= CHANCE) return null;
  let ticket = Math.floor(roll(2) * TICKETS),
    i = 0;
  while (ticket >= SPECIES[i].weight) ticket -= SPECIES[i++].weight;
  const species = SPECIES[i];
  const spots = species.water ? WATER_SPOTS : SPOTS;
  const phases = phasesOf(species.id);
  const length = lengthOf(phases);
  const start = k * WINDOW_MS + Math.floor(roll(4) * (WINDOW_MS - length)); // over before the next stretch
  return { k, species: species.id, spot: spots[Math.floor(roll(3) * spots.length)], phases, start, end: start + length };
}

/** @returns what the sighting is doing at room time t, and how far into it (0..1), or null while hidden */
export function phaseAt(sighting, t) {
  if (!sighting || t < sighting.start || t >= sighting.end) return null;
  let at = t - sighting.start;
  for (const [name, ms] of sighting.phases) {
    if (at < ms) return { name, u: at / ms };
    at -= ms;
  }
  return null;
}
