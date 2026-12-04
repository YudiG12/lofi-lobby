// Pure 2.5D DDA Raycaster game core inspired by 1993 DOOM ("Yes, it runs DOOM!").
// Zero DOM / Canvas imports and zero external WAD assets — 3 handcrafted levels (E1M1-E1M3),
// keycard doors, retro enemies (Imp, Pinky, Cacodemon), projectiles, pickups, and automap fog-of-war.

// Tile legend:
// 0 = open floor
// 1 = tech-base concrete wall
// 2 = hellstone red brick wall
// 3 = amber industrial metal panel
// 4 = unlocked sliding door (opens on proximity / E)
// 5 = EXIT switch wall (touch / E to clear level!)
// 6 = BLUE keycard locked door
// 7 = RED keycard locked door

export const DOOM_LEVELS = [
  {
    code: "E1M1",
    name: "HANGAR ENTRY",
    spawn: { x: 2.5, y: 2.5, angle: 0 },
    map: [
      "1111111111111111",
      "1000010000000001",
      "1000010003330001",
      "1000040000000001",
      "1000010000000001",
      "1114111116111111",
      "1000000100000001",
      "1002200100222001",
      "1002200400000001",
      "1000000100000001",
      "1111111111141111",
      "1000000000000051",
      "1111111111111111",
    ],
    enemies: [
      { type: "imp", x: 8.5, y: 3.5 },
      { type: "imp", x: 13.5, y: 2.5 },
      { type: "pinky", x: 5.5, y: 8.5 },
      { type: "caco", x: 12.5, y: 8.5 },
      { type: "imp", x: 11.5, y: 11.5 },
    ],
    pickups: [
      { type: "key-blue", x: 13.5, y: 1.5 },
      { type: "ammo", x: 5.5, y: 7.5 },
      { type: "medkit", x: 9.5, y: 9.5 },
    ],
  },
  {
    code: "E1M2",
    name: "NUCLEAR PLANT",
    spawn: { x: 2.5, y: 6.5, angle: 0 },
    map: [
      "3333333333333333",
      "3000003000000053",
      "3022003002220003",
      "3020004000020003",
      "3000003000000003",
      "3334333337333333",
      "3000000000000003",
      "3001100000110003",
      "3001100000110003",
      "3000003430000003",
      "3000003030000003",
      "3333333333333333",
    ],
    enemies: [
      { type: "imp", x: 7.5, y: 6.5 },
      { type: "pinky", x: 12.5, y: 6.5 },
      { type: "caco", x: 4.5, y: 2.5 },
      { type: "imp", x: 10.5, y: 3.5 },
      { type: "caco", x: 13.5, y: 2.5 },
      { type: "pinky", x: 7.5, y: 10.5 },
    ],
    pickups: [
      { type: "key-red", x: 1.5, y: 1.5 },
      { type: "ammo", x: 7.5, y: 10.5 },
      { type: "medkit", x: 13.5, y: 8.5 },
      { type: "ammo", x: 5.5, y: 4.5 },
    ],
  },
  {
    code: "E1M3",
    name: "TOXIN CITADEL",
    spawn: { x: 2.5, y: 10.5, angle: -Math.PI / 2 },
    map: [
      "2222222222222222",
      "2500002000000002",
      "2003302003330002",
      "2003307000000002",
      "2000002000000002",
      "2222222224222222",
      "2000000000000002",
      "2001100220011002",
      "2000000000000002",
      "2224222222262222",
      "2000002000000002",
      "2000002000000002",
      "2222222222222222",
    ],
    enemies: [
      { type: "imp", x: 11.5, y: 10.5 },
      { type: "pinky", x: 5.5, y: 6.5 },
      { type: "caco", x: 11.5, y: 6.5 },
      { type: "imp", x: 13.5, y: 2.5 },
      { type: "caco", x: 9.5, y: 3.5 },
      { type: "pinky", x: 4.5, y: 4.5 },
      { type: "caco", x: 3.5, y: 1.5 },
    ],
    pickups: [
      { type: "key-blue", x: 13.5, y: 6.5 },
      { type: "key-red", x: 13.5, y: 1.5 },
      { type: "medkit", x: 7.5, y: 8.5 },
      { type: "ammo", x: 2.5, y: 6.5 },
      { type: "medkit", x: 10.5, y: 4.5 },
    ],
  },
];

export const ENEMY_SPECS = {
  imp: { hp: 45, speed: 1.55, range: 7.5, damage: 10, fireCooldown: 2.1, ranged: true },
  pinky: { hp: 65, speed: 2.45, range: 1.15, damage: 14, fireCooldown: 1.15, ranged: false },
  caco: { hp: 80, speed: 1.35, range: 8.5, damage: 13, fireCooldown: 2.4, ranged: true },
};

const PLAYER_R = 0.28;
const MOVE_SPEED = 3.6;
const TURN_SPEED = 2.4;

export function createDoomState(levelIndex = 0) {
  const idx = Math.max(0, Math.min(DOOM_LEVELS.length - 1, levelIndex));
  const def = DOOM_LEVELS[idx];
  const grid = def.map.map((row) => [...row].map((ch) => Number(ch)));
  const h = grid.length;
  const w = grid[0].length;
  const explored = Array.from({ length: h }, () => Array(w).fill(false));
  const s = {
    levelIndex: idx,
    code: def.code,
    name: def.name,
    w,
    h,
    grid,
    explored,
    px: def.spawn.x,
    py: def.spawn.y,
    angle: def.spawn.angle,
    pitch: 0,
    hp: 100,
    ammo: 28,
    kills: 0,
    totalEnemies: def.enemies.length,
    keys: { blue: false, red: false },
    enemies: def.enemies.map((e, i) => ({
      id: i,
      type: e.type,
      x: e.x,
      y: e.y,
      hp: ENEMY_SPECS[e.type].hp,
      maxHp: ENEMY_SPECS[e.type].hp,
      alive: true,
      hurtTimer: 0,
      fireTimer: 0.7 + (i % 3) * 0.45,
      phase: i * 1.1,
    })),
    pickups: def.pickups.map((p, i) => ({ id: i, ...p, taken: false })),
    projectiles: [],
    shootCooldown: 0,
    muzzleTimer: 0,
    hurtFlash: 0,
    pickupFlash: 0,
    bobPhase: 0,
    bobAmp: 0,
    showMap: false,
    message: `${def.code}: ${def.name}`,
    messageTimer: 3.0,
    dead: false,
    victory: false,
  };
  markExplored(s);
  return s;
}

export function tileAt(s, x, y) {
  const tx = Math.floor(x);
  const ty = Math.floor(y);
  if (tx < 0 || ty < 0 || tx >= s.w || ty >= s.h) return 1;
  return s.grid[ty][tx];
}

export function isSolidTile(t) {
  return t !== 0;
}

function canStand(s, x, y) {
  return (
    !isSolidTile(tileAt(s, x - PLAYER_R, y - PLAYER_R)) &&
    !isSolidTile(tileAt(s, x + PLAYER_R, y - PLAYER_R)) &&
    !isSolidTile(tileAt(s, x - PLAYER_R, y + PLAYER_R)) &&
    !isSolidTile(tileAt(s, x + PLAYER_R, y + PLAYER_R))
  );
}

function markExplored(s) {
  const cx = Math.floor(s.px);
  const cy = Math.floor(s.py);
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx >= 0 && ny >= 0 && nx < s.w && ny < s.h) s.explored[ny][nx] = true;
    }
  }
}

/** Cast a single DDA ray from `(ox, oy)` at `angle`; returns hit distance, wall tile, texture U, and side. */
export function castRay(s, ox, oy, angle, maxDist = 24) {
  const dx = Math.cos(angle);
  const dy = Math.sin(angle);
  let mapX = Math.floor(ox);
  let mapY = Math.floor(oy);
  const deltaDistX = dx === 0 ? 1e6 : Math.abs(1 / dx);
  const deltaDistY = dy === 0 ? 1e6 : Math.abs(1 / dy);

  let stepX, sideDistX;
  if (dx < 0) {
    stepX = -1;
    sideDistX = (ox - mapX) * deltaDistX;
  } else {
    stepX = 1;
    sideDistX = (mapX + 1.0 - ox) * deltaDistX;
  }
  let stepY, sideDistY;
  if (dy < 0) {
    stepY = -1;
    sideDistY = (oy - mapY) * deltaDistY;
  } else {
    stepY = 1;
    sideDistY = (mapY + 1.0 - oy) * deltaDistY;
  }

  let side = 0;
  let tile = 1;
  let dist = maxDist;
  for (let i = 0; i < 48; i++) {
    if (sideDistX < sideDistY) {
      sideDistX += deltaDistX;
      mapX += stepX;
      side = 0;
    } else {
      sideDistY += deltaDistY;
      mapY += stepY;
      side = 1;
    }
    if (mapX < 0 || mapY < 0 || mapX >= s.w || mapY >= s.h) {
      tile = 1;
      dist = side === 0 ? sideDistX - deltaDistX : sideDistY - deltaDistY;
      break;
    }
    tile = s.grid[mapY][mapX];
    if (isSolidTile(tile)) {
      dist = side === 0 ? sideDistX - deltaDistX : sideDistY - deltaDistY;
      break;
    }
  }
  dist = Math.max(0.05, Math.min(maxDist, dist));
  let wallX = side === 0 ? oy + dist * dy : ox + dist * dx;
  wallX -= Math.floor(wallX);
  return { dist, tile, side, u: wallX, mapX, mapY };
}

export function hasLineOfSight(s, x0, y0, x1, y1) {
  const dist = Math.hypot(x1 - x0, y1 - y0);
  if (dist < 0.05) return true;
  const hit = castRay(s, x0, y0, Math.atan2(y1 - y0, x1 - x0), dist + 0.2);
  return hit.dist >= dist - 0.15;
}

/** Interact with doors or EXIT switch directly in front of the player (or right nearby). */
export function interactDoom(s) {
  if (s.dead || s.victory) return null;
  const range = 1.35;
  const steps = Math.ceil(range / 0.05);
  for (let i = 1; i <= steps; i++) {
    const distance = Math.min(range, i * 0.05);
    const cx = s.px + Math.cos(s.angle) * distance;
    const cy = s.py + Math.sin(s.angle) * distance;
    const tx = Math.floor(cx);
    const ty = Math.floor(cy);
    if (tx < 0 || ty < 0 || tx >= s.w || ty >= s.h) return null;
    const t = s.grid[ty][tx];
    if (t === 0) continue;
    if (t === 1 || t === 2 || t === 3) return null; // the first wall blocks interaction with anything behind it
    if (t === 4) {
      s.grid[ty][tx] = 0;
      s.message = "DOOR OPENED";
      s.messageTimer = 1.6;
      return "door";
    }
    if (t === 6) {
      if (s.keys.blue) {
        s.grid[ty][tx] = 0;
        s.message = "BLUE DOOR UNLOCKED";
        s.messageTimer = 1.8;
        return "door";
      }
      s.message = "NEED BLUE KEYCARD";
      s.messageTimer = 1.8;
      return "locked";
    }
    if (t === 7) {
      if (s.keys.red) {
        s.grid[ty][tx] = 0;
        s.message = "RED DOOR UNLOCKED";
        s.messageTimer = 1.8;
        return "door";
      }
      s.message = "NEED RED KEYCARD";
      s.messageTimer = 1.8;
      return "locked";
    }
    if (t === 5) {
      if (s.levelIndex + 1 < DOOM_LEVELS.length) {
        const next = createDoomState(s.levelIndex + 1);
        next.hp = Math.max(60, s.hp);
        next.ammo = Math.max(20, s.ammo + 8);
        Object.assign(s, next);
        return "next-level";
      }
      s.victory = true;
      s.message = "ALL EPISODES CLEARED!";
      s.messageTimer = 99;
      return "victory";
    }
  }
  return null;
}

/** Fire the retro shotgun/blaster straight ahead (checks cone + LOS against living enemies). */
export function shootDoom(s) {
  if (s.dead || s.victory || s.shootCooldown > 0) return { fired: false, hit: false, killed: false };
  if (s.ammo <= 0) {
    s.message = "OUT OF AMMO!";
    s.messageTimer = 1.2;
    return { fired: false, hit: false, killed: false };
  }
  s.ammo--;
  s.shootCooldown = 0.34;
  s.muzzleTimer = 0.1;

  // Find closest living enemy within aiming cone with unobstructed LOS
  let best = null;
  let bestDist = 13;
  for (const e of s.enemies) {
    if (!e.alive) continue;
    const dx = e.x - s.px;
    const dy = e.y - s.py;
    const d = Math.hypot(dx, dy);
    if (d > bestDist) continue;
    let diff = Math.atan2(dy, dx) - s.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const cone = Math.min(0.28, 0.09 + 0.25 / Math.max(1, d));
    if (Math.abs(diff) <= cone && hasLineOfSight(s, s.px, s.py, e.x, e.y)) {
      best = e;
      bestDist = d;
    }
  }

  if (best) {
    best.hp -= 28;
    best.hurtTimer = 0.18;
    if (best.hp <= 0) {
      best.alive = false;
      s.kills++;
      return { fired: true, hit: true, killed: true };
    }
    return { fired: true, hit: true, killed: false };
  }
  return { fired: true, hit: false, killed: false };
}

/**
 * Advance DOOM simulation by `dt` seconds.
 * @param {object} s
 * @param {number} dt
 * @param {{ forward?: number, strafe?: number, turn?: number, shoot?: boolean, interact?: boolean }} input
 */
export function stepDoom(s, dt, input = {}) {
  const events = [];
  const stepDt = Math.min(Math.max(dt, 0), 0.05);
  if (stepDt <= 0) return events;

  s.shootCooldown = Math.max(0, s.shootCooldown - stepDt);
  s.muzzleTimer = Math.max(0, s.muzzleTimer - stepDt);
  s.hurtFlash = Math.max(0, s.hurtFlash - stepDt * 2.5);
  s.pickupFlash = Math.max(0, s.pickupFlash - stepDt * 2.5);
  s.messageTimer = Math.max(0, s.messageTimer - stepDt);

  if (s.dead || s.victory) return events;

  // Turn (keyboard + pointer-lock mouse yaw) & vertical pitch look (-1..1)
  if (input.turn) s.angle += input.turn * TURN_SPEED * stepDt;
  if (input.turnDelta) s.angle += input.turnDelta;
  if (input.pitchDelta) s.pitch = Math.max(-1, Math.min(1, (s.pitch || 0) + input.pitchDelta));

  // Move (with axis-separated wall sliding!)
  const fwd = input.forward || 0;
  const str = input.strafe || 0;
  let vx = Math.cos(s.angle) * fwd - Math.sin(s.angle) * str;
  let vy = Math.sin(s.angle) * fwd + Math.cos(s.angle) * str;
  const len = Math.hypot(vx, vy);
  if (len > 0.001) {
    vx = (vx / len) * MOVE_SPEED * stepDt;
    vy = (vy / len) * MOVE_SPEED * stepDt;
    if (canStand(s, s.px + vx, s.py)) s.px += vx;
    if (canStand(s, s.px, s.py + vy)) s.py += vy;
    s.bobPhase += stepDt * 11;
    s.bobAmp += (1 - s.bobAmp) * Math.min(1, stepDt * 10);
    markExplored(s);
    // Auto-open unlocked doors when walking right up to them for smooth arcade flow!
    const aheadX = Math.floor(s.px + Math.cos(s.angle) * 0.72);
    const aheadY = Math.floor(s.py + Math.sin(s.angle) * 0.72);
    if (aheadX >= 0 && aheadY >= 0 && aheadX < s.w && aheadY < s.h) {
      const t = s.grid[aheadY][aheadX];
      if (t === 4 || t === 5 || (t === 6 && s.keys.blue) || (t === 7 && s.keys.red)) {
        const res = interactDoom(s);
        if (res) events.push(res);
      }
    }
  } else {
    s.bobAmp *= Math.max(0, 1 - stepDt * 10);
  }

  if (input.interact) {
    const res = interactDoom(s);
    if (res) events.push(res);
  }
  if (s.victory) return events;
  if (input.shoot) {
    const res = shootDoom(s);
    if (res.fired) events.push(res.killed ? "kill" : res.hit ? "hit" : "shoot");
  }

  // Pickups
  for (const p of s.pickups) {
    if (p.taken) continue;
    if (Math.hypot(p.x - s.px, p.y - s.py) < 0.65) {
      if (p.type === "medkit" && s.hp >= 100) continue;
      p.taken = true;
      s.pickupFlash = 0.7;
      if (p.type === "medkit") {
        s.hp = Math.min(100, s.hp + 30);
        s.message = "PICKED UP MEDKIT +30 HP";
      } else if (p.type === "ammo") {
        s.ammo += 12;
        s.message = "PICKED UP AMMO +12";
      } else if (p.type === "key-blue") {
        s.keys.blue = true;
        s.message = "GOT BLUE KEYCARD!";
      } else if (p.type === "key-red") {
        s.keys.red = true;
        s.message = "GOT RED KEYCARD!";
      }
      s.messageTimer = 2.0;
      events.push("pickup");
    }
  }

  // Enemies AI (chase + attack when they see the player)
  for (const e of s.enemies) {
    if (!e.alive) continue;
    e.hurtTimer = Math.max(0, e.hurtTimer - stepDt);
    e.phase += stepDt * 5;
    const spec = ENEMY_SPECS[e.type];
    const dx = s.px - e.x;
    const dy = s.py - e.y;
    const d = Math.hypot(dx, dy);
    if (d > 10.5 || !hasLineOfSight(s, e.x, e.y, s.px, s.py)) continue;

    // Move toward player if outside attack distance
    if (d > (spec.ranged ? 3.2 : 0.85)) {
      const mx = (dx / d) * spec.speed * stepDt;
      const my = (dy / d) * spec.speed * stepDt;
      if (!isSolidTile(tileAt(s, e.x + mx, e.y))) e.x += mx;
      if (!isSolidTile(tileAt(s, e.x, e.y + my))) e.y += my;
    }

    e.fireTimer -= stepDt;
    if (e.fireTimer <= 0 && d <= spec.range) {
      e.fireTimer = spec.fireCooldown;
      if (spec.ranged) {
        const aimX = d > 0 ? dx / d : Math.cos(e.phase);
        const aimY = d > 0 ? dy / d : Math.sin(e.phase);
        s.projectiles.push({
          x: e.x,
          y: e.y,
          vx: aimX * 4.4,
          vy: aimY * 4.4,
          damage: spec.damage,
          color: e.type === "caco" ? "#ff55dd" : "#ff8c2b",
        });
      } else {
        s.hp = Math.max(0, s.hp - spec.damage);
        s.hurtFlash = 0.85;
        events.push("hurt");
      }
    }
  }

  // Enemy fireballs
  for (let i = s.projectiles.length - 1; i >= 0; i--) {
    const pr = s.projectiles[i];
    pr.x += pr.vx * stepDt;
    pr.y += pr.vy * stepDt;
    if (isSolidTile(tileAt(s, pr.x, pr.y))) {
      s.projectiles.splice(i, 1);
      continue;
    }
    if (Math.hypot(pr.x - s.px, pr.y - s.py) < 0.42) {
      s.hp = Math.max(0, s.hp - pr.damage);
      s.hurtFlash = 0.85;
      s.projectiles.splice(i, 1);
      events.push("hurt");
    }
  }

  if (s.hp <= 0) {
    s.dead = true;
    s.message = "YOU DIED — PRESS R TO RESTART";
    s.messageTimer = 99;
    events.push("dead");
  }

  return events;
}
