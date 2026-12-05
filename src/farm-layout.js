// The farm: twelve beds inside a fence, a dirt path in from the town on the east, a shed, a well, a
// scarecrow, hay, two benches and a lamp, with pines around. Pure data (no three.js): src/farm.js
// builds it, the room checks reach with it, the tests check it.
import { T } from "./lake-layout.js"; // one ground tile, the same as the town's

export { T };
export const COLS = 17;
export const ROWS = 13;
export const BOUNDS = { minX: (-COLS * T) / 2, maxX: (COLS * T) / 2, minZ: (-ROWS * T) / 2, maxZ: (ROWS * T) / 2 };
export const PATH_ROW = 6; // the middle row (z = 0): the way in
export const BED = 3.4; // a bed's side
export const REACH = 2.8; // how close to a bed's middle you work on it

// 4 across, 3 down: the order is the number the room keeps them by
export const PLOTS = [-7, 0, 7].flatMap((z) => [-15, -9, -3, 3].map((x) => ({ x, z })));

// the closest bed within reach of (x, z): its number, or -1
export function plotAt(x, z, reach = REACH) {
  let best = -1,
    d = reach;
  PLOTS.forEach((p, i) => {
    const away = Math.hypot(p.x - x, p.z - z);
    if (away <= d) (best = i), (d = away);
  });
  return best;
}

// dirt: the way in from the east edge up to the garden's gate, and a yard in front of the shed
export const isDirt = (c, r) => (r === PATH_ROW && c >= 10) || (c >= 12 && c <= 14 && r >= 3 && r < PATH_ROW);

// the fence around the garden, open on the east where the path comes in
export const FENCE = { x0: -19, x1: 7.5, z0: -11.5, z1: 11, gate: [-2.4, 2.4] };

export function farmLayout() {
  const shed = { x: 17.5, z: -13, w: 8, d: 5 };
  const well = { x: 13, z: 7, w: 2.8, d: 2.8 };
  const scarecrow = { x: -17, z: -9.5, r: 0.5 };
  const lamp = { x: 10.5, z: -4.2, r: 0.9 };
  const hay = [
    { x: 21.5, z: -8.5 },
    { x: 23, z: -7 },
    { x: 11.5, z: -13.5 },
  ].map((h) => ({ ...h, w: 2, d: 1.6 }));
  const benches = [
    { x: 11, z: 12, face: "up", w: 4.8, d: 1.7 },
    { x: 19, z: 5.5, face: "down", w: 4.8, d: 1.7 },
  ];
  // posts and rails: each side of the fence as [from, to]
  const { x0, x1, z0, z1, gate } = FENCE;
  const runs = [
    [[x0, z0], [x1, z0]],
    [[x0, z1], [x1, z1]],
    [[x0, z0], [x0, z1]],
    [[x1, z0], [x1, gate[0]]],
    [[x1, gate[1]], [x1, z1]],
  ];
  // pines close the north, west and east edges (the way in stays open); the south stays low, since
  // trees there would stand between the camera and the garden, and starts past the edge
  const pines = [];
  const pine = (x, z, s = 1) => pines.push({ x, z, s, rot: (x * 7 + z * 3) % 6, r: 1.4 });
  for (let x = BOUNDS.minX - 8; x <= BOUNDS.maxX + 8; x += 4.4) {
    pine(x, BOUNDS.minZ + 0.6, 1.05);
    pine(x + 2, BOUNDS.minZ - 3.6, 1.2);
    pine(x, BOUNDS.maxZ + 4.5, 0.9);
  }
  for (let z = BOUNDS.minZ + 5; z <= BOUNDS.maxZ; z += 4.4) {
    pine(BOUNDS.minX + 1, z);
    pine(BOUNDS.minX - 3.6, z + 2, 1.2);
    if (Math.abs(z) > 5.5) pine(BOUNDS.maxX - 0.6, z), pine(BOUNDS.maxX + 3.8, z + 2, 1.2);
  }
  // tufts of flowers in the grass, outside the garden and off the path
  const flowers = [];
  for (let i = 0; i < 70; i++) {
    const x = 9 + ((i * 7.31) % (BOUNDS.maxX - 12)),
      z = BOUNDS.minZ + 3 + ((i * 11.17) % (ROWS * T - 6));
    if (Math.abs(z) > 2.5) flowers.push({ x, z, tint: i % 3 });
  }
  return { shed, well, scarecrow, lamp, hay, benches, seats: benches.map(({ x, z, face }) => ({ x, z, face })), runs, pines, flowers };
}

// collision without raycasts: the map's edges, the fence, and what stands on the grass
export function createBlocker(layout) {
  const boxes = [layout.shed, layout.well, ...layout.hay, ...layout.benches];
  const circles = [layout.scarecrow, layout.lamp, ...layout.pines];
  const walls = layout.runs.map(([[ax, az], [bx, bz]]) => ({ x: (ax + bx) / 2, z: (az + bz) / 2, w: Math.abs(bx - ax) + 0.3, d: Math.abs(bz - az) + 0.3 }));
  const inBox = (b, x, z, r) => Math.abs(x - b.x) < b.w / 2 + r && Math.abs(z - b.z) < b.d / 2 + r;
  return (x, z, rad) =>
    x - rad < BOUNDS.minX ||
    x + rad > BOUNDS.maxX ||
    z - rad < BOUNDS.minZ ||
    z + rad > BOUNDS.maxZ ||
    walls.some((b) => inBox(b, x, z, rad)) ||
    boxes.some((b) => inBox(b, x, z, rad)) ||
    circles.some((c) => Math.hypot(c.x - x, c.z - z) < c.r + rad);
}
