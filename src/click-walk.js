// Click (or tap) to walk: the pieces that don't need the scene, so they can be tested on their own.
// The town has the cats' nav grid (a walkable node every 2 units); the other scenes are flat and
// cheap to test, so a small grid search runs there on demand.

// a quick press that barely moved is a click, not a drag (or the start of the phone's stick)
export const TAP_MAX_MOVE = 10; // pixels
export const TAP_MAX_MS = 350;
export const isTap = (down, up) =>
  !!down && up.t - down.t <= TAP_MAX_MS && Math.hypot(up.x - down.x, up.y - down.y) <= TAP_MAX_MOVE;

// is the straight line from a to b walkable? free(x, z) is tested every `step` units, ends included
export function lineClear(a, b, free, step = 0.5) {
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  const n = Math.max(1, Math.ceil(len / step));
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    if (!free(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t)) return false;
  }
  return true;
}

// keep only the corners of a grid path: points in a straight run add nothing
export function corners(path) {
  if (path.length < 3) return path.slice();
  const out = [path[0]];
  for (let i = 1; i < path.length - 1; i++) {
    const a = out[out.length - 1], b = path[i], c = path[i + 1];
    const cross = (b.x - a.x) * (c.z - b.z) - (b.z - a.z) * (c.x - b.x);
    if (Math.abs(cross) > 1e-6) out.push(b);
  }
  out.push(path[path.length - 1]);
  return out;
}

// cut the corners a grid path doesn't need: from each point, go straight to the farthest later
// point the line reaches (the grid's L-turns become diagonals across open ground)
export function smoothPath(path, clear) {
  const pts = corners(path);
  if (pts.length < 3) return pts;
  const out = [pts[0]];
  let i = 0;
  while (i < pts.length - 1) {
    let j = pts.length - 1;
    while (j > i + 1 && !clear(pts[i], pts[j])) j--;
    out.push(pts[j]);
    i = j;
  }
  return out;
}

// A* on a square grid of `step` cells from `start` to `goal`, through cells where free(x, z) holds.
// Gives the cell centres to walk through (start and goal excluded), or null when the goal can't be
// reached within maxNodes cells. 8 directions; a diagonal needs both of its sides free.
export function gridPath(start, goal, free, { step = 1, maxNodes = 6000 } = {}) {
  const sx = Math.round(start.x / step), sz = Math.round(start.z / step);
  const gx = Math.round(goal.x / step), gz = Math.round(goal.z / step);
  if (sx === gx && sz === gz) return [];
  const key = (x, z) => `${x},${z}`;
  const okCache = new Map();
  const ok = (x, z) => {
    const k = key(x, z);
    if (!okCache.has(k)) okCache.set(k, (x === sx && z === sz) || free(x * step, z * step));
    return okCache.get(k);
  };
  if (!ok(gx, gz)) return null;
  const h = (x, z) => {
    const dx = Math.abs(x - gx), dz = Math.abs(z - gz);
    return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz);
  };
  const g = new Map([[key(sx, sz), 0]]);
  const parent = new Map();
  const open = [{ x: sx, z: sz, f: h(sx, sz) }]; // a binary heap on f
  const push = (n) => {
    open.push(n);
    for (let i = open.length - 1; i > 0; ) {
      const p = (i - 1) >> 1;
      if (open[p].f <= open[i].f) break;
      [open[p], open[i]] = [open[i], open[p]];
      i = p;
    }
  };
  const pop = () => {
    const top = open[0], last = open.pop();
    if (open.length) {
      open[0] = last;
      for (let i = 0; ; ) {
        const l = 2 * i + 1, r = l + 1;
        let m = i;
        if (l < open.length && open[l].f < open[m].f) m = l;
        if (r < open.length && open[r].f < open[m].f) m = r;
        if (m === i) break;
        [open[m], open[i]] = [open[i], open[m]];
        i = m;
      }
    }
    return top;
  };
  const closed = new Set();
  while (open.length && closed.size < maxNodes) {
    const cur = pop();
    const ck = key(cur.x, cur.z);
    if (closed.has(ck)) continue;
    closed.add(ck);
    if (cur.x === gx && cur.z === gz) {
      const out = [];
      for (let k = ck; parent.has(k); k = parent.get(k)) {
        const [x, z] = k.split(",").map(Number);
        out.push({ x: x * step, z: z * step });
      }
      out.reverse();
      out.pop(); // the goal itself: the caller walks to the exact spot
      return out;
    }
    const gc = g.get(ck);
    for (let dx = -1; dx <= 1; dx++)
      for (let dz = -1; dz <= 1; dz++) {
        if (!dx && !dz) continue;
        const nx = cur.x + dx, nz = cur.z + dz;
        if (!ok(nx, nz)) continue;
        if (dx && dz && (!ok(cur.x + dx, cur.z) || !ok(cur.x, cur.z + dz))) continue;
        const nk = key(nx, nz);
        const ng = gc + (dx && dz ? Math.SQRT2 : 1);
        if (closed.has(nk) || ng >= (g.get(nk) ?? Infinity)) continue;
        g.set(nk, ng);
        parent.set(nk, ck);
        push({ x: nx, z: nz, f: ng + h(nx, nz) });
      }
  }
  return null;
}

// the free spot nearest to (x, z), looking in rings up to maxR away, or null
export function nearestFree(x, z, free, maxR = 6, step = 0.5) {
  if (free(x, z)) return { x, z };
  for (let r = step; r <= maxR; r += step) {
    const n = Math.max(8, Math.round((2 * Math.PI * r) / step));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
      if (free(px, pz)) return { x: px, z: pz };
    }
  }
  return null;
}
