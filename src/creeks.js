// The pond's two creeks: one comes in at its top right corner, down from the hills to the northeast
// (between two mountains, src/surroundings-layout.js), and one goes out at its bottom left corner,
// away to the southwest. Each is a smooth curve with a width that comes and goes, cut into the town's
// ground with sloping earth banks (src/creek-mesh.js) and, past the town's edge, laid over the land
// (src/surroundings.js). The east side way crosses the one coming in on an arched bridge
// (src/bridge.js); the west side way crosses the one going out on a raised pier, wide enough to fish
// from (src/pier.js). Water stops anyone walking as the pond's does: its mesh is among the town's
// water (isWater); the pond's plan and the server don't need to know the creeks.
// Pure (no three.js): the town, the land around it and the tests read the same creeks.

// the creeks' middle lines, from the pond outward (x, z)
export const CREEKS = {
  // in at the pond's right shore, below the newsstand (it keeps room in front to be read), east
  // under the side way, then off to the northeast, out through the town's edge and up the valley
  in: [
    [11.2, 32.2], [15.8, 32.3], [19.4, 31.6], [22.4, 31.2], [25.4, 30.1], [28.2, 27.2], [30.6, 23.2],
    [33.4, 18.6], [37.6, 12.6], [43, 6.6], [48.5, 0], [52, -8], [55.5, -17], [61, -26], [68, -36],
    [76, -48], [86, -62], [98, -78], [112, -96],
  ],
  // out at the pond's bottom left corner, west under the side way, out through the edge, southwest
  out: [
    [-14.6, 54], [-18.2, 56], [-21.5, 57.1], [-24.8, 57.5], [-28.2, 57], [-31.2, 57.6], [-34.5, 59.2],
    [-39, 62.5], [-45, 67.5], [-52, 73], [-60, 80], [-70, 88], [-82, 98], [-96, 110],
  ],
};
export const BANK = 1.1; // the earth banks slope down this far to the water's edge
const STEP = 0.5; // the middle lines are sampled this often

// Where the ways cross over the creeks: what is under them isn't open water (nobody fishes it, and
// it is the deck that rays find). x0..x1 across the way, z0..z1 along it.
export const BRIDGE = { x0: 20.2, x1: 25.95, z0: 25.8, z1: 35.3 }; // the east side way, over the creek in
export const PIER = { x0: -27.4, x1: -18.6, z0: 53, z1: 60.7, ramp: 4, height: 1.5 }; // the west way, over the creek out

// a smooth curve through the points (centripetal Catmull-Rom), sampled about every STEP
function sample(points) {
  const out = [];
  const P = (k) => points[Math.max(0, Math.min(points.length - 1, k))];
  for (let k = 0; k < points.length - 1; k++) {
    const p0 = P(k - 1), p1 = P(k), p2 = P(k + 1), p3 = P(k + 2);
    const t01 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) ** 0.5 || 1e-4;
    const t12 = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) ** 0.5 || 1e-4;
    const t23 = Math.hypot(p3[0] - p2[0], p3[1] - p2[1]) ** 0.5 || 1e-4;
    const n = Math.max(1, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / STEP));
    for (let s = 0; s < n; s++) {
      const u = s / n;
      const at = (i) => {
        // Barry-Goldman's pyramid on the knots 0, t01, t01+t12, t01+t12+t23
        const t0 = 0, t1 = t01, t2 = t1 + t12, t3 = t2 + t23, t = t1 + (t2 - t1) * u;
        const a1 = ((t1 - t) * p0[i] + (t - t0) * p1[i]) / (t1 - t0);
        const a2 = ((t2 - t) * p1[i] + (t - t1) * p2[i]) / (t2 - t1);
        const a3 = ((t3 - t) * p2[i] + (t - t2) * p3[i]) / (t3 - t2);
        const b1 = ((t2 - t) * a1 + (t - t0) * a2) / (t2 - t0);
        const b2 = ((t3 - t) * a2 + (t - t1) * a3) / (t3 - t1);
        return ((t2 - t) * b1 + (t - t1) * b2) / (t2 - t1);
      };
      out.push([at(0), at(1)]);
    }
  }
  out.push(points.at(-1));
  return out;
}

// half the water's width at s along the creek: wider at the pond's mouth, and coming and going
const halfWidth = (s, phase) => 1.85 + 0.38 * Math.sin(s * 0.27 + phase) + 0.2 * Math.sin(s * 0.71 + phase * 2) + 0.8 * Math.max(0, 1 - s / 5);

// each creek as a line: { name, pts: [{ x, z, s, hw, nx, nz }] } (n: across, to the left going out)
export const CREEK_LINES = Object.entries(CREEKS).map(([name, points], c) => {
  const raw = sample(points);
  let s = 0;
  const pts = raw.map(([x, z], k) => {
    if (k) s += Math.hypot(x - raw[k - 1][0], z - raw[k - 1][1]);
    const [ax, az] = raw[Math.max(0, k - 1)], [bx, bz] = raw[Math.min(raw.length - 1, k + 1)];
    const l = Math.hypot(bx - ax, bz - az) || 1;
    return { x, z, s, hw: halfWidth(s, c * 2.1), nx: -(bz - az) / l, nz: (bx - ax) / l };
  });
  return { name, pts };
});

// The closest point of a creek's middle line to (x, z): { d (distance), hw, s, x, z, creek }
export function nearestCreek(x, z, lines = CREEK_LINES) {
  let best = { d: Infinity };
  for (const line of lines) {
    const p = line.pts;
    for (let k = 0; k < p.length - 1; k++) {
      const a = p[k], b = p[k + 1];
      const ex = b.x - a.x, ez = b.z - a.z, l2 = ex * ex + ez * ez || 1e-9;
      const t = Math.max(0, Math.min(1, ((x - a.x) * ex + (z - a.z) * ez) / l2));
      const cx = a.x + ex * t, cz = a.z + ez * t;
      const d = Math.hypot(x - cx, z - cz);
      if (d < best.d) best = { d, x: cx, z: cz, s: a.s + (b.s - a.s) * t, hw: a.hw + (b.hw - a.hw) * t, creek: line.name };
    }
  }
  return best;
}

// how deep the ground is cut at (x, z): 1 in the water, down the banks to 0 on the grass
export function creekCut(x, z) {
  const c = nearestCreek(x, z);
  const e = (c.d - (c.hw - 0.35)) / (BANK + 0.35); // 0 at the bed's edge .. 1 at the bank's top
  if (e <= 0) return 1;
  if (e >= 1) return 0;
  return 1 - e * e * (3 - 2 * e);
}
/** @returns {boolean} (x, z) is on a creek's water */
export const inCreek = (x, z, margin = 0) => {
  const c = nearestCreek(x, z);
  return c.d < c.hw + margin;
};
const inBox = (x, z, b) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1;
/** @returns {boolean} (x, z) is a creek's water that the sky sees: not under the bridge or the pier */
export const openCreek = (x, z) => inCreek(x, z) && !inBox(x, z, BRIDGE) && !inBox(x, z, PIER);

// The closest open water of a creek to (x, z), within `max`: { x, z, d } (null if none). For fishing.
export function nearestOpenCreek(x, z, max) {
  let best = null;
  for (const line of CREEK_LINES)
    for (const p of line.pts) {
      if (Math.abs(p.x - x) > max + 3 || Math.abs(p.z - z) > max + 3) continue;
      const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
      // the water's edge on the way from the middle toward (x, z), or (x, z) itself if it is on the water
      const r = Math.min(d, p.hw - 0.15);
      const wx = d ? p.x + (dx / d) * r : p.x, wz = d ? p.z + (dz / d) * r : p.z;
      if (!openCreek(wx, wz)) continue;
      const dw = Math.hypot(wx - x, wz - z);
      if (dw <= max && (!best || dw < best.d)) best = { x: wx, z: wz, d: dw };
    }
  return best;
}

// Where a cast from (x, z), facing (fx, fz), lands in the creek whose closest open water is `near`
// ({ x, z, d }, from nearestOpenCreek): a few steps out, as far as the open water goes that way. Facing
// it at a slant, the water starts further out than near.d; if that way misses it, at `near` itself.
// Always open water: never dry ground or under a deck.
export function creekCastTarget(x, z, fx, fz, near) {
  const open = (d) => openCreek(x + fx * d, z + fz * d);
  let from = near.d;
  while (from < 2 * near.d + 0.5 && !open(from + 0.4)) from += 0.1;
  let out = -1;
  for (let d = from + 0.4; d <= from + 3.5 && open(d); d += 0.2) out = d;
  return out < 0 ? { x: near.x, z: near.z } : { x: x + fx * out, z: z + fz * out };
}

// The stones along a creek's water, both sides, as the pond's shore has: they tell you at a glance
// you can't wade across. In the town they are walls, like the pond's (src/main.js); out past the edge,
// only seen. keep(x, z, p, creek) decides which (p: the creek's point beside it); the draws don't depend on
// it, so the stones don't shift when a rule changes. Each: { x, z, w, h, d, rot, tint (0..3), creek, s }.
export const STONE_OFF = 0.5; // past the water's edge, down the bank: close enough to fish over them
export function creekStoneSpots(keep = () => true, seed = 3) {
  let state = seed >>> 0;
  const rnd = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296);
  const out = [];
  for (const line of CREEK_LINES) {
    const next = [0, 0]; // per side, where the next stone goes along the creek
    for (const p of line.pts)
      [1, -1].forEach((side, k) => {
        if (p.s < next[k]) return;
        const gap = 0.72 + rnd() * 0.32, w = 0.75 + rnd() * 0.5, h = 0.38 + rnd() * 0.3, d = 0.6 + rnd() * 0.4, jitter = (rnd() - 0.5) * 0.5, tint = Math.floor(rnd() * 4);
        next[k] = p.s + gap;
        const r = p.hw + STONE_OFF;
        const x = p.x + side * p.nx * r, z = p.z + side * p.nz * r;
        if (!keep(x, z, p, line.name)) return;
        // the long side along the creek (its way: (nz, -nx)), a little turned
        out.push({ x, z, w, h, d, rot: Math.atan2(p.nx, p.nz) + jitter, tint, creek: line.name, s: p.s });
      });
  }
  return out;
}
const near = (x, z, b, m) => x > b.x0 - m && x < b.x1 + m && z > b.z0 - m && z < b.z1 + m;
/** @returns {boolean} no stone here: the bridge and the pier, with the ways onto them */
export const stoneFree = (x, z) => !near(x, z, BRIDGE, 0.9) && !near(x, z, { ...PIER, z0: PIER.z0 - PIER.ramp, z1: PIER.z1 + PIER.ramp }, 0.9);

// The town's tiles the creeks cut: those within reach of their banks, on the town's ground
// ({ x0, x1, z0, z1 }), on the grid (TOWN_GRID). Keys "i,j".
export function creekCells(grid, ground) {
  const cells = new Set();
  const reach = BANK + 0.1;
  for (const line of CREEK_LINES)
    for (const p of line.pts) {
      const r = p.hw + reach;
      const [i0, i1] = [Math.floor((p.x - r - grid.x0) / grid.size), Math.floor((p.x + r - grid.x0) / grid.size)];
      const [j0, j1] = [Math.floor((p.z - r - grid.z0) / grid.size), Math.floor((p.z + r - grid.z0) / grid.size)];
      for (let i = i0; i <= i1; i++)
        for (let j = j0; j <= j1; j++) {
          const cx = grid.x0 + (i + 0.5) * grid.size, cz = grid.z0 + (j + 0.5) * grid.size;
          if (cx < ground.x0 || cx > ground.x1 || cz < ground.z0 || cz > ground.z1) continue;
          // the tile is cut if any of it is closer than the bank's top
          const qx = Math.max(cx - grid.size / 2, Math.min(cx + grid.size / 2, p.x)), qz = Math.max(cz - grid.size / 2, Math.min(cz + grid.size / 2, p.z));
          if (Math.hypot(qx - p.x, qz - p.z) < r) cells.add(`${i},${j}`);
        }
    }
  return cells;
}

// where a creek crosses a side of the town's edge line (for its opening): { side, from, to }
export function creekOpenings(at, side) {
  const out = [];
  for (const c of CREEK_LINES) {
    const p = c.pts;
    for (let k = 0; k < p.length - 1; k++) {
      const a = side === "east" || side === "west" ? p[k].x : p[k].z, b = side === "east" || side === "west" ? p[k + 1].x : p[k + 1].z;
      if ((a - at) * (b - at) > 0) continue;
      const t = (at - a) / (b - a || 1e-9);
      const along = side === "east" || side === "west" ? p[k].z + (p[k + 1].z - p[k].z) * t : p[k].x + (p[k + 1].x - p[k].x) * t;
      const half = p[k].hw + BANK + 1.6;
      out.push({ side, from: along - half, to: along + half });
    }
  }
  return out;
}
