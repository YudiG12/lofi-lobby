// Starter buddy Pokémon definitions & pure follow-trail physics shared by the 3D client,
// UI pickers, Worker room validation, and unit tests.
// Sprites are 8-directional (Walk, Idle, Hop) and 1-directional (Sleep) from PMDCollab/SpriteCollab.

export const BUDDIES = [
  {
    id: "bulbasaur",
    label: "Bulbasaur",
    dex: "0001",
    color: "#6bc97c",
    anims: {
      walk: { file: "Walk-Anim.png", columns: 6, rows: 8, frameWidth: 40, frameHeight: 40, durations: [4, 4, 4, 4, 4, 4] },
      idle: { file: "Idle-Anim.png", columns: 3, rows: 8, frameWidth: 32, frameHeight: 40, durations: [40, 6, 6] },
      sleep: { file: "Sleep-Anim.png", columns: 2, rows: 1, frameWidth: 24, frameHeight: 24, durations: [30, 35] },
      hop: { file: "Hop-Anim.png", columns: 10, rows: 8, frameWidth: 32, frameHeight: 80, durations: [2, 1, 2, 3, 4, 4, 3, 2, 1, 2] },
    },
  },
  {
    id: "charmander",
    label: "Charmander",
    dex: "0004",
    color: "#f28444",
    anims: {
      walk: { file: "Walk-Anim.png", columns: 4, rows: 8, frameWidth: 32, frameHeight: 32, durations: [6, 8, 6, 8] },
      idle: { file: "Idle-Anim.png", columns: 4, rows: 8, frameWidth: 32, frameHeight: 40, durations: [12, 8, 8, 8] },
      sleep: { file: "Sleep-Anim.png", columns: 2, rows: 1, frameWidth: 32, frameHeight: 24, durations: [30, 35] },
      hop: { file: "Hop-Anim.png", columns: 10, rows: 8, frameWidth: 32, frameHeight: 88, durations: [2, 1, 2, 3, 4, 4, 3, 2, 1, 2] },
    },
  },
  {
    id: "squirtle",
    label: "Squirtle",
    dex: "0007",
    color: "#5cb8f2",
    anims: {
      walk: { file: "Walk-Anim.png", columns: 4, rows: 8, frameWidth: 32, frameHeight: 32, durations: [12, 8, 12, 8] },
      idle: { file: "Idle-Anim.png", columns: 8, rows: 8, frameWidth: 32, frameHeight: 32, durations: [30, 2, 2, 4, 4, 4, 2, 2] },
      sleep: { file: "Sleep-Anim.png", columns: 2, rows: 1, frameWidth: 24, frameHeight: 24, durations: [30, 35] },
      hop: { file: "Hop-Anim.png", columns: 10, rows: 8, frameWidth: 32, frameHeight: 72, durations: [2, 1, 2, 3, 4, 4, 3, 2, 1, 2] },
    },
  },
  {
    id: "pikachu",
    label: "Pikachu",
    dex: "0025",
    color: "#f7cf3d",
    anims: {
      walk: { file: "Walk-Anim.png", columns: 4, rows: 8, frameWidth: 32, frameHeight: 40, durations: [8, 10, 8, 10] },
      idle: { file: "Idle-Anim.png", columns: 6, rows: 8, frameWidth: 40, frameHeight: 56, durations: [40, 2, 3, 3, 3, 2] },
      sleep: { file: "Sleep-Anim.png", columns: 2, rows: 1, frameWidth: 32, frameHeight: 40, durations: [30, 35] },
      hop: { file: "Hop-Anim.png", columns: 10, rows: 8, frameWidth: 40, frameHeight: 88, durations: [2, 1, 2, 3, 4, 4, 3, 2, 1, 2] },
    },
  },
];

// Asleep in all 8 directions (Rest-Anim.png, from scripts/make-buddy-rest-sheets.py): the upstream sleep sheet shows one view
// only, so a buddy in its trainer's lap or on a ride, which turns with them, uses this one: the same drawing, mirrored or
// with its face taken out for the angles the original does not show.
for (const b of BUDDIES) {
  const { frameWidth, frameHeight, columns, durations } = b.anims.sleep;
  b.anims.rest = { file: "Rest-Anim.png", columns, rows: 8, frameWidth, frameHeight, durations };
}

export const BUDDY_IDS = BUDDIES.map((b) => b.id);
const BY_ID = new Map(BUDDIES.map((b) => [b.id, b]));

/** Normalize any incoming buddy id (empty string = no buddy). */
export const normalizeBuddy = (b) => (typeof b === "string" && BY_ID.has(b) ? b : "");

/** Look up buddy metadata by id, or null when none / invalid. */
export const buddyMeta = (b) => BY_ID.get(normalizeBuddy(b)) || null;

export const BUDDY_FOLLOW_DIST = 2.75; // comfortable gap behind the trainer
export const BUDDY_STOP_DIST = 2.4;    // hysteresis stop distance to prevent walk/idle flicker
export const BUDDY_SIT_OFFSET = 2.35;  // beside the trainer when sitting
export const BUDDY_TELEPORT_DIST = 18; // snap behind trainer on portal / spawn jump
export const BUDDY_HOP_MS = 800;       // 2 full 24-tick hop cycles at 60 fps (lands cleanly on feet)
const TRAIL_STEP = 0.45;               // minimum owner travel before recording a breadcrumb
const TRAIL_MAX = 40;

const DIR_VEC = {
  down: [0, 1],
  up: [0, -1],
  left: [-1, 0],
  right: [1, 0],
};

/** Compute the spot immediately behind or beside a trainer facing `dir`. */
export function buddyRestSpot(ownerX, ownerZ, dir, sitting = false) {
  const [vx, vz] = DIR_VEC[dir] || DIR_VEC.down;
  if (sitting) {
    // Sit right beside the trainer (perpendicular to facing direction)
    const sx = vz !== 0 ? 1 : 0;
    const sz = vx !== 0 ? 1 : 0;
    return { x: ownerX + sx * BUDDY_SIT_OFFSET, z: ownerZ + sz * BUDDY_SIT_OFFSET };
  }
  return { x: ownerX - vx * BUDDY_FOLLOW_DIST, z: ownerZ - vz * BUDDY_FOLLOW_DIST };
}

/** Create fresh follow state anchored behind the owner. */
export function createBuddyState(ownerX, ownerZ, dir = "down") {
  const spot = buddyRestSpot(ownerX, ownerZ, dir, false);
  return {
    x: spot.x,
    z: spot.z,
    dx: 0,
    dz: 1,
    moving: false,
    running: false,
    hopUntil: 0,
    trail: [{ x: ownerX, z: ownerZ }],
  };
}

/**
 * Advance the buddy's 2D follow position along the owner's breadcrumb trail.
 * Pure function so both local player, remote players, and unit tests share identical physics.
 */
export function stepBuddyFollow(state, owner, dt, { isWater = () => false, now = 0 } = {}) {
  const dtClamped = Math.min(Math.max(dt, 0), 0.1);
  const ox = owner.x, oz = owner.z;
  const dir = owner.dir || "down";
  const sitting = !!owner.sitting;
  const ownerSpeed = owner.running ? 14 : 9.2;

  // Large jump (scene change, spawn reset, ride dismount): snap cleanly beside/behind owner
  const distToOwner = Math.hypot(ox - state.x, oz - state.z);
  if (distToOwner > BUDDY_TELEPORT_DIST || !Number.isFinite(state.x) || !Number.isFinite(state.z)) {
    const snap = buddyRestSpot(ox, oz, dir, sitting);
    state.x = isWater(snap.x, snap.z) ? ox : snap.x;
    state.z = isWater(snap.x, snap.z) ? oz : snap.z;
    state.trail = [{ x: ox, z: oz }];
    state.moving = false;
    state.running = false;
    const [vx, vz] = DIR_VEC[dir] || DIR_VEC.down;
    state.dx = vx;
    state.dz = vz;
    return { pose: sitting ? "sleep" : "idle", speedRatio: 1 };
  }

  // Record breadcrumb when owner moves far enough from the last breadcrumb
  const last = state.trail[state.trail.length - 1];
  if (!last || Math.hypot(ox - last.x, oz - last.z) >= TRAIL_STEP) {
    state.trail.push({ x: ox, z: oz });
    if (state.trail.length > TRAIL_MAX) state.trail.shift();
  }

  // Pick target: when sitting, walk beside the trainer; otherwise follow the oldest breadcrumb
  // until within BUDDY_FOLLOW_DIST of the trainer.
  let tx = state.x, tz = state.z;
  let wantMove = false;
  if (sitting) {
    const side = buddyRestSpot(ox, oz, dir, true);
    const alt = { x: ox - (side.x - ox), z: oz - (side.z - oz) };
    const chosen = !isWater(side.x, side.z) ? side : !isWater(alt.x, alt.z) ? alt : { x: ox, z: oz };
    tx = chosen.x;
    tz = chosen.z;
    wantMove = Math.hypot(tx - state.x, tz - state.z) > 0.25;
    state.trail = [{ x: ox, z: oz }];
  } else {
    // Drop breadcrumbs that are already behind/too close to the buddy, while keeping a gap to owner
    while (state.trail.length > 1 && Math.hypot(state.trail[0].x - state.x, state.trail[0].z - state.z) < 0.6) {
      state.trail.shift();
    }
    const followThreshold = state.moving ? BUDDY_STOP_DIST : BUDDY_FOLLOW_DIST;
    if (distToOwner > followThreshold) {
      const head = state.trail[0] || { x: ox, z: oz };
      // If trail has multiple points, follow the breadcrumb; otherwise approach up to BUDDY_STOP_DIST
      if (state.trail.length > 1) {
        tx = head.x;
        tz = head.z;
      } else {
        const ratio = (distToOwner - BUDDY_STOP_DIST) / distToOwner;
        tx = state.x + (ox - state.x) * ratio;
        tz = state.z + (oz - state.z) * ratio;
      }
      wantMove = Math.hypot(tx - state.x, tz - state.z) > 0.04;
    } else if (distToOwner < 1.15 && !owner.moving) {
      // Gently step back if trainer walked right on top of the buddy and stopped
      const back = buddyRestSpot(ox, oz, dir, false);
      if (!isWater(back.x, back.z)) {
        tx = back.x;
        tz = back.z;
        wantMove = Math.hypot(tx - state.x, tz - state.z) > 0.2;
      }
    }
  }

  let speedRatio = 1;
  if (wantMove) {
    const vx = tx - state.x;
    const vz = tz - state.z;
    const d = Math.hypot(vx, vz);
    // Catch-up boost if far behind (e.g. trainer sprinting)
    const boost = distToOwner > BUDDY_FOLLOW_DIST + 2.2 ? 1.45 : owner.running ? 1.35 : 1;
    const speed = ownerSpeed * boost;
    let step = Math.min(d, speed * dtClamped);
    // While the trainer is walking, pace smoothly at BUDDY_STOP_DIST instead of overshooting into idle
    if (!sitting && owner.moving && distToOwner > BUDDY_STOP_DIST) {
      step = Math.min(step, Math.max(0.05, distToOwner - (BUDDY_STOP_DIST + 0.06)));
    }
    const nx = state.x + (vx / d) * step;
    const nz = state.z + (vz / d) * step;
    let moved = false;
    if (!isWater(nx, nz)) {
      state.x = nx;
      state.z = nz;
      moved = true;
    } else if (Math.abs(nx - state.x) > 1e-4 && !isWater(nx, state.z)) {
      state.x = nx;
      moved = true;
    } else if (Math.abs(nz - state.z) > 1e-4 && !isWater(state.x, nz)) {
      state.z = nz;
      moved = true;
    }
    if (moved) {
      state.dx = vx / d;
      state.dz = vz / d;
      state.moving = true;
      state.running = boost > 1.2;
      speedRatio = state.running ? 1.4 : 1;
    } else {
      state.moving = false;
      state.running = false;
    }
  } else {
    state.moving = false;
    state.running = false;
    if (!sitting && distToOwner > 0.3) {
      // Face subtly along owner's direction when resting behind them
      const [vx, vz] = DIR_VEC[dir] || DIR_VEC.down;
      state.dx = vx;
      state.dz = vz;
    }
  }

  let pose = "idle";
  if (state.moving) pose = "walk";
  else if (sitting) pose = "sleep";
  else if (now < state.hopUntil) pose = "hop";

  return { pose, speedRatio };
}
