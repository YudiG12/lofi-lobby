// The creeks cut into the town's ground (where: src/creeks.js). The town's ground is square tiles;
// a creek's banks curve, so the tiles it touches are taken out and these are drawn in their place:
// the same grass (or sand, on a way) on a finer grid, sinking down earthy banks to a bed under the
// water. The water is one flat sheet at the pond's level over those tiles: where the ground dips
// under it, it shows, so its edge follows the banks' curves. Everything comes in world units;
// src/main.js adds it to the town, where the rays find the banks and the water (isWater) like the pond's.
import * as THREE from "three";
import { creekCut } from "./creeks.js";

const N = 4; // each tile cut in N x N: fine enough for the banks' curves, few triangles
const EARTH = new THREE.Color(0.62, 0.47, 0.33); // the banks' tint over the grass

// cells: Set of "i,j"; sand: those that were a way's; grid: { x0, z0, size }; top: the grass's height;
// bedY, waterY: the pond's; open(i, j): the neighbour isn't ground (pond water, or past the town's edge)
// Returns { grass, sand, water, banks }: geometries (null when empty)
export function creekGeometries({ cells, sand, grid, top, bedY, waterY, open }) {
  const bottom = bedY + 0.1;
  const heightAt = (x, z) => top - (top - bottom) * creekCut(x, z);
  const ground = { grass: { pos: [], uv: [], col: [], idx: [] }, sand: { pos: [], uv: [], col: [], idx: [] } };
  const water = [], banks = [];
  const c = new THREE.Color();
  for (const key of cells) {
    const [i, j] = key.split(",").map(Number);
    const x0 = grid.x0 + i * grid.size, z0 = grid.z0 + j * grid.size, step = grid.size / N;
    const g = sand.has(key) ? ground.sand : ground.grass;
    // the cell's corners and inner points
    const h = [];
    for (let b = 0; b <= N; b++) for (let a = 0; a <= N; a++) h.push(heightAt(x0 + a * step, z0 + b * step));
    const deep = Math.max(...h.map((y) => top - y));
    // untouched by the banks after all: one quad, like a tile
    const n = deep < 1e-3 ? 1 : N, s = grid.size / n;
    const base = g.pos.length / 3;
    for (let b = 0; b <= n; b++)
      for (let a = 0; a <= n; a++) {
        const x = x0 + a * s, z = z0 + b * s, y = n === 1 ? top : h[b * (N + 1) + a];
        g.pos.push(x, y, z);
        g.uv.push((x - grid.x0) / grid.size, (grid.z0 - z) / grid.size); // one tile of texture per tile, as the town's
        c.setRGB(1, 1, 1).lerp(EARTH, Math.min(1, ((top - y) / (top - bottom)) * 2.2));
        g.col.push(c.r, c.g, c.b);
      }
    for (let b = 0; b < n; b++)
      for (let a = 0; a < n; a++) {
        const p = base + b * (n + 1) + a, q = p + 1, r = p + n + 1, t = r + 1;
        g.idx.push(p, r, q, q, r, t);
      }
    // the water over it, if any of it is under the water's level
    if (Math.min(...h) < waterY - 0.02) water.push(new THREE.PlaneGeometry(grid.size, grid.size).rotateX(-Math.PI / 2).translate(x0 + grid.size / 2, waterY, z0 + grid.size / 2));
    // a bank down to the bed where the cell's side faces no ground (the pond, or past the town's edge)
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (cells.has(`${i + di},${j + dj}`) || !open(i + di, j + dj)) continue;
      const side = [];
      for (let k = 0; k <= N; k++) {
        const a = di === 1 ? N : di === -1 ? 0 : k, b = dj === 1 ? N : dj === -1 ? 0 : k;
        side.push([x0 + a * step, h[b * (N + 1) + a], z0 + b * step]);
      }
      if (Math.max(...side.map(([, y]) => y)) < bottom + 0.02) continue; // the creek runs straight on there
      const pos = [];
      for (let k = 0; k < N; k++) {
        const [ax, ay, az] = side[k], [bx, by, bz] = side[k + 1];
        pos.push(ax, ay, az, bx, by, bz, ax, bedY, az, bx, by, bz, bx, bedY, bz, ax, bedY, az);
      }
      const wall = new THREE.BufferGeometry();
      wall.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
      wall.computeVertexNormals();
      banks.push(wall);
    }
  }
  const build = (g) => {
    if (!g.idx.length) return null;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(g.pos, 3));
    geo.setAttribute("uv", new THREE.Float32BufferAttribute(g.uv, 2));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(g.col, 3));
    geo.setIndex(g.idx);
    geo.computeVertexNormals();
    return geo;
  };
  return { grass: build(ground.grass), sand: build(ground.sand), water, banks };
}
