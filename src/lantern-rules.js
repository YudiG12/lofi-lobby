// Wish lanterns: by the water you release a paper lantern with a wish picked from a short list. It rises
// and drifts out over the water for a few minutes, for everyone in the scene, then fades. Pure (no
// three.js): the room checks with it (worker/lanterns.js) and every browser flies the lanterns with it,
// by the room's clock, so a lantern is only where and when it was released.
import { TOWN_GRID, pondPlan } from "./town-pond.js";
import { cellAt as lakeCellAt } from "./lake-layout.js";

// picked from a list, never typed: nothing to filter, and nobody can write on the sky
export const WISHES = [
  "a calm week for everyone",
  "may the deploy pass on a Friday",
  "good luck on the exam",
  "no merge conflicts today",
  "a new job soon",
  "may the bug be just a typo",
  "rest well tonight",
  "may it work on every machine",
];
export const isWish = (w) => Number.isInteger(w) && w >= 0 && w < WISHES.length;

export const LANTERN_MS = 5 * 60_000; // how long one flies
export const FADE_MS = 20_000; // and fades away at the end of it
export const PER_IP = 2; // one lantern in the air per player, and at most this many per IP (a house can share one)
export const MAX_LANTERNS = 12; // in the air at once, per scene
export const NEAR_WATER = 4.5; // how close to the water you release one (as for stones)
export const LANTERN_SCENES = ["lobby", "lago"]; // the scenes with water

const TOWN_POND = pondPlan(TOWN_GRID);

/**
 * Which way the water is from (x, z) in a scene, within NEAR_WATER.
 * @returns {{dx: number, dz: number, d: number} | null} a unit direction and the distance to the water
 */
export function waterWay(scene, x, z, max = NEAR_WATER) {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return null;
  if (scene === "lobby") {
    const b = TOWN_POND.box; // far from the pond's box: no need to look at each of its tiles
    if (x < b.x0 - max || x > b.x1 + max || z < b.z0 - max || z > b.z1 + max) return null;
    const w = TOWN_POND.nearest(x, z);
    if (!(w.d <= max)) return null;
    if (w.d < 0.01) return { dx: 0, dz: 1, d: 0 }; // already over the water
    return { dx: (w.x - x) / w.d, dz: (w.z - z) / w.d, d: w.d };
  }
  if (scene === "lago") {
    let best = null;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2,
        dx = Math.cos(a),
        dz = Math.sin(a);
      for (let d = 0.2; d <= max && d < (best?.d ?? Infinity); d += 0.2)
        if (lakeCellAt(x + dx * d, z + dz * d) === "~") {
          best = { dx, dz, d };
          break;
        }
    }
    return best;
  }
  return null;
}

/** The lanterns still flying at `now`, newest last. */
export const flying = (list, now) => (Array.isArray(list) ? list.filter((l) => l && now - l.at < LANTERN_MS && now >= l.at - 5000) : []);

/**
 * Where a lantern is at `now` (room clock): it rises from the hand, drifts out over the water and slows
 * down, bobbing, with a breeze the same for every lantern; it fades in its last seconds.
 * l: { x, z, dx, dz, at } (the release point, the way to the water, the room time it was let go)
 * @returns {{x: number, y: number, z: number, alpha: number} | null} null once it is gone
 */
export function lanternAt(l, now) {
  const t = (now - l.at) / 1000;
  if (t < 0 || t * 1000 >= LANTERN_MS) return null;
  // its own way: every lantern turns a little off the straight line to the water, goes its own distance at
  // its own pace and wanders in its own slow loop, from numbers fixed by when it was let go, so it is the
  // same for everyone and lanterns let go from the same shore spread out instead of flying together
  const r = (k) => ((Math.sin(l.at * 0.001 * (k + 1) * 12.9898 + k * 78.233) * 43758.5453) % 1 + 1) % 1;
  const turn = (r(1) - 0.5) * 1.2; // up to about 35 degrees either way
  const c = Math.cos(turn),
    s = Math.sin(turn);
  const dx = l.dx * c - l.dz * s,
    dz = l.dx * s + l.dz * c;
  const out = (7 + r(2) * 8) * (1 - Math.exp(-t / (10 + r(3) * 10))); // 7 to 15 out, in 10 to 20 s each
  const loop = Math.min(1, t / 40) * (1 + r(4) * 1.5); // once out, a slow wander of its own
  const wx = Math.sin(t * (0.05 + r(5) * 0.05) + r(6) * 6.28) * loop,
    wz = Math.cos(t * (0.04 + r(7) * 0.05) + r(8) * 6.28) * loop;
  // low over the water: the camera looks down from the south, so a lantern going out over the pond and
  // rising a lot would seem to stand still on the screen
  const up = 2.5 + 2.5 * (1 - Math.exp(-t / 20)) + t * 0.002; // from the hand up to about 5, then very slowly on
  const seed = (l.at % 997) / 997; // every lantern sways on its own
  const sway = Math.sin(t * 0.35 + seed * 6.28) * 0.6;
  const breeze = Math.sin(now / 47_000) * 1.5 * Math.min(1, t / 60); // the same air moves all of them
  const left = LANTERN_MS - t * 1000;
  return {
    x: l.x + dx * out - dz * sway + wx + breeze,
    y: up + Math.sin(t * 0.9 + seed * 6.28) * 0.15,
    z: l.z + dz * out + dx * sway + wz,
    alpha: Math.min(1, t / 1.5, left / FADE_MS),
  };
}
