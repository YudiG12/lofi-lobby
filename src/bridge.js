// The wooden bridge that carries the pond's east side way over the creek coming in (src/creeks.js,
// BRIDGE): a low arch of the atlas's planks (the Lago pier's), two beams under it and a rail on each
// side. The geometries come in world units; src/main.js adds them to the town, where the rays that
// find the ground find the deck: anyone walks on it, over the water.
// The planks touch, with no gap between them: a ray down through a gap would find the water.
import { ATLAS } from "./lake-layout.js";
import { plankBox } from "./nature-kit.js";

const PLANKS = 14;
const RISE = 0.55; // how much higher the deck's middle is than its ends
const THICK = 0.16;

// x0..x1: across the way; z0..z1: from bank to bank, along the way; y: the grass's height.
// Returns { geometries, rails: [{ x0, x1, z0, z1 }] } (the rails, for what nobody walks through)
export function bridgeGeometries({ x0, x1, z0, z1, y }) {
  const len = z1 - z0;
  const deckY = (z) => y + 0.06 + RISE * Math.sin(Math.PI * Math.min(1, Math.max(0, (z - z0) / len)));
  const out = [];
  // the deck: planks across the way, each a little higher toward the middle
  const step = len / PLANKS;
  for (let k = 0; k < PLANKS; k++) {
    const z = z0 + (k + 0.5) * step;
    out.push(plankBox(x1 - x0, THICK, step, ATLAS.planks).translate((x0 + x1) / 2, deckY(z) + THICK / 2, z));
  }
  // two beams under it, from bank to bank
  for (const x of [x0 + 0.6, x1 - 0.6]) out.push(plankBox(0.32, 0.4, len - 0.4, ATLAS.bark).translate(x, y - 0.1, (z0 + z1) / 2));
  // the rails: posts along each side, a bar between them following the arch
  const rails = [];
  for (const x of [x0 + 0.1, x1 - 0.1]) {
    const posts = [0, 0.25, 0.5, 0.75, 1].map((f) => z0 + 0.2 + (len - 0.4) * f).map((z) => ({ z, top: deckY(z) + THICK + 0.95 }));
    for (const p of posts) out.push(plankBox(0.22, 0.95, 0.22, ATLAS.bark).translate(x, p.top - 0.95 / 2, p.z));
    for (let k = 0; k < posts.length - 1; k++) {
      const p = posts[k], q = posts[k + 1];
      const run = q.z - p.z, rise = q.top - p.top;
      const bar = plankBox(0.14, 0.12, Math.hypot(run, rise), ATLAS.planks);
      bar.rotateX(-Math.atan2(rise, run));
      out.push(bar.translate(x, (p.top + q.top) / 2, (p.z + q.z) / 2));
    }
    rails.push({ x0: x - 0.12, x1: x + 0.12, z0: z0 + 0.1, z1: z1 - 0.1 });
  }
  return { geometries: out, rails };
}
