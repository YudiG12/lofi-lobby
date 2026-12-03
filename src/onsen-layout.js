// Pure layout, thermal pool masks, bridge walkability, Ryokan bathhouse geometry,
// and 16 soak/tea seats for the outdoor mountain Onsen (Fontes Termais).
// Zero three.js imports so both Node unit tests and the scene builder read the exact same plan.

export const ONSEN_BOUNDS = {
  minX: -36.5,
  maxX: 35.5,
  minZ: -29.5,
  maxZ: 28.5,
};

// Arrival from the east road of Lofi Lobby, and the stone gate path back west
export const ONSEN_SPAWN = { x: -31, z: 1.5 };

export const ONSEN_POOLS = [
  // Main natural rock hot spring (Rotenburo) in the heart of the sanctuary (x ∈ [-16, 7])
  { id: "main-pool", x: -4.5, z: 6.5, rx: 11.5, rz: 8.4 },
  // Quieter bamboo & crimson maple cove pool east of the arched red bridge (x ∈ [18.6, 31.8])
  { id: "cove-pool", x: 25.2, z: 9.0, rx: 6.6, rz: 5.6 },
];

// Warm turquoise mountain stream flowing between the two thermal gardens
export const ONSEN_STREAM = { minX: 9.8, maxX: 14.2, minZ: -1.5, maxZ: 15.5 };

// Arched vermilion wooden footbridge (Taikobashi) crossing cleanly over the warm stream
export const ONSEN_BRIDGE = { minX: 8.6, maxX: 15.4, minZ: 5.8, maxZ: 9.8 };

// Open-front timber Ryokan / rental bathhouse (Casinha de Locação) overlooking the pools
export const ONSEN_RYOKAN = {
  minX: -15.5,
  maxX: 13.5,
  minZ: -26.0,
  maxZ: -12.5,
  deckY: 0.42,
};

// Message board (shares the town's wall, just like the Lago)
export const ONSEN_BOARD = { x: -22.0, z: -7.5 };

// Decorative vermilion Torii gate framing the west stone arrival path
export const ONSEN_TORII = { x: -26.5, z: 1.5, halfSpan: 3.1 };

// Water surface elevation for the thermal pools (used for head-only soak clipping & ripples)
export const ONSEN_WATER_Y = 0.1;

// Code-generated fallback trainers (GRID crop) sit higher in their sprite frame than pixel sheets,
// so lower their soak Y by this offset so both fallback & sheet trainers rest cleanly neck-deep.
export const ONSEN_FALLBACK_SOAK_DROP = 0.9;
export const onsenSeatY = (seat, isFallback = false) =>
  seat.soak && isFallback ? seat.y - ONSEN_FALLBACK_SOAK_DROP : seat.y;

// Glowing floor lanterns along the golden bamboo fence perimeter
export const ONSEN_FLOOR_LANTERNS = [
  { id: "floor-l1", x: -18, z: -28 },
  { id: "floor-l2", x: 22, z: -28 },
  { id: "floor-l3", x: 34.5, z: -10 },
  { id: "floor-l4", x: 34.5, z: 18 },
  { id: "floor-l5", x: 10, z: 27.5 },
  { id: "floor-l6", x: -16, z: 27.5 },
];

// Solid furniture, walls, rock waterfalls, lanterns, and trees (centered at x, z with width w, depth d)
export const ONSEN_SOLIDS = [
  // Ryokan back wall, west wall, east wall & two middle front timber columns
  { id: "ryokan-back", x: -1.0, z: -25.6, w: 29.4, d: 1.0 },
  { id: "ryokan-west", x: -15.2, z: -19.2, w: 0.9, d: 13.4 },
  { id: "ryokan-east", x: 13.2, z: -19.2, w: 0.9, d: 13.4 },
  { id: "ryokan-col-l", x: -3.5, z: -12.85, w: 0.7, d: 0.7 },
  { id: "ryokan-col-r", x: 4.8, z: -12.85, w: 0.7, d: 0.7 },
  // Rental & reception counter (towels, hinoki buckets, yukata shelves)
  { id: "ryokan-counter", x: -9.5, z: -20.4, w: 8.2, d: 2.2 },
  { id: "ryokan-shelf", x: -9.5, z: -24.2, w: 8.4, d: 1.4 },
  // Low chabudai tea tables in the open tatami lounge
  { id: "tea-table-1", x: 2.2, z: -17.6, w: 3.3, d: 2.0 },
  { id: "tea-table-2", x: 8.8, z: -17.6, w: 3.3, d: 2.0 },
  // Main pool north-west waterfall boulder mound (hugging the northwest pool edge)
  { id: "waterfall-rock", x: -13.9, z: -0.9, w: 3.6, d: 3.2 },
  // Torii gate side pillars (wide 6.2-unit passage right down the middle!)
  { id: "torii-n", x: -26.5, z: 1.5 - 3.1, w: 1.0, d: 1.0 },
  { id: "torii-s", x: -26.5, z: 1.5 + 3.1, w: 1.0, d: 1.0 },
  // Message board posts (matches src/board.js outer post span)
  { id: "onsen-board", x: ONSEN_BOARD.x, z: ONSEN_BOARD.z, w: 7.4, d: 1.0 },
  // Bridge north & south railings so players stay cleanly on the arched deck
  { id: "bridge-rail-n", x: 12.0, z: 5.5, w: 6.4, d: 0.45 },
  { id: "bridge-rail-s", x: 12.0, z: 10.1, w: 6.4, d: 0.45 },
  // Stone tōrō lanterns
  { id: "toro-1", x: -21.5, z: 6.2, w: 1.3, d: 1.3 },
  { id: "toro-2", x: -17.6, z: 15.2, w: 1.3, d: 1.3 },
  { id: "toro-3", x: 7.8, z: 17.2, w: 1.3, d: 1.3 },
  { id: "toro-4", x: 17.2, z: -2.0, w: 1.3, d: 1.3 },
  { id: "toro-5", x: 33.2, z: 2.2, w: 1.3, d: 1.3 },
  { id: "toro-6", x: -18.5, z: -12.5, w: 1.3, d: 1.3 },
  // Perimeter floor lanterns
  ...ONSEN_FLOOR_LANTERNS.map((l) => ({ id: l.id, x: l.x, z: l.z, w: 0.8, d: 0.8 })),
];

// Crimson Japanese maple trees (momiji) — placed around the garden perimeter & coves
export const ONSEN_MAPLES = [
  { x: -27.5, z: -15.5, scale: 1.15 },
  { x: -28.0, z: 16.5, scale: 1.1 },
  { x: -12.5, z: 23.0, scale: 1.05 },
  { x: 6.0, z: 23.5, scale: 1.2 },
  { x: 22.0, z: -15.0, scale: 1.25 },
  { x: 31.8, z: -5.5, scale: 1.1 },
  { x: 31.5, z: 21.5, scale: 1.15 },
  { x: 17.5, z: 22.5, scale: 0.95 },
];

// Green bamboo stalk clusters along the golden bamboo privacy fences
export const ONSEN_BAMBOO_CLUSTERS = [
  { x: -33.5, z: -23.0 },
  { x: -22.5, z: -25.5 },
  { x: 17.5, z: -24.5 },
  { x: 28.5, z: -23.5 },
  { x: 33.8, z: -14.0 },
  { x: 33.8, z: 14.5 },
  { x: 26.0, z: 25.2 },
  { x: -3.5, z: 25.5 },
  { x: -22.0, z: 24.8 },
  { x: -33.5, z: 11.5 },
];

// 16 seats (IDs 0..15 — matching SCENE_SEATS.onsen = 16 so they never collide with town rides 16..36):
// 0..7: Main Rotenburo Pool soak spots (submerged up to the neck — head & cap emerging above y = 0.10!)
// 8..11: Quiet Maple Cove Pool soak spots
// 12..15: Ryokan Tatami Tea Lounge floor cushions facing the pools
export const ONSEN_SEATS = [
  // Main Rotenburo thermal pool (8 soak spots — chin/neck at waterline y = 0.10, full head cleanly above & clear of rim rocks)
  { id: "main-nw", x: -9.6, y: -1.08, z: 1.1, dir: "down", soak: true },
  { id: "main-n1", x: -6.4, y: -1.08, z: 0.4, dir: "down", soak: true },
  { id: "main-n2", x: -1.8, y: -1.08, z: 0.4, dir: "down", soak: true },
  { id: "main-ne", x: 2.2, y: -1.08, z: 1.4, dir: "down", soak: true },
  { id: "main-w", x: -13.6, y: -1.08, z: 6.8, dir: "right", soak: true },
  { id: "main-sw", x: -10.6, y: -1.08, z: 12.2, dir: "up", soak: true },
  { id: "main-s1", x: -4.8, y: -1.08, z: 13.0, dir: "up", soak: true },
  { id: "main-se", x: 1.0, y: -1.08, z: 12.2, dir: "up", soak: true },
  // Maple Cove thermal pool (4 soak spots)
  { id: "cove-n", x: 25.2, y: -1.08, z: 5.5, dir: "down", soak: true },
  { id: "cove-e", x: 29.8, y: -1.08, z: 9.2, dir: "left", soak: true },
  { id: "cove-s1", x: 22.8, y: -1.08, z: 12.8, dir: "up", soak: true },
  { id: "cove-s2", x: 27.6, y: -1.08, z: 12.8, dir: "up", soak: true },
  // Ryokan open-front tatami tea lounge (4 cushion spots overlooking the pools)
  { id: "ryokan-t1-l", x: 1.1, y: 0.78, z: -19.8, dir: "down" },
  { id: "ryokan-t1-r", x: 3.3, y: 0.78, z: -19.8, dir: "down" },
  { id: "ryokan-t2-l", x: 7.7, y: 0.78, z: -19.8, dir: "down" },
  { id: "ryokan-t2-r", x: 9.9, y: 0.78, z: -19.8, dir: "down" },
];

export const ONSEN_SEAT_COUNT = ONSEN_SEATS.length;

const inRect = (x, z, r, pad = 0) =>
  x >= r.minX - pad && x <= r.maxX + pad && z >= r.minZ - pad && z <= r.maxZ + pad;

/** True when (x, z) is on the walkable arched red wooden footbridge deck. */
export function onOnsenBridge(x, z) {
  return inRect(x, z, ONSEN_BRIDGE);
}

/** Smooth arch elevation for the red footbridge and raised Ryokan wooden veranda. */
export function onsenGroundY(x, z) {
  if (inRect(x, z, ONSEN_BRIDGE)) {
    const u = (x - ONSEN_BRIDGE.minX) / (ONSEN_BRIDGE.maxX - ONSEN_BRIDGE.minX);
    return 0.25 + Math.sin(u * Math.PI) * 1.15;
  }
  if (inRect(x, z, ONSEN_RYOKAN)) {
    return ONSEN_RYOKAN.deckY;
  }
  return 0;
}

/** True when (x, z) falls inside either thermal pool or the connecting stream (excluding bridge deck). */
export function inOnsenWater(x, z, pad = 0) {
  if (inRect(x, z, ONSEN_BRIDGE)) return false;
  for (const p of ONSEN_POOLS) {
    const dx = (x - p.x) / (p.rx + pad);
    const dz = (z - p.z) / (p.rz + pad);
    if (dx * dx + dz * dz <= 1) return true;
  }
  if (inRect(x, z, ONSEN_STREAM, pad)) return true;
  return false;
}

/** True where a player/buddy of radius `rad` cannot walk inside the Onsen sanctuary. */
export function isOnsenBlocked(x, z, rad = 0.72) {
  // Keep west arrival corridor open into the exit portal box (minX down to -42, z in [-3.5, 6.5])
  const inExitCorridor = x < ONSEN_BOUNDS.minX + rad && x > -42 && z > -3.2 && z < 6.2;
  if (!inExitCorridor) {
    if (
      x - rad < ONSEN_BOUNDS.minX ||
      x + rad > ONSEN_BOUNDS.maxX ||
      z - rad < ONSEN_BOUNDS.minZ ||
      z + rad > ONSEN_BOUNDS.maxZ
    ) {
      return true;
    }
  }
  if (inOnsenWater(x, z, rad * 0.75)) return true;
  for (const o of ONSEN_SOLIDS) {
    if (Math.abs(x - o.x) < o.w / 2 + rad && Math.abs(z - o.z) < o.d / 2 + rad) return true;
  }
  for (const m of ONSEN_MAPLES) {
    if (Math.hypot(x - m.x, z - m.z) < 0.9 + rad) return true;
  }
  for (const b of ONSEN_BAMBOO_CLUSTERS) {
    if (Math.hypot(x - b.x, z - b.z) < 1.1 + rad) return true;
  }
  return false;
}
