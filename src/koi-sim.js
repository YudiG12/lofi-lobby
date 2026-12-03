// Pure koi shoal & pond feeding simulation (zero Three.js imports so unit tests run directly in Node).
// Models a peaceful shoal of colourful koi fish that glide together across the pond or Lago,
// steer cleanly away from shores/islands, and rush over with ripples whenever any player tosses food.

export const KOI_VARIETIES = ["kohaku", "sanke", "yamabuki", "shusui", "tancho", "benigoi"];
export const FEED_RADIUS = 18;
export const NIBBLE_DIST = 0.65;
export const CRUMB_FLIGHT_MS = 460;
export const CRUMB_LIFE_MS = 14000;
export const MAX_CRUMBS = 42;
export const KOI_FEED_COOLDOWN_MS = 1000;

// Safe open-water anchors in the town pond (avoiding the island at (4, 45)) and the Lago (around the pier)
export const TOWN_KOI_ANCHORS = [
  { x: -5.5, z: 31.5 },
  { x: 5.5, z: 31.5 },
  { x: -9.5, z: 43.0 },
  { x: -5.5, z: 50.0 },
  { x: 10.5, z: 50.0 },
  { x: 11.0, z: 38.5 },
];
export const LAKE_KOI_ANCHORS = [
  { x: -16.5, z: -8.0 },
  { x: -8.0, z: -15.5 },
  { x: -8.0, z: -0.5 },
  { x: -22.0, z: -19.0 },
  { x: -20.0, z: 6.0 },
  { x: -22.0, z: -4.0 },
];

const TAU = Math.PI * 2;

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function wrapAngle(a) {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
}

/**
 * Create a new koi shoal state distributed safely across open-water anchor points.
 * @param {{ count?: number, anchors: Array<{ x: number, z: number }>, seed?: number }} opts
 */
export function createShoal({ count = 9, anchors, seed = 42, isWater = null }) {
  const rnd = mulberry32(seed);
  const safeAnchors = anchors.length ? anchors : [{ x: 0, z: 0 }];
  const fish = [];
  for (let i = 0; i < count; i++) {
    const a = safeAnchors[i % safeAnchors.length];
    const spreadAng = rnd() * TAU;
    const spreadDist = 0.5 + rnd() * 2.2;
    let fx = a.x + Math.cos(spreadAng) * spreadDist;
    let fz = a.z + Math.sin(spreadAng) * spreadDist;
    if (isWater && !isWater(fx, fz)) {
      fx = a.x;
      fz = a.z;
    }
    fish.push({
      id: i,
      variety: KOI_VARIETIES[i % KOI_VARIETIES.length],
      size: 0.92 + rnd() * 0.34,
      x: fx,
      z: fz,
      angle: rnd() * TAU - Math.PI,
      speed: 1.2 + rnd() * 0.4,
      phase: rnd() * TAU,
      seed: rnd() * 1000,
      excited: 0,
      wakeCooldown: 0.4 + rnd() * 1.2,
    });
  }
  return {
    fish,
    crumbs: [],
    anchors: safeAnchors,
    nextCrumbId: 1,
    _floating: [],
  };
}

/**
 * Plan a water landing point `(x, z)` in front of the player for tossing koi food.
 * Checks that the landing spot itself and a small surrounding cushion are inside water.
 * @returns {{ x: number, z: number, dx: number, dz: number } | null}
 */
export function planFeedSpot(px, pz, { dx, dz, wetAt }) {
  const len = Math.hypot(dx, dz);
  if (!len) return null;
  const nx = dx / len;
  const nz = dz / len;
  const isOpen = (x, z) =>
    wetAt(x, z) &&
    wetAt(x + 0.5, z) &&
    wetAt(x - 0.5, z) &&
    wetAt(x, z + 0.5) &&
    wetAt(x, z - 0.5);

  // Scan along the player's facing/water direction for the first comfortable open-water spot
  for (let d = 1.6; d <= 12; d += 0.45) {
    const tx = px + nx * d;
    const tz = pz + nz * d;
    if (isOpen(tx, tz)) {
      // Toss slightly past the very edge (~1.1 units further in if still water) so the shoal has room to gather
      const furtherX = px + nx * (d + 1.1);
      const furtherZ = pz + nz * (d + 1.1);
      const fx = isOpen(furtherX, furtherZ) ? furtherX : tx;
      const fz = isOpen(furtherX, furtherZ) ? furtherZ : tz;
      return {
        x: Math.round(fx * 100) / 100,
        z: Math.round(fz * 100) / 100,
        dx: nx,
        dz: nz,
      };
    }
  }
  return null;
}

/**
 * Spawn a handful of food crumbs arcing from `from` onto open water around `target`.
 */
export function spawnFeedCrumbs(state, { from, target, now, count = 6, isWater = () => true, rand = Math.random }) {
  if (!isWater(target.x, target.z)) return [];
  const spawned = [];
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * TAU + (rand() - 0.5) * 0.5;
    const dist = i === 0 ? 0.15 : 0.4 + rand() * 1.05;
    let tx = target.x + Math.cos(ang) * dist;
    let tz = target.z + Math.sin(ang) * dist;
    if (!isWater(tx, tz)) {
      tx = target.x;
      tz = target.z;
    }
    const flight = CRUMB_FLIGHT_MS + Math.round((rand() - 0.5) * 140);
    const crumb = {
      id: state.nextCrumbId++,
      fromX: from.x,
      fromY: from.y,
      fromZ: from.z,
      x: tx,
      z: tz,
      bornAt: now,
      landAt: now + flight,
      expireAt: now + flight + CRUMB_LIFE_MS,
      air: true,
      eaten: false,
      bobPhase: rand() * TAU,
    };
    state.crumbs.push(crumb);
    spawned.push(crumb);
  }
  if (state.crumbs.length > MAX_CRUMBS) {
    state.crumbs.splice(0, state.crumbs.length - MAX_CRUMBS);
  }
  return spawned;
}

/**
 * Advance koi shoal physics, boids schooling, shore avoidance, and crumb feeding by `dt` seconds.
 */
export function stepShoal(state, dt, now, { isWater, frozen = false, onLand, onNibble, onWake } = {}) {
  const stepDt = Math.min(Math.max(dt, 0), 0.1);
  if (stepDt <= 0) return;

  // 1. Update food crumbs (flight -> splash -> floating -> eaten/expired)
  const floating = (state._floating ??= []);
  floating.length = 0;
  for (let i = state.crumbs.length - 1; i >= 0; i--) {
    const c = state.crumbs[i];
    if (c.eaten || now >= c.expireAt) {
      state.crumbs.splice(i, 1);
      continue;
    }
    if (c.air && now >= c.landAt) {
      c.air = false;
      onLand?.(c.x, c.z);
    }
    if (!c.air) floating.push(c);
  }

  const fish = state.fish;
  const n = fish.length;

  // 2. Steer & move each koi
  for (let i = 0; i < n; i++) {
    const k = fish[i];
    let targetCrumb = null;
    let bestCrumbDist = FEED_RADIUS;

    if (floating.length) {
      for (const c of floating) {
        if (c.eaten) continue;
        const d = Math.hypot(c.x - k.x, c.z - k.z);
        if (d < bestCrumbDist) {
          bestCrumbDist = d;
          targetCrumb = c;
        }
      }
    }

    const feeding = !!targetCrumb;
    k.excited += ((feeding ? 1 : 0) - k.excited) * Math.min(1, stepDt * (feeding ? 3.5 : 1.4));

    // Base desired heading
    let desiredAngle = k.angle;
    if (targetCrumb) {
      desiredAngle = Math.atan2(targetCrumb.z - k.z, targetCrumb.x - k.x);
      if (bestCrumbDist < NIBBLE_DIST) {
        targetCrumb.eaten = true;
        onNibble?.(targetCrumb.x, targetCrumb.z, k);
      }
    } else {
      // Calm meandering + gentle schooling (separation, cohesion, alignment)
      const wander = Math.sin(now * 0.00055 + k.seed) * 0.55 + Math.cos(now * 0.00031 + k.seed * 1.7) * 0.35;
      let sepX = 0,
        sepZ = 0,
        cohX = 0,
        cohZ = 0,
        aliX = 0,
        aliZ = 0,
        neighbors = 0;
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const o = fish[j];
        const dx = k.x - o.x;
        const dz = k.z - o.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.001 && d < 1.8) {
          const push = (1.8 - d) / 1.8;
          sepX += (dx / d) * push;
          sepZ += (dz / d) * push;
        }
        if (d < 6.5) {
          cohX += o.x;
          cohZ += o.z;
          aliX += Math.cos(o.angle);
          aliZ += Math.sin(o.angle);
          neighbors++;
        }
      }
      let vx = Math.cos(k.angle + wander * stepDt * 1.4);
      let vz = Math.sin(k.angle + wander * stepDt * 1.4);
      if (neighbors > 0) {
        const cx = cohX / neighbors - k.x;
        const cz = cohZ / neighbors - k.z;
        const cd = Math.hypot(cx, cz) || 1;
        vx += (cx / cd) * 0.14 + (aliX / neighbors) * 0.18;
        vz += (cz / cd) * 0.14 + (aliZ / neighbors) * 0.18;
      }
      vx += sepX * 0.85;
      vz += sepZ * 0.85;
      desiredAngle = Math.atan2(vz, vx);
    }

    // Personal separation even while rushing to food so fish fan out gracefully
    if (feeding) {
      let sepX = 0,
        sepZ = 0;
      for (let j = 0; j < n; j++) {
        if (i === j) continue;
        const o = fish[j];
        const dx = k.x - o.x;
        const dz = k.z - o.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.001 && d < 1.15) {
          sepX += (dx / d) * ((1.15 - d) / 1.15);
          sepZ += (dz / d) * ((1.15 - d) / 1.15);
        }
      }
      if (sepX || sepZ) {
        desiredAngle = Math.atan2(Math.sin(desiredAngle) + sepZ * 0.65, Math.cos(desiredAngle) + sepX * 0.65);
      }
    }

    // Shore & island avoidance using 3 water feelers ahead
    const look = 1.9;
    const fwdOk = isWater(k.x + Math.cos(k.angle) * look, k.z + Math.sin(k.angle) * look);
    const leftOk = isWater(k.x + Math.cos(k.angle + 0.65) * look, k.z + Math.sin(k.angle + 0.65) * look);
    const rightOk = isWater(k.x + Math.cos(k.angle - 0.65) * look, k.z + Math.sin(k.angle - 0.65) * look);
    if (!fwdOk || !leftOk || !rightOk) {
      if (leftOk && !rightOk) desiredAngle = k.angle + 1.15;
      else if (rightOk && !leftOk) desiredAngle = k.angle - 1.15;
      else if (!fwdOk) {
        // Steer back toward nearest safe open-water anchor
        const anchor = nearestAnchor(state.anchors, k.x, k.z);
        desiredAngle = Math.atan2(anchor.z - k.z, anchor.x - k.x);
      }
    }

    const turnRate = (frozen ? 1.8 + k.excited * 2.6 : 2.5 + k.excited * 3.4) * stepDt;
    const diff = wrapAngle(desiredAngle - k.angle);
    k.angle = wrapAngle(k.angle + Math.max(-turnRate, Math.min(turnRate, diff)));

    const targetSpeed = frozen ? 0.75 + k.excited * 2.05 : 1.35 + k.excited * 2.25;
    k.speed += (targetSpeed - k.speed) * Math.min(1, stepDt * 3.2);

    const nx = k.x + Math.cos(k.angle) * k.speed * stepDt;
    const nz = k.z + Math.sin(k.angle) * k.speed * stepDt;
    if (isWater(nx, nz)) {
      k.x = nx;
      k.z = nz;
    } else {
      // Gently pull back toward nearest open-water anchor if pressed right on the shore
      const anchor = nearestAnchor(state.anchors, k.x, k.z);
      const ax = anchor.x - k.x;
      const az = anchor.z - k.z;
      const ad = Math.hypot(ax, az) || 1;
      const rx = k.x + (ax / ad) * Math.min(ad, k.speed * stepDt);
      const rz = k.z + (az / ad) * Math.min(ad, k.speed * stepDt);
      if (isWater(rx, rz)) {
        k.x = rx;
        k.z = rz;
      }
      k.angle = Math.atan2(az, ax);
    }

    // Advance tail-wag animation phase
    k.phase = (k.phase + stepDt * (frozen ? 2.4 : 5.5 + k.excited * 6.5)) % TAU;

    // Gentle water wake ripple when excited during feeding
    k.wakeCooldown -= stepDt;
    if (!frozen && k.excited > 0.45 && k.wakeCooldown <= 0) {
      k.wakeCooldown = 0.85 + (k.seed % 0.7);
      onWake?.(k.x, k.z);
    }
  }
}

function nearestAnchor(anchors, x, z) {
  let best = anchors[0];
  let bestD = Infinity;
  for (const a of anchors) {
    const d = (a.x - x) ** 2 + (a.z - z) ** 2;
    if (d < bestD) {
      bestD = d;
      best = a;
    }
  }
  return best;
}
