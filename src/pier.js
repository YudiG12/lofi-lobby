// The pier over the creek going out (src/creeks.js, PIER), where the west side way crosses it: a wide
// deck of the atlas's planks raised on posts out of the water, up a ramp of low steps from the way at
// each end, with a rail all round but where the ramps come up, and a crate in two corners. The water
// runs under it, and from its sides you fish the creek. In world units; src/main.js adds it to the
// town (the rays that find the ground find the deck and the steps), and its rails and crates to
// what nobody walks through. Nobody walks under it: the deck is too high to step up on from below.
import { ATLAS } from "./lake-layout.js";
import { plankBox } from "./nature-kit.js";

const STEPS = 8; // up each ramp
const THICK = 0.2; // the deck's planks
const RAIL = 0.95; // the rail's height over the deck
const RAMP_W = 4.6; // the ramps' width, as the way's

// pier: { x0, x1, z0, z1, ramp, height }; y: the grass's height; bedY: the creek's bed
// Returns { geometries, solids: [{ x0, x1, z0, z1 }] }
export function pierGeometries({ x0, x1, z0, z1, ramp, height }, y, bedY) {
  const out = [], solids = [];
  const top = y + height; // the deck's top
  const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const rx0 = cx - RAMP_W / 2, rx1 = cx + RAMP_W / 2;
  // the deck: planks across, touching (a ray through a gap would find the water)
  const n = Math.round((z1 - z0) / 0.55), w = (z1 - z0) / n;
  for (let k = 0; k < n; k++) out.push(plankBox(x1 - x0, THICK, w, k % 2 ? ATLAS.plankLight : ATLAS.planks).translate(cx, top - THICK / 2, z0 + (k + 0.5) * w));
  // under it: beams along, and posts down into the creek's bed
  for (const x of [x0 + 0.35, cx, x1 - 0.35]) {
    out.push(plankBox(0.3, 0.35, z1 - z0 - 0.2, ATLAS.bark).translate(x, top - THICK - 0.175, cz));
    for (const z of [z0 + 0.35, cz, z1 - 0.35]) out.push(plankBox(0.36, top - bedY, 0.36, ATLAS.bark).translate(x, (top + bedY) / 2, z));
  }
  // the ramps: low steps from the way up to the deck, at both ends
  const rise = height / STEPS, run = ramp / STEPS;
  for (const [edge, dir] of [[z0, -1], [z1, 1]])
    for (let k = 0; k < STEPS; k++) {
      const h = (STEPS - k) * rise; // the step next to the deck is the highest
      const zNear = edge + dir * k * run, zFar = edge + dir * (k + 1) * run;
      out.push(plankBox(RAMP_W, h, run, k % 2 ? ATLAS.plankLight : ATLAS.planks).translate(cx, y + h / 2, (zNear + zFar) / 2));
    }
  // the rail: posts and two bars, round the deck but where the ramps come up, and along the ramps
  const post = (x, z, base) => out.push(plankBox(0.2, RAIL, 0.2, ATLAS.bark).translate(x, base + RAIL / 2, z));
  const bar = (ax, az, ay, bx, bz, by) => {
    const len = Math.hypot(bx - ax, bz - az);
    for (const h of [RAIL - 0.06, RAIL * 0.5]) {
      const b = plankBox(Math.abs(bx - ax) > Math.abs(bz - az) ? len : 0.12, 0.1, Math.abs(bx - ax) > Math.abs(bz - az) ? 0.12 : len, ATLAS.planks);
      if (by !== ay) b.rotateX(-Math.atan2(by - ay, bz - az));
      out.push(b.translate((ax + bx) / 2, (ay + by) / 2 + h, (az + bz) / 2));
    }
  };
  const run2 = (ax, az, bx, bz, base) => {
    const len = Math.hypot(bx - ax, bz - az), k = Math.max(1, Math.round(len / 2.2));
    for (let i = 0; i <= k; i++) post(ax + ((bx - ax) * i) / k, az + ((bz - az) * i) / k, base);
    bar(ax, az, base, bx, bz, base);
    solids.push({ x0: Math.min(ax, bx) - 0.1, x1: Math.max(ax, bx) + 0.1, z0: Math.min(az, bz) - 0.1, z1: Math.max(az, bz) + 0.1 });
  };
  const e = 0.12; // the rail stands just inside the deck's edge
  run2(x0 + e, z0 + e, x0 + e, z1 - e, top); // the west side
  run2(x1 - e, z0 + e, x1 - e, z1 - e, top); // the east side
  for (const z of [z0 + e, z1 - e]) {
    run2(x0 + e, z, rx0, z, top); // the north and south ends, either side of the ramps
    run2(rx1, z, x1 - e, z, top);
  }
  // along the ramps, sloping down with them
  for (const [edge, dir] of [[z0, -1], [z1, 1]])
    for (const x of [rx0, rx1]) {
      const zEnd = edge + dir * (ramp - run / 2);
      post(x, edge, top);
      post(x, zEnd, y + rise);
      const len = Math.abs(zEnd - edge);
      for (const h of [RAIL - 0.06, RAIL * 0.5]) {
        const b = plankBox(0.12, 0.1, Math.hypot(len, top - y - rise), ATLAS.planks);
        b.rotateX(dir * Math.atan2(top - y - rise, len));
        out.push(b.translate(x, (top + y + rise) / 2 + h, (edge + zEnd) / 2));
      }
      solids.push({ x0: x - 0.12, x1: x + 0.12, z0: Math.min(edge, zEnd), z1: Math.max(edge, zEnd) });
    }
  // a crate in two corners, for the look of a place people stay a while
  for (const [x, z] of [[x0 + 0.85, z0 + 0.85], [x1 - 0.85, z1 - 0.85]]) {
    out.push(plankBox(0.9, 0.8, 0.9, ATLAS.planks).translate(x, top + 0.4, z));
    solids.push({ x0: x - 0.45, x1: x + 0.45, z0: z - 0.45, z1: z + 0.45 });
  }
  return { geometries: out, solids };
}
