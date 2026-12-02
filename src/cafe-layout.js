// The Cafeteria: the inside of the small house on the left of the town (its front door is a door
// portal in src/scenes.js). One room seen from the front, like a dollhouse: a counter along the back
// wall, eight tables for two in two rows, and a laptop that opens on the table in front of whoever
// sits down. Everyone sits facing the room (and the camera), like at a coworking bench: someone
// with their back to the camera would hide their laptop. Pure data (no three.js): src/cafe.js
// builds it, the tests check it.

// the room's inside, in world units; the front wall (z = maxZ) is low, so the camera sees in
export const ROOM = { minX: -14, maxX: 14, minZ: -10, maxZ: 10 };
export const WALL_H = 8;
export const FRONT_H = 1.2;
// the glass door in the middle of the front wall (the way back to the town)
export const DOOR = { x: 0, z: ROOM.maxZ, w: 3.2 };

export const TABLE = { w: 4.8, d: 2.3, h: 2.35 };
export const CHAIR_Z = 1.6; // from a table's middle to the middle of the chairs on each side
// main.js (seatSpot) draws the two sitters of a seat entry SEAT_GAP to each side of it and
// SEAT_FORWARD in front of it, facing its way: the same numbers place the chairs and the laptops
export const SEAT_GAP = 1.1;
export const SEAT_FORWARD = 1.05;

// eight tables in two rows, four on each side of the aisle from the door to the counter
const COLUMNS = [-10.6, -4.6, 4.6, 10.6];
export const TABLES = [-2, 4.5].flatMap((z) => COLUMNS.map((x) => ({ x, z })));

// Where people sit, as the town's benches do it: each entry is two seats side by side (seat id =
// entry * 2 + side), here the two chairs behind a table, facing the camera.
// 8 tables x 2 = 16 seats (0..15), the number worker/index.js allows here (SCENE_SEATS); past 15
// the town's numbers are its rides.
export const SEATS = TABLES.map((t) => ({ x: t.x, z: t.z - CHAIR_Z - SEAT_FORWARD, face: "down" }));
export const SEAT_COUNT = SEATS.length * 2;

const FACE_Z = { down: 1, up: -1 };
/**
 * Where a seat's sitter is, and where their laptop goes on the table in front of them.
 * The same sums as main.js's seatSpot, for the "down" and "up" faces used here.
 * @param {number} id seat id, 0..SEAT_COUNT-1
 * @returns {{x: number, z: number, face: string, laptop: {x: number, z: number, rot: number}, table: number}}
 */
export function seatInfo(id) {
  const e = SEATS[id >> 1];
  const fz = FACE_Z[e.face];
  const side = id & 1 ? 1 : -1;
  const x = e.x - fz * side * SEAT_GAP;
  const z = e.z + fz * SEAT_FORWARD;
  const table = id >> 1;
  // on the table, a little in from the sitter's edge; rot turns its screen toward the sitter
  const laptop = { x, z: TABLES[table].z - fz * 0.45, rot: fz > 0 ? Math.PI : 0 };
  return { x, z, face: e.face, laptop, table };
}

// the counter along the back wall, and what else stands on the floor (boxes: middle, width, depth)
export const COUNTER = { x: -5, z: -7.6, w: 14, d: 2.2, h: 2.7 };
export const SHELF = { x: 11.6, z: -8.9, w: 4, d: 1.6 }; // bookshelf in the back right corner
export const PLANTS = [
  { x: -12.6, z: 8.6 },
  { x: 12.6, z: 8.6 },
  { x: 6.6, z: -8.6 },
  { x: -13, z: -5.4 },
];

// The waiter keeps the till, at the counter's right end (src/cafe.js puts the till there): you order a
// coffee standing in front of it, in the aisle from the door
export const TILL_X = -0.6;
export const ORDER_SPOT = { x: TILL_X, z: COUNTER.z + COUNTER.d / 2 + 0.9 };
// the Christmas tree, only while it's Christmas: at the back, right of the counter, under the window
export const TREE = { x: 4.4, z: -8.4, r: 1.3 };
// the "hoje estou..." chalkboard on the back wall, under the neon, between the plant and the bookshelf;
// E opens it from within CHALK_NEAR of its foot
export const CHALKBOARD = { x: 8.45, z: ROOM.minZ, w: 2, y: 1.4, h: 1.8 };
export const CHALK_NEAR = 4;

// Everything you can't walk through, as boxes { x, z, w, d } (tables include their chairs)
export function solids() {
  return [
    COUNTER,
    SHELF,
    // from the chairs' backs to the table's front edge
    ...TABLES.map((t) => ({ x: t.x, z: t.z + (TABLE.d / 2 - CHAIR_Z - 0.6) / 2, w: TABLE.w, d: TABLE.d / 2 + CHAIR_Z + 0.6 })),
    ...PLANTS.map((p) => ({ ...p, w: 1.4, d: 1.4 })),
  ];
}

/**
 * @param {{ tree?: () => boolean }} [o] tree: the Christmas tree is up (no invisible tree to bump into)
 * @returns {(x: number, z: number, rad: number) => boolean} true where a body of that radius can't stand
 */
export function createBlocker({ tree = () => false } = {}) {
  const boxes = solids();
  return (x, z, rad) => {
    if (x - rad < ROOM.minX || x + rad > ROOM.maxX || z - rad < ROOM.minZ || z + rad > ROOM.maxZ) return true;
    if (tree() && Math.hypot(x - TREE.x, z - TREE.z) < TREE.r + rad) return true;
    return boxes.some((b) => Math.abs(x - b.x) < b.w / 2 + rad && Math.abs(z - b.z) < b.d / 2 + rad);
  };
}
