// Around the town: a meadow, then rolling grass hills and a pine forest out to the horizon, so the
// town no longer looks like an island floating in the sky. Only seen, never walked: nothing here
// joins the town's collision or ground height, so where anyone can go is exactly as before.
// Pure data (no three.js): src/surroundings.js builds it, the tests check it.
// `ground` is the town's ground, a rectangle of tiles: { x0, x1, z0, z1, y } (y: the grass's height).
//
// Light on purpose, for weak computers and phones: the land is a grid whose lines are close by the town
// and farther apart the farther out (where the mist hides the detail), and the forest is drawn as
// pictures of the town's pine, two triangles each (src/surroundings.js).
// The pond's creeks go on out here (src/creeks.js): the land lies low along them, in valleys.
import { nearestCreek } from "./creeks.js";

// the land's grid lines past each side of the town, from its edge outward: close where the land meets
// the town and starts to rise, wider and wider beyond (their sum is how far the land goes)
export const RINGS = [2.6, 2.6, 3.4, 4.4, 5.6, 7, 8.6, 10.4, 12.4, 14.6, 17, 19.6];
export const REACH = RINGS.reduce((a, b) => a + b, 0); // ~108: the fog has swallowed the land well before
const INNER = 5.2; // the lines across the land north and south of the town, at most this far apart
export const FLAT = 4.5; // a level meadow along the town's edge first: the border pines stand on flat grass
export const RISE = 18; // over this much more, the hills grow to their full height
export const FOREST = 64; // pines out to here; past it, bare hills in the fog (and out of any view)
export const EDGE_GAP = 3.8; // no new pine this close to the town: the town's own border rows stand there
// the south is the camera's side (it looks north): low hills only and no pines close by, so the land
// between the camera and the fair never hides the fair
export const SOUTH_GAP = 14;
export const SOUTH_CALM = 0.25;

const clamp01 = (t) => Math.min(1, Math.max(0, t));
const smoothstep = (t) => ((t = clamp01(t)), t * t * (3 - 2 * t));

// a fixed pseudo-random number in 0..1 for each lattice point
function hash(i, j) {
  let h = Math.imul(i, 374761393) + Math.imul(j, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
// smooth value noise, 0..1
export function noise(x, z) {
  const i = Math.floor(x),
    j = Math.floor(z);
  const fx = smoothstep(x - i),
    fz = smoothstep(z - j);
  const a = hash(i, j) + (hash(i + 1, j) - hash(i, j)) * fx;
  const b = hash(i, j + 1) + (hash(i + 1, j + 1) - hash(i, j + 1)) * fx;
  return a + (b - a) * fz;
}
// three octaves: big hills with smaller bumps on them, 0..1
const hills = (x, z) => noise(x, z) * 0.62 + noise(x * 2.1 + 17.3, z * 2.1 - 9.1) * 0.26 + noise(x * 4.3 - 31.7, z * 4.3 + 5.9) * 0.12;

// how far a point is outside the town's ground (0 on it)
// The ways out of the town across the land (g.ways): { side: "west", at, z0, z1 } goes west of x = at between
// z0 and z1 (the road to the farm), { side: "north", at, x0, x1 } north of z = at between x0 and x1 (the path
// up to the Lago). Level and without pines, so the way seems to go on into the forest; the hills come
// back over WAY_FADE on each side.
export const WAY_FADE = 8;
export function wayOpen(x, z, g) {
  let open = 0;
  for (const w of g.ways || []) {
    const north = w.side === "north";
    if (north ? z > w.at : x > w.at) continue;
    const off = north ? Math.max(w.x0 - x, 0, x - w.x1) : Math.max(w.z0 - z, 0, z - w.z1);
    open = Math.max(open, 1 - smoothstep(off / WAY_FADE));
  }
  return open;
}
export const distanceOut = (x, z, g) => Math.hypot(Math.max(g.x0 - x, 0, x - g.x1), Math.max(g.z0 - z, 0, z - g.z1));

// the land's height: the grass's own along the town's edge, rising into hills farther out
export function heightAt(x, z, g) {
  const d = distanceOut(x, z, g);
  const grow = smoothstep((d - FLAT) / RISE);
  if (grow <= 0) return g.y;
  const south = smoothstep((z - g.z1 + 8) / 26); // 0 to the north and the sides .. 1 well to the south
  const tall = (8 + Math.min(d, 95) * 0.3) * (1 - (1 - SOUTH_CALM) * south);
  // two mountains to the northeast, the creek coming in runs down between them
  let peaks = 0;
  for (const m of MOUNTAINS) {
    const r = Math.hypot(x - m.x, z - m.z) / m.r;
    if (r < 1) peaks += m.h * (1 - r * r) ** 2;
  }
  // (level along a way out: the road to the farm, the path to the Lago)
  const high = (grow * tall * hills(x / 26, z / 26) + smoothstep((d - FLAT) / 8) * peaks) * (1 - wayOpen(x, z, g));
  // the creeks run in valleys: the land lies low along them, and rises away from them
  return g.y + high * smoothstep((nearestCreek(x, z).d - VALLEY) / 14);
}
// the mountains the creek coming in passes between (src/creeks.js): centre, radius, height
export const MOUNTAINS = [{ x: 46, z: -37, r: 15, h: 20 }, { x: 75, z: -12, r: 17, h: 26 }];
export const VALLEY = 3.5; // how far from a creek's middle the land stays level, for its banks

// darker down in the valleys and in patches, so the hills read from above; never at the town's edge
// (there it must meet the town's grass unseen)
export function shadeAt(x, z, g) {
  const d = distanceOut(x, z, g);
  const far = smoothstep((d - FLAT) / RISE);
  const valley = 1 - smoothstep(hills(x / 26, z / 26) * 1.6 - 0.3);
  return 1 - far * (0.04 + 0.08 * noise(x / 14 + 40.5, z / 14 - 12.5) + 0.16 * valley);
}

// The land as it is drawn: the grid's lines (xs, zs), the height at each corner (row by row, H), and
// surfaceAt(x, z), the height of the drawn triangles there (each square is cut from its corner
// (i, j) to (i + 1, j + 1)), so what stands on the land stands on what is drawn, not on the hills'
// formula (far out the squares are big, and the two can be far apart).
export function landGrid(g) {
  const out = [];
  RINGS.reduce((d, s) => (out.push(d + s), d + s), 0);
  const span = (a, b) => {
    const n = Math.ceil((b - a) / INNER);
    return Array.from({ length: n + 1 }, (_, k) => (k === n ? b : a + ((b - a) * k) / n));
  };
  // the ways' edges are lines too, so a way is level as drawn, not only in the hills' formula
  const withEdges = (lines, edges) =>
    [...new Set([...lines, ...edges.filter((v) => v > lines[0] && v < lines.at(-1))])].sort((a, b) => a - b);
  const ways = g.ways || [];
  const xs = withEdges(
    [...out.map((d) => g.x0 - d).reverse(), ...span(g.x0, g.x1), ...out.map((d) => g.x1 + d)],
    ways.filter((w) => w.side === "north").flatMap((w) => [w.x0, w.x1]),
  );
  const zs = withEdges(
    [...out.map((d) => g.z0 - d).reverse(), ...span(g.z0, g.z1), ...out.map((d) => g.z1 + d)],
    ways.filter((w) => w.side !== "north").flatMap((w) => [w.z0, w.z1]),
  );
  const cols = xs.length;
  const H = new Float32Array(cols * zs.length);
  zs.forEach((z, j) => xs.forEach((x, i) => (H[j * cols + i] = heightAt(x, z, g))));
  // the square (i, j) is the town's own ground: left open
  const inTown = (i, j) => xs[i] >= g.x0 && xs[i + 1] <= g.x1 && zs[j] >= g.z0 && zs[j + 1] <= g.z1;
  const find = (lines, v) => {
    let lo = 0, hi = lines.length - 2;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (lines[mid] <= v) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  };
  function surfaceAt(x, z) {
    const i = find(xs, x), j = find(zs, z);
    const u = clamp01((x - xs[i]) / (xs[i + 1] - xs[i])),
      v = clamp01((z - zs[j]) / (zs[j + 1] - zs[j]));
    const a = H[j * cols + i], b = H[j * cols + i + 1], c = H[(j + 1) * cols + i + 1], d = H[(j + 1) * cols + i];
    return u >= v ? a + u * (b - a) + v * (c - b) : a + v * (d - a) + u * (c - d);
  }
  return { xs, zs, H, inTown, surfaceAt };
}

// a seeded generator, so every player sees the same forest
function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// the pines: a thick band of forest around the town, then groves scattered over the hills.
// Each { x, y, z, s (size), rot }: y is the foot, a little into the drawn land so it never stands on air.
export function forestSpots(g, land = landGrid(g), seed = 12) {
  const rnd = seeded(seed);
  const STEP = 4.7;
  const spots = [];
  for (let x = g.x0 - FOREST; x <= g.x1 + FOREST; x += STEP)
    for (let z = g.z0 - FOREST; z <= g.z1 + FOREST; z += STEP) {
      // always the same draws per cell, whichever are used: the forest doesn't shift if a rule changes
      const jx = rnd(), jz = rnd(), keep = rnd(), size = rnd(), turn = rnd();
      const px = x + (jx - 0.5) * STEP * 0.85,
        pz = z + (jz - 0.5) * STEP * 0.85;
      const d = distanceOut(px, pz, g);
      if (d < EDGE_GAP || d > FOREST) continue;
      if (nearestCreek(px, pz).d < VALLEY + 3) continue; // not in a creek, nor on its banks
      if (pz > g.z1 && pz - g.z1 < SOUTH_GAP) continue;
      if (wayOpen(px, pz, g) > 0.15) continue; // the way out stays clear
      const grove = noise(px / 22 + 70.5, pz / 22 - 30.5) > 0.56;
      const chance = d < 9 ? 0.85 : grove ? 0.62 : 0.04;
      if (keep >= chance) continue;
      // the foot: the lowest ground around the trunk, so on a slope it never stands on air
      const foot = Math.min(...[[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => land.surfaceAt(px + a, pz + b)));
      spots.push({ x: px, y: foot - 0.25, z: pz, s: 0.78 + size * 0.42, rot: turn * Math.PI * 2 });
    }
  return spots;
}
