// Reeds and grass by the pond: a few clumps at the corners of its stone edge and of the island's,
// reeds standing in the water past the stones and a tuft of grass on the land beside them. No
// three.js here, so the tests read the same plan the game draws (src/reeds.js).

const STONES = 1.1; // the edge stones stand this far out from a corner: the reeds go past them
const GAP = 7; // no two clumps closer than this, so the edge isn't lined with them
const MAX = 8;

/**
 * Where the clumps go.
 * @param {{ size: number, water: Set<string>, island: Set<string>, key(i: number, j: number): string,
 *   center(i: number, j: number): [number, number] }} plan the pond on the town's grid (pondPlan)
 * @param {{ x: number, z: number, r: number }[]} [avoid] places to keep clear (a pier, a bobber, pads)
 * @returns {{ x: number, z: number, kind: "reeds" | "tuft", v: number }[]} v: which picture, 0..2
 */
export function plantSpots(plan, avoid = []) {
  const { size, water, island, key, center } = plan;
  const land = (i, j) => !water.has(key(i, j)) && !island.has(key(i, j));
  const corners = [];
  // a corner of the water against the land, and an outer corner of the island
  for (const [set, isCorner, out] of [
    [water, (i, j, di, dj) => land(i + di, j) && land(i, j + dj), -1],
    [island, (i, j, di, dj) => water.has(key(i + di, j)) && water.has(key(i, j + dj)), 1],
  ])
    for (const k of set) {
      const [i, j] = k.split(",").map(Number);
      const [cx, cz] = center(i, j);
      for (const di of [-1, 1])
        for (const dj of [-1, 1]) {
          if (!isCorner(i, j, di, dj)) continue;
          const x = cx + (di * size) / 2,
            z = cz + (dj * size) / 2;
          // out: which way the water is from the corner, along the diagonal
          const wx = (out * di) / Math.SQRT2,
            wz = (out * dj) / Math.SQRT2;
          corners.push({ x, z, wx, wz });
        }
    }
  corners.sort((a, b) => a.z - b.z || a.x - b.x);
  const spots = [];
  const kept = [];
  for (const c of corners) {
    const rx = c.x + c.wx * STONES * 1.4,
      rz = c.z + c.wz * STONES * 1.4;
    if (avoid.some((a) => Math.hypot(a.x - rx, a.z - rz) < a.r)) continue;
    if (kept.some((k) => Math.hypot(k.x - rx, k.z - rz) < GAP)) continue;
    if (kept.length >= MAX) break;
    kept.push({ x: rx, z: rz });
    const v = Math.abs(Math.round(c.x * 7 + c.z * 13)) % 3;
    spots.push({ x: rx, z: rz, kind: "reeds", v });
    spots.push({ x: c.x - c.wx * STONES * 1.2, z: c.z - c.wz * STONES * 1.2, kind: "tuft", v: (v + 1) % 3 });
  }
  return spots;
}
