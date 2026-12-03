// The town's pond and the land south of it, as a plan on the town's ground grid. No three.js here, so
// the tests read the same plan the town is built from (src/main.js, reshapeTown).
//
// The town model's ground is square tiles (TILE wide). The pond is the tiles whose centre falls in a
// few overlapping ellipses: one lobe under the old rectangle (its straight top edge stays, facing
// the benches on the road), a wide body below it and two smaller lobes, so the shore reads as a
// shore and not a pool. A small island with a pine sits in it, out of reach. The town goes on south
// past the pond: a sand way down each side, and the fair on a terrace at the bottom, framed by a sand walk.

export const TILE = 100 / 39; // the model's tile, once the town is scaled to 100 long

export const POND = {
  // the old pond's rectangle (the model's), kept as water so its top edge stays where it was
  keep: { x0: -10.3, x1: 10.3, z0: 24.4, z1: 37.2 },
  lobes: [
    { x: 0, z: 32.5, rx: 14, rz: 7.5 },
    { x: 0, z: 45, rx: 17.5, rz: 10.5 },
    { x: -10, z: 52, rx: 7.5, rz: 6 },
    { x: 10, z: 51.5, rx: 7.5, rz: 6.5 },
  ],
  island: { x: 4, z: 45, rx: 3.2, rz: 2.4 },
  waterY: 0.95, // the surface, a little under the grass (1.28)
  bedY: 0.05,
};

// how far south the town now goes (the model ends at 50), and the band of sand paths
export const SOUTH = {
  z1: 96, // the last row of ground
  // a wide way down each side of the pond, from the road in front of the houses to the fair (the town
  // is busy: there must always be room to walk by the water), and a sand frame around the fair's terrace
  paths: [
    { x0: -24.5, x1: -19.5, z0: 19.3, z1: 62.5 },
    { x0: 19.5, x1: 24.5, z0: 19.3, z1: 62.5 },
    { x0: -29, x1: 29, z0: 62.5, z1: 65.5 }, // its top, along the pond's south shore
    { x0: -29, x1: 29, z0: 88, z1: 91 }, // its bottom, behind the station
    { x0: -29, x1: -25.5, z0: 62.5, z1: 91 },
    { x0: 25.5, x1: 29, z0: 62.5, z1: 91 },
  ],
};

// Where anyone can walk in the town: its ground, less a strip along its edges where the town's edge
// stands (stretches of fence, rocks and trees, src/town-edge-layout.js: they used to be rows of pines,
// whose height was the wall), and the dirt path out at the top to the Lago (its portal, src/scenes.js).
export const WALK = { x0: -31, x1: 31, z0: -44.6, z1: 94.4 };
export const NORTH_GATE = { x0: -3.2, x1: 3.2, z0: -50 };
// the road to the farm leaves the town west through here (its portal, src/scenes.js): no edge across it
export const WEST_GATE = { z0: 13.5, z1: 22.5 };
/** @returns {boolean} (x, z) is where a trainer (its centre) may stand, as far as the town's edge goes */
export const walkable = (x, z) =>
  (x >= WALK.x0 && x <= WALK.x1 && z >= WALK.z0 && z <= WALK.z1) ||
  (x >= NORTH_GATE.x0 && x <= NORTH_GATE.x1 && z >= NORTH_GATE.z0 && z <= WALK.z1);

// the town model's tile grid once it is scaled and centred (src/main.js, prepareTown): a tile's corner
// at the origin in x, and half a tile off it in z. The room uses it to know the pond without the model.
export const TOWN_GRID = { x0: 0, z0: -TILE / 2, size: TILE };

const inEllipse = (x, z, e) => ((x - e.x) / e.rx) ** 2 + ((z - e.z) / e.rz) ** 2 < 1;
const inBox = (x, z, b) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1;

/** @returns {boolean} a tile centred at (x, z) is part of the pond (water or the island) */
export const pondTile = (x, z) => inBox(x, z, POND.keep) || POND.lobes.some((l) => inEllipse(x, z, l));
/** @returns {boolean} a tile centred at (x, z) is the island's */
export const islandTile = (x, z) => inEllipse(x, z, POND.island);
/** @returns {boolean} a tile centred at (x, z) is sand path */
export const pathTile = (x, z) => SOUTH.paths.some((p) => inBox(x, z, p));

/**
 * The pond on a grid: which tiles are water and which are the island.
 * @param {{x0: number, z0: number, size: number}} grid a tile corner and the tile size
 * @returns {{size: number, x0: number, z0: number, water: Set<string>, island: Set<string>,
 *   key(i: number, j: number): string, cell(x: number, z: number): [number, number],
 *   center(i: number, j: number): [number, number], inside(x: number, z: number): boolean,
 *   wet(x: number, z: number): boolean, distance(x: number, z: number): number,
 *   nearest(x: number, z: number): {x: number, z: number, d: number},
 *   box: {x0: number, x1: number, z0: number, z1: number}, deep: string[]}}
 */
export function pondPlan(grid) {
  const { size, x0, z0 } = grid; // any tile's corner: the cells count from it, negative on one side
  const key = (i, j) => `${i},${j}`;
  const cell = (x, z) => [Math.floor((x - x0) / size), Math.floor((z - z0) / size)];
  const center = (i, j) => [x0 + (i + 0.5) * size, z0 + (j + 0.5) * size];
  const water = new Set(),
    island = new Set();
  const box = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
  const [i0] = cell(-40, 0),
    [i1] = cell(40, 0),
    [, j0] = cell(0, 15),
    [, j1] = cell(0, 70);
  for (let i = i0; i <= i1; i++)
    for (let j = j0; j <= j1; j++) {
      const [x, z] = center(i, j);
      if (!pondTile(x, z)) continue;
      (islandTile(x, z) ? island : water).add(key(i, j));
      box.x0 = Math.min(box.x0, x - size / 2);
      box.x1 = Math.max(box.x1, x + size / 2);
      box.z0 = Math.min(box.z0, z - size / 2);
      box.z1 = Math.max(box.z1, z + size / 2);
    }
  const has = (set, x, z) => set.has(key(...cell(x, z)));
  // water tiles with water all around: where a fish can jump without landing on the shore
  const deep = [...water].filter((k) => {
    const [i, j] = k.split(",").map(Number);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (!water.has(key(i + a, j + b))) return false;
    return true;
  });
  // the closest point of water to (x, z), and how far it is (0 on the water)
  const nearest = (x, z) => {
    let best = { x, z, d: Infinity };
    for (const k of water) {
      const [i, j] = k.split(",").map(Number);
      const [cx, cz] = center(i, j);
      const px = Math.max(cx - size / 2, Math.min(cx + size / 2, x)),
        pz = Math.max(cz - size / 2, Math.min(cz + size / 2, z));
      const d = Math.hypot(px - x, pz - z);
      if (d < best.d) best = { x: px, z: pz, d };
    }
    return best;
  };
  return {
    size, x0, z0, water, island, key, cell, center, box, deep, nearest,
    inside: (x, z) => has(water, x, z) || has(island, x, z),
    wet: (x, z) => has(water, x, z),
    distance: (x, z) => (has(water, x, z) ? 0 : nearest(x, z).d),
  };
}
