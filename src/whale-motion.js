// The lake whale's path and timeline, worked out from the room's event alone (no three.js), so every
// browser gets the same jump from the same message, whenever it joined.

export const SIZE = { w: 7.5, h: 6 }; // the sprite, in world units
export const HOLE_R = 3; // the hole it breaks in the ice
export const AIR_MS = 3400; // from under the water, over the top, and back under
export const APEX = 4.6; // how high its middle goes over the water
export const DEPTH = 3.2; // how deep its middle starts and ends
export const KNOCKS = [0.3, 0.57, 0.8]; // when it hits the ice from below, as shares of the wait
const REACH = [0.45, 0.75, 1.15]; // how far the cracks get with each knock, in hole radii
const REFREEZE_MS = 2200;
const HANG = 0.55; // how much time slows down at the top of the jump
const LEAPS = [7.5, 6.5, 5.5, 4.5, 3.5, 2.5]; // how far it tries to jump, best first
const CLEARANCES = [3, 2.2, 1.4, 0.7]; // open water wanted around it, best first

const clamp01 = (n) => Math.max(0, Math.min(1, n));
const easeOut = (n) => 1 - (1 - n) ** 3;
const smooth = (n) => n * n * (3 - 2 * n);

/** Open water at (x, z) and all around it. */
function open(isWater, x, z, r) {
  if (!isWater(x, z)) return false;
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    if (!isWater(x + Math.cos(a) * r, z + Math.sin(a) * r)) return false;
  }
  return true;
}

/** The open spot closest to p, or null. */
function openNear(isWater, p, r) {
  for (let d = 0; d <= 9; d += 0.75)
    for (let i = 0; i < (d ? 16 : 1); i++) {
      const a = (i * Math.PI) / 8;
      const spot = { x: p.x + Math.cos(a) * d, z: p.z + Math.sin(a) * d };
      if (open(isWater, spot.x, spot.z, r)) return spot;
    }
  return null;
}

/**
 * Where the whale leaves the water and where it falls back: near the bobber, with room for its body, and
 * mostly sideways on the screen (it is drawn from the side). Same event, same plan.
 * @param {{a: {x: number, z: number}, at: number}} event
 * @param {(x: number, z: number) => boolean} isWater must not depend on the player
 */
export function planJump(event, isWater) {
  const left = Math.floor(event.at / 7) % 2 === 0; // one way or the other, the same for everyone
  const turns = [0, 0.25, -0.25, 0.5, -0.5, 0.8, -0.8, 1.2, -1.2, Math.PI / 2, -Math.PI / 2];
  for (const r of CLEARANCES) {
    const a = openNear(isWater, event.a, r);
    if (!a) continue;
    for (const leap of LEAPS)
      for (const side of [left, !left])
        for (const turn of turns) {
          const angle = (side ? Math.PI : 0) + turn;
          const dx = Math.cos(angle),
            dz = Math.sin(angle);
          const b = { x: a.x + dx * leap, z: a.z + dz * leap };
          if (!open(isWater, b.x, b.z, r)) continue;
          let clear = true; // nothing but water under the whole jump
          for (let s = 1; s < 6 && clear; s++) clear = isWater(a.x + (dx * leap * s) / 6, a.z + (dz * leap * s) / 6);
          if (clear) return { a, b, dx, dz, leap };
        }
  }
  // no room anywhere: straight up and down at the bobber
  return { a: { ...event.a }, b: { ...event.a }, dx: left ? -1 : 1, dz: 0, leap: 0 };
}

const warp = (u) => u + (HANG * Math.sin(2 * Math.PI * u)) / (2 * Math.PI); // quick out, slow at the top, quick in
const heightAt = (w) => (APEX + DEPTH) * 4 * w * (1 - w) - DEPTH;
// the share of the jump when its nose touches the water on the way down
export const SPLASH_U = (() => {
  let u = 0.5;
  while (heightAt(warp(u)) > 0.9) u += 0.002;
  return u;
})();

/** The whale `u` (0..1) of the way through its jump: how far along, how high, and its tilt (nose up > 0). */
export function jumpAt(u, leap) {
  const w = warp(clamp01(u));
  const climb = (APEX + DEPTH) * 4 * (1 - 2 * w);
  return { along: w, y: heightAt(w), tilt: Math.max(-0.95, Math.min(0.95, Math.atan2(climb, Math.max(leap, 6) * 2))) };
}

/** Which of the four poses to show, each long enough to be seen: curled on the way out (two of them), opening over the top, and wide open from there until it is under the water. */
export const poseAt = (u) => (u < 0.24 ? 0 : u < 0.38 ? 3 : u < 0.53 ? 1 : 2);

/**
 * Where the event is at `now`, or null when there is nothing to draw.
 * Times called `since…` are seconds (negative: not yet).
 */
export function whalePhase(event, now) {
  if (!event || ![event.at, event.jumpAt, event.until].every(Number.isFinite)) return null;
  const { at, jumpAt: jump, until } = event;
  if (!(at < jump && jump < until) || now < at || now >= until) return null;
  const airMs = Math.min(AIR_MS, (until - jump) * 0.6);
  const landAt = jump + airMs * SPLASH_U;
  const freezeMs = Math.min(REFREEZE_MS, until - landAt);
  return {
    wait: clamp01((now - at) / (jump - at)),
    air: now < jump || now >= jump + airMs ? null : (now - jump) / airMs,
    sinceStart: (now - at) / 1000,
    sinceExit: (now - jump) / 1000,
    sinceLand: (now - landAt) / 1000,
    left: (until - now) / 1000,
    refreeze: smooth(clamp01((now - until + freezeMs) / freezeMs)), // 0 broken .. 1 whole again
  };
}

/**
 * The ice over one spot. `exit`: where it breaks out, after the knocks; otherwise where it falls back through.
 * reach: how far the cracks go (hole radii); bump: the ice lifted by a knock; since: seconds since it broke
 * (negative: still whole); heal: 0 broken .. 1 whole again.
 */
export function iceAt(phase, exit) {
  if (!phase) return null;
  const since = exit ? phase.sinceExit : phase.sinceLand;
  if (since >= 0) return { since, reach: 1.15 + 0.55 * easeOut(clamp01(since / 0.25)), bump: 0, heal: phase.refreeze };
  if (!exit) return null;
  let reach = 0,
    bump = 0;
  KNOCKS.forEach((k, i) => {
    const t = (phase.wait - k) / 0.07; // the cracks run for this share of the wait
    if (t < 0) return;
    reach += (REACH[i] - reach) * easeOut(clamp01(t));
    bump = Math.sin(Math.min(1, t) * Math.PI) * (0.6 + i * 0.2); // up with the blow and back down
  });
  return { since, reach, bump, heal: 0 };
}

// ---- The ice's pieces ----

/** A small seeded random (mulberry32): the same pieces for everyone. */
function seeded(a) {
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The part of a polygon closer to p than to q. */
function closerTo(poly, p, q) {
  const mx = (p[0] + q[0]) / 2,
    mz = (p[1] + q[1]) / 2;
  const side = ([x, z]) => (x - mx) * (q[0] - p[0]) + (z - mz) * (q[1] - p[1]); // <= 0: on p's side
  const out = [];
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length];
    const sa = side(a),
      sb = side(b);
    if (sa <= 0) out.push(a);
    if (sa * sb < 0) out.push([a[0] + ((b[0] - a[0]) * sa) / (sa - sb), a[1] + ((b[1] - a[1]) * sa) / (sa - sb)]);
  });
  return out;
}

/**
 * The hole cut into plates, on a circle of radius 1: a jagged outline split around scattered points (each
 * piece is what is closest to its point, smaller in the middle), so the plates, the cracks between them and
 * the hole's rim all match.
 * @returns {{ plates: number[][][], rim: number[][], edges: number[][][], rays: number[][][] }}
 *   plates and rim are polygons of [x, z]; edges are [from, to]; rays are the cracks that run on past the hole
 */
export function icePieces(seed = 11) {
  const rnd = seeded(seed);
  const RIM = 18,
    SITES = 22;
  const rim = Array.from({ length: RIM }, (_, i) => {
    const a = ((i + (rnd() - 0.5) * 0.6) / RIM) * Math.PI * 2,
      d = 0.9 + (i % 2 ? 0.1 : 0) * rnd() + (rnd() - 0.5) * 0.14;
    return [Math.cos(a) * d, Math.sin(a) * d];
  });
  const sites = Array.from({ length: SITES }, (_, i) => {
    const a = i * 2.399963 + (rnd() - 0.5) * 0.9,
      d = 0.84 * Math.pow((i + 0.5) / SITES, 0.62) + (rnd() - 0.5) * 0.1;
    return [Math.cos(a) * d, Math.sin(a) * d];
  });
  const plates = sites
    .map((p) => sites.reduce((poly, q) => (q === p ? poly : closerTo(poly, p, q)), rim))
    .filter((poly) => poly.length > 2);
  // the plates' sides, each once
  const seen = new Set(),
    edges = [];
  for (const poly of plates)
    poly.forEach((a, i) => {
      const b = poly[(i + 1) % poly.length];
      const key = [Math.round((a[0] + b[0]) * 500), Math.round((a[1] + b[1]) * 500)].join();
      if (!seen.has(key)) seen.add(key), edges.push([a, b]);
    });
  const rays = [];
  for (let i = 0; i < RIM; i += 2 + Math.floor(rnd() * 2)) {
    let p = rim[i],
      a = Math.atan2(p[1], p[0]);
    const steps = 1 + Math.floor(rnd() * 4);
    for (let s = 0; s < steps; s++) {
      a += (rnd() - 0.5) * 1.1;
      const len = 0.09 + rnd() * 0.14;
      const q = [p[0] + Math.cos(a) * len, p[1] + Math.sin(a) * len];
      rays.push([p, q]);
      p = q;
    }
  }
  return { plates, rim, edges, rays };
}
