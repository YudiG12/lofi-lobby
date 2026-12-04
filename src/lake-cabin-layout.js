// Pure layout & collision data for the Lakeside Wooden Cabin (exterior & interior).
// Zero three.js imports so both unit tests and the Cloudflare Worker can use it directly.

export const CABIN_EXTERIOR = {
  // Footprint on the south-southwest grassy shore of the Lago, facing north-east toward the lake/waterfalls.
  w: 11.6,
  d: 9.2,
  porchDepth: 3.2,
  // Proposed spot in the Lago (south-west shore, clear of tables, path, and water)
  lakeCol: 5.5,
  lakeRow: 20.8,
  doorOffset: { x: 0, z: 6.4 },
  doorRange: 3.2,
};

export const CABIN_INTERIOR = {
  w: 36,
  d: 28,
  wallH: 11.2,
  // Walkable rectangle inside the cabin walls
  bounds: { minX: -16.6, maxX: 16.6, minZ: -12.4, maxZ: 12.6 },
  // Where players spawn when entering and where "press E to leave" triggers
  entry: { x: 0, z: 11.2, dir: "up" },
  exitRange: 3.4,
  // Solid furniture collision boxes (centered at x, z with width w and depth d)
  obstacles: [
    { id: "hearth", x: -15.4, z: -2.6, w: 3.8, d: 5.8 },
    { id: "firewood", x: -15.8, z: 3.6, w: 2.4, d: 2.8 },
    { id: "tv-stand", x: 5.2, z: -11.6, w: 6.4, d: 2.8 },
    { id: "console", x: 4.5, z: -7.2, w: 3.6, d: 1.8 },
    { id: "coffee-table", x: -6.8, z: -2.2, w: 4.2, d: 2.6 },
    { id: "sofa-main", x: 5.2, z: 3.8, w: 8.4, d: 2.8 },
    { id: "sofa-side", x: 14.6, z: -1.8, w: 2.8, d: 6.4 },
    { id: "plant-corner", x: 15.2, z: -11.2, w: 2.2, d: 2.2 },
    // PC desks in the south wing: two on the west wall, two on the east wall
    { id: "pc-w1", x: -15.05, z: 6.5, w: 0.95, d: 1.75 },
    { id: "pc-w2", x: -15.05, z: 10.5, w: 0.95, d: 1.75 },
    { id: "pc-e1", x: 15.05, z: 6.5, w: 0.95, d: 1.75 },
    { id: "pc-e2", x: 15.05, z: 10.5, w: 0.95, d: 1.75 },
  ],
  // Sit spots inside the cabin: main sofa (3), side sofa (2), and 2 floor cushions by the console
  seats: [
    // Main wooden sofa facing the TV & console
    { id: "sofa-main-l", x: 2.8, y: 1.05, z: 3.3, dir: "up" },
    { id: "sofa-main-c", x: 5.2, y: 1.05, z: 3.3, dir: "up" },
    { id: "sofa-main-r", x: 7.6, y: 1.05, z: 3.3, dir: "up" },
    // Side loveseat facing the hearth & rug
    { id: "sofa-side-n", x: 13.9, y: 1.05, z: -3.0, dir: "left" },
    { id: "sofa-side-s", x: 13.9, y: 1.05, z: -0.6, dir: "left" },
    // Floor cushions right in front of the game console (sit here to play)
    { id: "cushion-p1", x: 3.4, y: 0.38, z: -3.2, dir: "up", play: true },
    { id: "cushion-p2", x: 7.0, y: 0.38, z: -3.2, dir: "up", play: true },
    // PC desks in the south wing: two on the west wall, two on the east wall
    { id: "pc-1", x: -14.0, y: 0.55, z: 6.5, dir: "left" },
    { id: "pc-2", x: -14.0, y: 0.55, z: 10.5, dir: "left" },
    { id: "pc-3", x: 14.0, y: 0.55, z: 6.5, dir: "right" },
    { id: "pc-4", x: 14.0, y: 0.55, z: 10.5, dir: "right" },
  ],
};

// numeric seat index -> true for the four PC stations (pc-1..pc-4)
export function isCabinPcSeat(index) {
  return typeof CABIN_INTERIOR.seats[index]?.id === "string" && CABIN_INTERIOR.seats[index].id.startsWith("pc-");
}

// numeric seat index -> true for the floor cushions by the game console
export function isCabinGameSeat(index) {
  return typeof CABIN_INTERIOR.seats[index]?.id === "string" && CABIN_INTERIOR.seats[index].id.startsWith("cushion-");
}

export function isCabinInteriorFree(x, z, radius = 0.72) {
  const b = CABIN_INTERIOR.bounds;
  if (x - radius < b.minX || x + radius > b.maxX || z - radius < b.minZ || z + radius > b.maxZ) {
    return false;
  }
  for (const o of CABIN_INTERIOR.obstacles) {
    if (Math.abs(x - o.x) < o.w / 2 + radius && Math.abs(z - o.z) < o.d / 2 + radius) {
      return false;
    }
  }
  return true;
}
