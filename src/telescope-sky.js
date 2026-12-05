// Crisp pixel-art celestial renderer for the expanded 3600x1600 bounded Universe.
// Pre-bakes Bayer-dithered Milky Way, nebulas, macro optical illusions (Space Whale,
// Cosmic Hourglass, All-Seeing Black Hole Eye, Yggdrasil Tree of Life), and static planet
// sprites once, then renders crisp 60fps eyepiece AND full-universe overview/minimap views.

import {
  SKY_W,
  SKY_H,
  SECTOR_COLS,
  SECTOR_ROWS,
  VIEW_SIZE,
  SKY_PLANETS,
  CONSTELLATIONS,
  EASTER_EGGS,
  clampCam,
  dynamicObjectPos,
  entryCenter,
  edgeKey,
} from "./telescope-data.js";

// 4x4 ordered Bayer matrix for authentic pixel-art dithering
const BAYER4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function nebulaNoise(x, y) {
  const a = (x / SKY_W) * Math.PI * 2;
  const b = (y / SKY_H) * Math.PI * 2;
  const n1 = Math.sin(a * 2.4 + Math.cos(b * 2.1) * 1.4) * Math.cos(b * 1.7 + Math.sin(a * 3.1) * 0.85);
  const n2 = Math.sin(a * 6.2 - b * 3.6 + 1.1) * 0.5 + Math.cos(a * 8.4 + b * 4.8 - 0.7) * 0.5;
  const n3 = Math.sin(a * 14.5 + b * 11.2) * 0.35 + Math.cos(a * 17.1 - b * 9.3) * 0.35;
  return 0.5 + 0.28 * n1 + 0.14 * n2 + 0.08 * n3;
}

// ---- Hand-crafted Pixel-Art Bitmaps ----

const RAYQUAZA_SPRITE = [
  "............kk...kk.............",
  "...........klk..klk.............",
  "..........kggk.kggk.......krk...",
  ".........kgggk.kggk......krgk...",
  "........kggggkkkggk.....kgggk...",
  ".......kgggyygggggk....kggyk....",
  "......kgggygggygggk...kgggk.....",
  "......kggygggggggk...kgggk......",
  ".....kgglgygglyggk..kggyk.......",
  ".....kggkrrrrrkggk.kgggk........",
  "......kkrwrrrwrkggkgggk.........",
  ".......krrrrrrkggggggk..........",
  "....kk..kkkkkkggggyygk..........",
  "...kggk....kggggggyggk...kk.....",
  "..kgygk...kgggggggyggk..kggk....",
  ".kgggk...kggkrrrggggk..kgygk....",
  ".kggk...kggk.kkkggggk.kgggk.....",
  "kggyk..kggk....kggggkkgggk......",
  "kgggk..kgyk....kgggyggggk.......",
  "kgggk...kggk...kgggggggk........",
  ".kggyk...kggkkkgggggggk.........",
  "..kgggk...kggggggygggk..........",
  "...kgggk...kggggggggk...........",
  "....kgggykkggggggggk............",
  ".....kgggggggggggk..............",
  ".......kkkkkkkkkk...............",
];
const RAYQUAZA_PALETTE = {
  k: "#0a1c14",
  g: "#26a65b",
  l: "#73eb89",
  y: "#ffd84d",
  r: "#e83b4a",
  w: "#f4fff7",
};

const TARDIS_SPRITE = [
  "....w....",
  "...bbb...",
  "..bBBBb..",
  ".bwwwwwb.",
  ".bBbbbBb.",
  ".bBwwbBb.",
  ".bBbbbBb.",
  ".bBbbbBb.",
  ".bBbbbBb.",
  ".bBbbbBb.",
  ".bBbbbBb.",
  ".bbbbbbb.",
  "bbbbbbbbb",
];
const TARDIS_PALETTE = { b: "#173c8a", B: "#2962cc", w: "#e8f3ff" };

const ASTRONAUT_SPRITE = [
  "..wwww..",
  ".wwggww.",
  ".wwggww.",
  "..wwww..",
  "c.wwww.w",
  "cwwbbwww",
  "..wwww..",
  "..w..w..",
  "..w..w..",
  ".ww..ww.",
];
const ASTRONAUT_PALETTE = { w: "#eef4ff", g: "#ffbf47", b: "#7892b8", c: "#a3b8d9" };

const PROBE_SPRITE = [
  ".........kc..........",
  ".........kw..........",
  "......kkwwwwkk.......",
  ".....kwwccccwwk......",
  "kkkk..kkggggkk..kkkk.",
  "kBBBk.kgyyyygk.kBBBk.",
  "kbBbk.kgyccygk.kbBbk.",
  "kBBBk.kgyyyygk.kBBBk.",
  "kbBbk.kgYYYYgk.kbBbk.",
  "kBBBk.kgyyyygk.kBBBk.",
  "kkkk..kkggggkk..kkkk.",
  ".......ky..yk........",
  "......ky....yk.......",
  ".....kw......wk......",
];
const PROBE_PALETTE = {
  k: "#090d1a",
  b: "#1d54a3",
  B: "#4fa8ff",
  y: "#e8b43c",
  Y: "#ffda66",
  g: "#fff2a8",
  c: "#66f7ff",
  w: "#ffffff",
};

const NYAN_SPRITE = [
  "..........g.",
  "..pppppp.gg.",
  ".pprpprpggkg",
  ".pppppprgggg",
  ".prpppprggpg",
  "..pppppp.gg.",
  "..g..g..g...",
];
const NYAN_PALETTE = { p: "#ff8cc8", r: "#ff3d7f", g: "#b4bac7", k: "#14141f" };

// Classic 11x8 Space Invader alien
const INVADER_SPRITE = [
  "..g.....g..",
  "...g...g...",
  "..ggggggg..",
  ".ggkgggkg..",
  "ggggggggggg",
  "g.ggggggg.g",
  "g.g.....g.g",
  "...gg.gg...",
];
const INVADER_PALETTE = { g: "#7dff9b", k: "#0b141a" };

// Kirby riding the golden Warp Star (13x11)
const KIRBY_SPRITE = [
  "....ppp......",
  "...ppkpk.....",
  "...ppppp.....",
  "....rpp......",
  ".....y.......",
  "....yyy......",
  "yyyyYyyyyyy..",
  "..yyyyyyy....",
  "...yy.yy.....",
  "..yy...yy....",
  ".y.......y...",
];
const KIRBY_PALETTE = { p: "#ff99cc", r: "#e63973", k: "#1b1426", y: "#ffd94a", Y: "#fff7b3" };

// Mario Galaxy Luma (11x11)
const LUMA_SPRITE = [
  ".....y.....",
  "....yyy....",
  "...yyyyy...",
  "..yykykyy..",
  ".yyykykyyy.",
  "yyyyyyyyyyy",
  ".yyyyyyyyy.",
  "..yyyyyyy..",
  "..yyy.yyy..",
  ".yy.....yy.",
  "...........",
];
const LUMA_PALETTE = { y: "#fff39c", k: "#1c1833" };

// Portal Space Core (11x11)
const SPACE_CORE_SPRITE = [
  "...mmmmm...",
  "..mlllllm..",
  ".mlkkooolm.",
  ".mlkoyyokm.",
  "mmlkoyyokmm",
  "mmlkoyyokmm",
  ".mlkkooolm.",
  ".mllkklllm.",
  "..mlllllm..",
  "...mmmmm...",
];
const SPACE_CORE_PALETTE = { m: "#6c768a", l: "#c8d2e6", k: "#1a1e2b", o: "#d97b24", y: "#ffeb5c" };

// Russell's Porcelain Teapot (13x9)
const TEAPOT_SPRITE = [
  ".....ww......",
  "....bbbb.....",
  "w..bwwwwb.bb.",
  "ww.bwwwwb..b.",
  ".wwbwwwwbbb..",
  "..bbwwwwbb...",
  "...bwwwwb....",
  "....bbbb.....",
];
const TEAPOT_PALETTE = { w: "#eef4ff", b: "#7da8db" };

// Red Roadster in space (13x6)
const ROADSTER_SPRITE = [
  "......ww.....",
  "....c.ww.....",
  ".rrrrrrrrrr..",
  "rrrrrrrrrrrr.",
  ".kkrrrrrrkk..",
  "..k......k...",
];
const ROADSTER_PALETTE = { r: "#e82c3c", w: "#f4f8ff", c: "#88d8ff", k: "#222633" };

// Discworld Great A'Tuin Giant Turtle carrying miniature planets (28x16)
const TURTLE_SPRITE = [
  "............b...rr..........",
  "...........bbb.rrrr.........",
  "..........bbgbb.rr..cc......",
  "...........bbb.....cccc.....",
  ".......dddddddddddd.........",
  ".....ddggggggggggggdd.......",
  "....dggllggllggllggggd......",
  "...dggggggggggggggggggd.....",
  "..dggllggllggllggllggggd..gg",
  ".ddddddddddddddddddddddddgkg",
  "t..ggggggggggggggggggggggggg",
  "...gg..gg..........gg..gg...",
  "..gg....gg........gg....gg..",
  ".gg......gg......gg......gg.",
];
const TURTLE_PALETTE = {
  d: "#59432a",
  g: "#3b8a5b",
  l: "#6abf7e",
  k: "#101814",
  t: "#2f6e49",
  b: "#3f87e8",
  r: "#d95b43",
  c: "#a3e8ff",
};

function drawBitmap(ctx, rows, palette, cx, cy, scale = 1) {
  const h = rows.length;
  const w = rows[0].length;
  const ox = Math.round(cx - (w * scale) / 2);
  const oy = Math.round(cy - (h * scale) / 2);
  for (let y = 0; y < h; y++) {
    const row = rows[y];
    for (let x = 0; x < w; x++) {
      const col = palette[row[x]];
      if (!col) continue;
      ctx.fillStyle = col;
      ctx.fillRect(ox + x * scale, oy + y * scale, scale, scale);
    }
  }
}

function drawFourPointStar(ctx, x, y, radius, color, coreColor = "#ffffff") {
  const ix = Math.round(x);
  const iy = Math.round(y);
  const r = Math.max(2, Math.round(radius));
  ctx.fillStyle = color;
  ctx.fillRect(ix - r, iy, r * 2 + 1, 1);
  ctx.fillRect(ix, iy - r, 1, r * 2 + 1);
  const inner = Math.max(1, Math.floor(r * 0.45));
  ctx.fillRect(ix - inner, iy - 1, inner * 2 + 1, 3);
  ctx.fillRect(ix - 1, iy - inner, 3, inner * 2 + 1);
  if (r >= 6) {
    const d = Math.max(2, Math.floor(r * 0.35));
    for (let k = 1; k <= d; k++) {
      ctx.fillRect(ix + k, iy + k, 1, 1);
      ctx.fillRect(ix - k, iy - k, 1, 1);
      ctx.fillRect(ix + k, iy - k, 1, 1);
      ctx.fillRect(ix - k, iy + k, 1, 1);
    }
  }
  ctx.fillStyle = coreColor;
  ctx.fillRect(ix - 1, iy, 3, 1);
  ctx.fillRect(ix, iy - 1, 1, 3);
}

function drawPixelLine(ctx, x0, y0, x1, y1, color, dotted = false) {
  let ix0 = Math.round(x0);
  let iy0 = Math.round(y0);
  const ix1 = Math.round(x1);
  const iy1 = Math.round(y1);
  const dx = Math.abs(ix1 - ix0);
  const dy = Math.abs(iy1 - iy0);
  const sx = ix0 < ix1 ? 1 : -1;
  const sy = iy0 < iy1 ? 1 : -1;
  let err = dx - dy;
  let step = 0;
  ctx.fillStyle = color;
  while (true) {
    if (!dotted || step % 3 !== 2) ctx.fillRect(ix0, iy0, 1, 1);
    if (ix0 === ix1 && iy0 === iy1) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      ix0 += sx;
    }
    if (e2 < dx) {
      err += dx;
      iy0 += sy;
    }
    step += 1;
    if (step > 1200) break;
  }
}

// Helper for baking static pixel spheres (Moon, Saturn, Jupiter, Mars, Neptune, Death Star)
function drawPixelSphere(ctx, cx, cy, r, shadeFn) {
  const ix = Math.round(cx);
  const iy = Math.round(cy);
  const ir = Math.round(r);
  for (let dy = -ir; dy <= ir; dy++) {
    for (let dx = -ir; dx <= ir; dx++) {
      if (dx * dx + dy * dy > ir * ir) continue;
      const nx = dx / ir;
      const ny = dy / ir;
      const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
      const light = Math.max(0, Math.min(1, -nx * 0.52 - ny * 0.48 + nz * 0.72));
      const bayer = (BAYER4[(iy + dy) & 3][(ix + dx) & 3] + 0.5) / 16;
      const col = shadeFn(nx, ny, nz, light, bayer);
      if (!col) continue;
      ctx.fillStyle = col;
      ctx.fillRect(ix + dx, iy + dy, 1, 1);
    }
  }
}

function bakeStaticBodySprite(id, r) {
  const size = id === "saturn" ? 96 : r * 2 + 6;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  const cx = Math.floor(size / 2);
  const cy = Math.floor(size / 2);

  if (id === "moon") {
    drawPixelSphere(ctx, cx, cy, r, (nx, ny, _nz, light, bayer) => {
      const c1 = Math.hypot(nx + 0.28, ny + 0.18) < 0.24;
      const c2 = Math.hypot(nx - 0.25, ny - 0.22) < 0.18;
      const c3 = Math.hypot(nx + 0.05, ny - 0.36) < 0.12;
      const mare = Math.sin(nx * 5.2 + ny * 3.1) * Math.cos(ny * 4.5 - nx * 2.1) > 0.35;
      const v = light - (c1 || c2 || c3 ? 0.22 : 0) - (mare ? 0.14 : 0);
      if (v > 0.68 + bayer * 0.18) return "#f7f3e3";
      if (v > 0.45 + bayer * 0.2) return "#cfcbb8";
      if (v > 0.24 + bayer * 0.2) return "#8d8a7e";
      return "#464754";
    });
  } else if (id === "saturn") {
    const drawRings = (front) => {
      const tilt = -0.34;
      const cosT = Math.cos(tilt);
      const sinT = Math.sin(tilt);
      for (let ry = -14; ry <= 14; ry++) {
        for (let rx = -42; rx <= 42; rx++) {
          const dist = Math.hypot(rx / 40, ry / 12);
          if (dist < 0.56 || dist > 1.0) continue;
          if (front ? ry < 0 : ry >= 0) continue;
          if (dist > 0.78 && dist < 0.83) continue;
          const px = Math.round(cx + rx * cosT - ry * sinT);
          const py = Math.round(cy + rx * sinT + ry * cosT);
          ctx.fillStyle = dist > 0.84 ? "#d9b47a" : dist > 0.66 ? "#f3d8a3" : "#b38a57";
          ctx.fillRect(px, py, 1, 1);
        }
      }
    };
    drawRings(false);
    drawPixelSphere(ctx, cx, cy, r, (_nx, ny, _nz, light, bayer) => {
      const v = light + Math.sin(ny * 13) * 0.12;
      if (v > 0.72 + bayer * 0.16) return "#fce6b4";
      if (v > 0.48 + bayer * 0.18) return "#dfb06c";
      if (v > 0.24 + bayer * 0.18) return "#a87743";
      return "#543927";
    });
    drawRings(true);
  } else if (id === "jupiter") {
    drawPixelSphere(ctx, cx, cy, r, (nx, ny, _nz, light, bayer) => {
      const spot = ((nx - 0.18) / 0.26) ** 2 + ((ny - 0.24) / 0.14) ** 2 < 1;
      if (spot) return light > 0.38 ? "#e05b3c" : "#963424";
      const band = Math.sin(ny * 17 + Math.sin(nx * 5) * 0.35);
      const v = light + band * 0.14;
      if (band > 0.45 && v > 0.45 + bayer * 0.2) return "#f4e1c1";
      if (band < -0.35 && v > 0.3 + bayer * 0.2) return "#c76e42";
      if (v > 0.56 + bayer * 0.2) return "#e3ba86";
      if (v > 0.28 + bayer * 0.2) return "#996444";
      return "#4a3026";
    });
  } else if (id === "mars") {
    drawPixelSphere(ctx, cx, cy, r, (nx, ny, _nz, light, bayer) => {
      if (ny < -0.78 + Math.sin(nx * 6) * 0.05 && light > 0.22) return "#f2f6ff";
      const darkPatch = Math.sin(nx * 4.5 + 0.8) * Math.cos(ny * 4 - 0.5) > 0.35;
      const v = light - (darkPatch ? 0.18 : 0);
      if (v > 0.68 + bayer * 0.18) return "#f0865b";
      if (v > 0.42 + bayer * 0.2) return "#c75236";
      if (v > 0.22 + bayer * 0.18) return "#822d22";
      return "#3d1616";
    });
  } else if (id === "neptune") {
    drawPixelSphere(ctx, cx, cy, r, (nx, ny, _nz, light, bayer) => {
      if (Math.abs(ny + 0.18) < 0.09 && Math.abs(nx) < 0.55 && light > 0.35) return "#a8eaff";
      const v = light + Math.sin(ny * 12) * 0.08;
      if (v > 0.66 + bayer * 0.18) return "#64b2ff";
      if (v > 0.4 + bayer * 0.2) return "#306ee0";
      if (v > 0.2 + bayer * 0.18) return "#1b3d99";
      return "#0f1e52";
    });
  } else if (id === "death-star") {
    drawPixelSphere(ctx, cx, cy, r, (nx, ny, _nz, light, bayer) => {
      if (Math.abs(ny) < 0.1) return "#222630";
      const dish = Math.hypot(nx - 0.3, ny + 0.34);
      if (dish < 0.28) return dish < 0.1 ? "#1b1f29" : "#434957";
      if (light > 0.62 + bayer * 0.18) return "#aeb6c4";
      if (light > 0.36 + bayer * 0.2) return "#767e8c";
      return "#3c424f";
    });
  }
  return c;
}

/**
 * Signed test for the giant Space Whale silhouette sculpted into subtle stardust tone.
 */
function spaceWhaleDensity(dx, dy) {
  // Huge gentle whale swimming left-to-right (~220 x 96 px)
  // Main torso ellipse
  const body = (dx / 86) ** 2 + ((dy + Math.sin(dx * 0.025) * 8) / 34) ** 2;
  // Tapered tail peduncle extending left (-135..-60)
  const tailY = dy - 6 + (dx + 60) * 0.18;
  const tailBody = dx < -50 && dx > -128 && Math.abs(tailY) < Math.max(4, 24 * (1 - (-50 - dx) / 86));
  // Sweeping upper & lower tail flukes at x ~ -132
  const flukeTop = ((dx + 132) / 24) ** 2 + ((dy + 22) / 14) ** 2 < 1;
  const flukeBot = ((dx + 128) / 20) ** 2 + ((dy - 14) / 11) ** 2 < 1;
  // Graceful pectoral fin below body
  const fin = ((dx - 12) / 24) ** 2 + ((dy - 34) / 13) ** 2 < 1;
  // Tiny dorsal ridge
  const dorsal = ((dx + 22) / 16) ** 2 + ((dy + 34) / 10) ** 2 < 1;
  if (body < 1 || tailBody || flukeTop || flukeBot || fin || dorsal) {
    // Soft glowing belly highlight vs deep cosmic dorsal ridge
    return dy > 6 ? 1.35 : 0.95;
  }
  return 0;
}

// Backdrop is baked at 1800x800 (2 sky-units per crisp retro pixel, 4x faster & 4x less RAM)
// using a 450x200 coarse trig noise grid (64x fewer trig calls!) and incrementally pre-warmed
// during browser idle slices so opening the telescope is completely instantaneous.
const BAKE_SCALE = 2;
const BAKE_W = SKY_W / BAKE_SCALE; // 1800
const BAKE_H = SKY_H / BAKE_SCALE; // 800
const NOISE_W = BAKE_W / 4; // 450
const NOISE_H = BAKE_H / 4; // 200
const OVERVIEW_W = 900;
const OVERVIEW_H = 400;

function createBackdropBaker() {
  const canvas = document.createElement("canvas");
  canvas.width = BAKE_W;
  canvas.height = BAKE_H;
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(BAKE_W, BAKE_H);
  const data = img.data;

  const whale = EASTER_EGGS.find((e) => e.id === "space-whale");
  const hourglass = EASTER_EGGS.find((e) => e.id === "cosmic-hourglass");
  const eye = EASTER_EGGS.find((e) => e.id === "all-seeing-eye");
  const tree = EASTER_EGGS.find((e) => e.id === "yggdrasil");

  const wx = whale?.x ?? 890, wy = whale?.y ?? 620;
  const hx = hourglass?.x ?? 2690, hy = hourglass?.y ?? 1010;
  const ex = eye?.x ?? 2860, ey = eye?.y ?? 1340;
  const tx = tree?.x ?? 2840, ty = tree?.y ?? 610;

  let noiseReady = false;
  let nGrid = null;
  let nWarmGrid = null;
  let nTealGrid = null;
  let bandCenters = null;
  let nextRow = 0;
  let finished = false;
  let overviewCanvas = null;

  function initGrids() {
    if (noiseReady) return;
    noiseReady = true;
    const total = NOISE_W * NOISE_H;
    nGrid = new Float32Array(total);
    nWarmGrid = new Float32Array(total);
    nTealGrid = new Float32Array(total);
    for (let gy = 0; gy < NOISE_H; gy++) {
      const sy = gy * 4 * BAKE_SCALE;
      const rowOff = gy * NOISE_W;
      for (let gx = 0; gx < NOISE_W; gx++) {
        const sx = gx * 4 * BAKE_SCALE;
        nGrid[rowOff + gx] = nebulaNoise(sx, sy);
        nWarmGrid[rowOff + gx] = nebulaNoise(sx + 910, sy * 1.15 + 220);
        nTealGrid[rowOff + gx] = nebulaNoise(sx + 2120, sy * 0.9 + 410);
      }
    }
    bandCenters = new Float32Array(BAKE_W);
    for (let bx = 0; bx < BAKE_W; bx++) {
      const a = (bx / BAKE_W) * Math.PI * 2;
      bandCenters[bx] = SKY_H * 0.5 + Math.sin(a - 0.5) * 280 + Math.cos(a * 2 + 0.8) * 85;
    }
  }

  function stepRows(maxRows) {
    if (finished) return true;
    initGrids();
    const endRow = Math.min(BAKE_H, nextRow + maxRows);

    for (let by = nextRow; by < endRow; by++) {
      const y = by * BAKE_SCALE;
      const bayerRow = BAYER4[by & 3];
      const fy = by * 0.25;
      const gy0 = fy | 0;
      const gy1 = gy0 + 1 < NOISE_H ? gy0 + 1 : gy0;
      const tyFrac = fy - gy0;
      const tyInv = 1 - tyFrac;
      const r0 = gy0 * NOISE_W;
      const r1 = gy1 * NOISE_W;

      for (let bx = 0; bx < BAKE_W; bx++) {
        const x = bx * BAKE_SCALE;
        const bandDist = Math.abs(y - bandCenters[bx]) / 360;
        const band = bandDist < 1 ? 1 - bandDist * bandDist : 0;

        // Bilinear sample from 450x200 precomputed noise grids (zero trig in inner loop!)
        const fx = bx * 0.25;
        const gx0 = fx | 0;
        const gx1 = gx0 + 1 < NOISE_W ? gx0 + 1 : gx0;
        const txFrac = fx - gx0;
        const txInv = 1 - txFrac;
        const w00 = txInv * tyInv;
        const w10 = txFrac * tyInv;
        const w01 = txInv * tyFrac;
        const w11 = txFrac * tyFrac;

        const i00 = r0 + gx0, i10 = r0 + gx1, i01 = r1 + gx0, i11 = r1 + gx1;
        const n = nGrid[i00] * w00 + nGrid[i10] * w10 + nGrid[i01] * w01 + nGrid[i11] * w11;
        const nWarm = nWarmGrid[i00] * w00 + nWarmGrid[i10] * w10 + nWarmGrid[i01] * w01 + nWarmGrid[i11] * w11;
        const nTeal = nTealGrid[i00] * w00 + nTealGrid[i10] * w10 + nTealGrid[i01] * w01 + nTealGrid[i11] * w11;

        const bayer = (bayerRow[bx & 3] + 0.5) / 16;

        let r = 4;
        let g = 4;
        let b = 13;

        const indigo = band * 0.65 + (n - 0.42) * 0.95;
        if (indigo > 0.34 + bayer * 0.44) {
          r += 16; g += 16; b += 48;
        }
        const violet = band * 0.72 + (n - 0.5) * 1.25;
        if (violet > 0.52 + bayer * 0.38) {
          r += 34; g += 15; b += 68;
        }
        if (violet > 0.78 + bayer * 0.25) {
          r += 36; g += 28; b += 64;
        }
        const warm = band * 0.78 + (nWarm - 0.54) * 1.32;
        if (warm > 0.62 + bayer * 0.36) {
          r += 66; g += 26; b += 34;
        }
        if (warm > 0.85 + bayer * 0.22) {
          r += 58; g += 40; b += 18;
        }
        const teal = (nTeal - 0.6) * 1.65;
        if (teal > 0.28 + bayer * 0.4) {
          r += 6; g += 46; b += 46;
        }

        // 1. MACRO ILLUSION: Giant Space Whale sculpted purely via subtle stardust tone
        const wdx = x - wx;
        const wdy = y - wy;
        if (wdx > -165 && wdx < 165 && wdy > -62 && wdy < 62) {
          const dens = spaceWhaleDensity(wdx, wdy);
          if (dens > 0 && bayer < 0.72) {
            r += (14 * dens) | 0;
            g += (38 * dens) | 0;
            b += (68 * dens) | 0;
          }
        }

        // 2. MACRO ILLUSION: Cosmic Hourglass (two opposing organic triangular nebulas)
        const hdx = x - hx;
        const hdy = y - hy;
        if (hdx > -96 && hdx < 96 && hdy > -98 && hdy < 98) {
          const wisp = (n - 0.5) * 26;
          const halfWidth = Math.max(5, Math.abs(hdy) * 0.82 + wisp);
          if (Math.abs(hdx) <= halfWidth) {
            const edge = (1 - Math.abs(hdx) / halfWidth) * (1 - Math.abs(hdy) / 112);
            if (edge > bayer * 0.68) {
              if (hdy < 0) { r += 82; g += 34; b += 98; }
              else { r += 96; g += 60; b += 30; }
            }
          }
        }

        // 3. MACRO ILLUSION: All-Seeing Black Hole Eye
        const edx = x - ex;
        const edy = y - ey;
        if (edx > -92 && edx < 92 && edy > -54 && edy < 54) {
          const almond = (edx * edx) / (82 * 82) + (edy * edy) / (36 * 36);
          const iris = Math.hypot(edx, edy);
          if (almond > 0.78 && almond < 1.12 && bayer < 0.76) {
            r += 74; g += 36; b += 108;
          } else if (almond <= 0.78) {
            if (iris < 12) { r = 2; g = 2; b = 6; }
            else if (iris < 16) { r = 255; g = 212; b = 112; }
            else if (iris < 28 && bayer < 0.88) { r += 120; g += 62; b += 34; }
            else if (bayer < 0.62) { r += 34; g += 22; b += 66; }
          }
        }

        // 4. MACRO ILLUSION: Yggdrasil Nebula backdrop
        const tdx = x - tx;
        const tdy = y - ty;
        if (tdx > -96 && tdx < 96 && tdy > -96 && tdy < 96) {
          const crown = Math.hypot(tdx, tdy + 22) / 80;
          if (crown < 1 && 1 - crown > bayer * 0.75) {
            r += 16; g += 54; b += 58;
          }
        }

        // Keep top-left corner pitch-dark around the "Dead Pixel" easter egg
        if (x < 185 && y < 185) {
          const fade = Math.max(0, Math.min(1, (Math.hypot(x - 115, y - 115) - 24) / 70));
          r = (r * fade) | 0;
          g = (g * fade) | 0;
          b = (b * fade + 4 * (1 - fade)) | 0;
        }

        const idx = (by * BAKE_W + bx) * 4;
        data[idx] = r > 255 ? 255 : r;
        data[idx + 1] = g > 255 ? 255 : g;
        data[idx + 2] = b > 255 ? 255 : b;
        data[idx + 3] = 255;
      }
    }

    nextRow = endRow;
    if (nextRow < BAKE_H) return false;

    // Finalize: commit pixel buffer + crisp stars, Yggdrasil bolts, hero 4-point stars, micro galaxies
    ctx.putImageData(img, 0, 0);

    const btx = tx / BAKE_SCALE;
    const bty = ty / BAKE_SCALE;
    const drawBolt = (x0, y0, x1, y1, color, glow) => {
      const mx = (x0 + x1) / 2 + (y1 - y0) * 0.14;
      const my = (y0 + y1) / 2 - (x1 - x0) * 0.1;
      drawPixelLine(ctx, x0, y0, mx, my, glow, false);
      drawPixelLine(ctx, mx, my, x1, y1, color, false);
    };
    drawPixelLine(ctx, btx - 1, bty + 17, btx - 1, bty - 7, "#74f2ff", false);
    drawPixelLine(ctx, btx, bty + 18, btx, bty - 8, "#fff5b8", false);
    drawPixelLine(ctx, btx + 1, bty + 17, btx + 1, bty - 7, "#74f2ff", false);
    const branches = [
      [btx, bty - 6, btx - 23, bty - 26],
      [btx, bty - 7, btx - 11, bty - 33],
      [btx, bty - 8, btx + 2, bty - 37],
      [btx, bty - 7, btx + 14, bty - 32],
      [btx, bty - 5, btx + 26, bty - 23],
      [btx - 12, bty - 17, btx - 29, bty - 14],
      [btx + 12, bty - 16, btx + 30, bty - 12],
      [btx, bty + 17, btx - 18, bty + 32],
      [btx, bty + 18, btx - 6, bty + 35],
      [btx, bty + 18, btx + 8, bty + 34],
      [btx, bty + 17, btx + 20, bty + 30],
    ];
    for (const [x0, y0, x1, y1] of branches) drawBolt(x0, y0, x1, y1, "#a6f6ff", "#ffe58a");

    const rng = mulberry32(20261202);
    const starColors = [
      "#ffffff", "#e2f1ff", "#b8dcff", "#88e6ff",
      "#ffe8b3", "#ffbd73", "#ff9ec6", "#c6a8ff",
    ];
    for (let i = 0; i < 4200; i++) {
      const bx = Math.floor(rng() * BAKE_W);
      let by;
      if (rng() < 0.56) {
        const center = bandCenters[bx] / BAKE_SCALE;
        by = Math.floor(center + (rng() + rng() - 1) * 195);
      } else {
        by = Math.floor(rng() * BAKE_H);
      }
      if (by < 0 || by >= BAKE_H) continue;
      if (Math.hypot(bx - 57.5, by - 57.5) < 22) continue;
      ctx.fillStyle = starColors[Math.floor(rng() * starColors.length)];
      ctx.globalAlpha = 0.35 + rng() * 0.65;
      ctx.fillRect(bx, by, 1, 1);
    }

    ctx.globalAlpha = 1;
    for (let i = 0; i < 360; i++) {
      const bx = Math.floor(15 + rng() * (BAKE_W - 30));
      const by = Math.floor(15 + rng() * (BAKE_H - 30));
      if (Math.hypot(bx - 57.5, by - 57.5) < 28) continue;
      const c = starColors[Math.floor(rng() * starColors.length)];
      if (rng() < 0.5) drawFourPointStar(ctx, bx, by, 2 + Math.floor(rng() * 2), c);
      else {
        ctx.fillStyle = c;
        ctx.fillRect(bx, by, 2, 2);
      }
    }

    const inv = EASTER_EGGS.find((e) => e.id === "space-invader");
    if (inv) {
      for (let i = 0; i < 36; i++) {
        const ang = rng() * Math.PI * 2;
        const dist = 5 + rng() * 22;
        ctx.fillStyle = i % 3 === 0 ? "#8fffb4" : "#d8f0ff";
        ctx.fillRect(Math.round(inv.x / BAKE_SCALE + Math.cos(ang) * dist), Math.round(inv.y / BAKE_SCALE + Math.sin(ang) * dist), 1, 1);
      }
    }

    const heroPalette = ["#8ce9ff", "#9b9eff", "#ffd07a", "#ff87b2", "#a0ffdf", "#ffffff"];
    for (let i = 0; i < 64; i++) {
      const bx = Math.floor(25 + rng() * (BAKE_W - 50));
      const by = Math.floor(25 + rng() * (BAKE_H - 50));
      if (Math.hypot(bx - 57.5, by - 57.5) < 42) continue;
      const radius = 3 + Math.floor(rng() * 5);
      const col = heroPalette[i % heroPalette.length];
      ctx.fillStyle = col;
      ctx.globalAlpha = 0.22;
      ctx.fillRect(bx - 2, by - 2, 5, 5);
      ctx.globalAlpha = 1;
      drawFourPointStar(ctx, bx, by, radius, col, "#ffffff");
    }

    for (let i = 0; i < 16; i++) {
      const gx = Math.floor(40 + rng() * (BAKE_W - 80));
      const gy = Math.floor(40 + rng() * (BAKE_H - 80));
      if (Math.hypot(gx - 57.5, gy - 57.5) < 48) continue;
      const col = i % 3 === 0 ? "#6effb8" : i % 3 === 1 ? "#a78bfa" : "#ffb58a";
      const tilt = (rng() - 0.5) * 1.4;
      for (let k = -6; k <= 6; k++) {
        const px = Math.round(gx + k * Math.cos(tilt));
        const py = Math.round(gy + k * Math.sin(tilt) * 0.55);
        ctx.fillStyle = Math.abs(k) < 2 ? "#ffffff" : col;
        ctx.globalAlpha = Math.max(0.28, 1 - Math.abs(k) / 7);
        ctx.fillRect(px, py, Math.abs(k) < 2 ? 2 : 1, Math.abs(k) < 2 ? 2 : 1);
      }
    }
    ctx.globalAlpha = 1;

    // Pre-bake cached 900x400 smooth overview backdrop once (zero 60fps downscale cost!)
    overviewCanvas = document.createElement("canvas");
    overviewCanvas.width = OVERVIEW_W;
    overviewCanvas.height = OVERVIEW_H;
    const octx = overviewCanvas.getContext("2d");
    octx.imageSmoothingEnabled = true;
    octx.drawImage(canvas, 0, 0, BAKE_W, BAKE_H, 0, 0, OVERVIEW_W, OVERVIEW_H);

    // Release temporary Float32Arrays
    nGrid = nWarmGrid = nTealGrid = bandCenters = null;
    finished = true;
    return true;
  }

  return {
    stepRows,
    finishAll() {
      if (!finished) stepRows(BAKE_H);
      return { backdrop: canvas, overviewBackdrop: overviewCanvas };
    },
    isDone: () => finished,
    result: () => ({ backdrop: canvas, overviewBackdrop: overviewCanvas }),
  };
}

function drawMeteor(ctx, x, y, vx, vy, len, alpha) {
  const speed = Math.hypot(vx, vy) || 1;
  const ux = -vx / speed;
  const uy = -vy / speed;
  const steps = Math.max(8, Math.round(len));
  for (let i = steps; i >= 0; i--) {
    const frac = i / steps;
    const px = Math.round(x + ux * i);
    const py = Math.round(y + uy * i);
    let col;
    if (frac < 0.14) col = "#fffbe0";
    else if (frac < 0.28) col = "#ffba42";
    else if (frac < 0.44) col = "#d956b8";
    else if (frac < 0.72) col = "#5ae8ff";
    else col = "#2a5ce0";
    const thick = frac < 0.16 ? 3 : frac < 0.36 ? 2 : 1;
    ctx.globalAlpha = alpha * (1 - frac * 0.85);
    ctx.fillStyle = col;
    ctx.fillRect(px - Math.floor(thick / 2), py - Math.floor(thick / 2), thick, thick);
  }
  ctx.globalAlpha = 1;
}

/**
 * Creates the expanded pixel-art sky renderer (eyepiece + full-universe overview + minimap).
 */
export function createSkyRenderer() {
  let baker = null;
  let backdrop = null;
  let overviewBackdrop = null;
  let bodySprites = null;
  let prewarmStarted = false;

  const buffer = document.createElement("canvas");
  buffer.width = VIEW_SIZE;
  buffer.height = VIEW_SIZE;
  const bctx = buffer.getContext("2d");
  bctx.imageSmoothingEnabled = false;

  const meteors = [];
  const sparkles = [];
  let nextMeteorAt = 1.4;
  let nextShowerAt = 13;

  function ensureSprites() {
    if (!bodySprites) {
      bodySprites = {
        moon: bakeStaticBodySprite("moon", 26),
        saturn: bakeStaticBodySprite("saturn", 20),
        jupiter: bakeStaticBodySprite("jupiter", 25),
        mars: bakeStaticBodySprite("mars", 16),
        neptune: bakeStaticBodySprite("neptune", 17),
        "death-star": bakeStaticBodySprite("death-star", 10),
      };
    }
  }

  function ensureBaked() {
    if (!backdrop) {
      if (!baker) baker = createBackdropBaker();
      const out = baker.finishAll();
      backdrop = out.backdrop;
      overviewBackdrop = out.overviewBackdrop;
    }
    ensureSprites();
  }

  /**
   * Incrementally pre-bake the pixel-art galaxy & planet sprites in tiny ~2ms idle slices
   * after page load so opening the telescope is completely instantaneous (0ms hitch!).
   */
  function prewarm() {
    if (prewarmStarted || backdrop) return;
    prewarmStarted = true;
    const schedule =
      typeof requestIdleCallback === "function"
        ? (fn) => requestIdleCallback(fn, { timeout: 120 })
        : (fn) => setTimeout(fn, 24);

    const tick = () => {
      if (backdrop) return;
      if (!baker) baker = createBackdropBaker();
      const done = baker.stepRows(64);
      if (done) {
        const out = baker.result();
        backdrop = out.backdrop;
        overviewBackdrop = out.overviewBackdrop;
        schedule(() => ensureSprites());
      } else {
        schedule(tick);
      }
    };
    setTimeout(() => schedule(tick), 900);
  }

  function spawnMeteor(camX, camY, zoom, spread = 1) {
    const half = VIEW_SIZE / (2 * Math.max(0.5, zoom));
    const startX = Math.max(40, Math.min(SKY_W - 40, camX + (Math.random() - 0.5) * half * 1.9 * spread - half * 0.4));
    const startY = Math.max(40, Math.min(SKY_H - 40, camY - half * 0.8 + (Math.random() - 0.3) * half * 0.9));
    const speed = 150 + Math.random() * 90;
    const angle = 0.52 + (Math.random() - 0.5) * 0.24;
    meteors.push({
      x: startX,
      y: startY,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      len: 28 + Math.random() * 24,
      age: 0,
      life: 1.4 + Math.random() * 0.85,
      wished: false,
    });
  }

  function addSparkles(skyX, skyY, color = "#ffe47a", count = 16) {
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.3;
      const spd = 18 + Math.random() * 36;
      sparkles.push({
        x: skyX,
        y: skyY,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        age: 0,
        life: 0.65 + Math.random() * 0.45,
        color: i % 3 === 0 ? "#ffffff" : color,
      });
    }
  }

  function skyToScreen(sx, sy, camX, camY, zoom) {
    return {
      x: VIEW_SIZE / 2 + (sx - camX) * zoom,
      y: VIEW_SIZE / 2 + (sy - camY) * zoom,
    };
  }

  function screenToSky(px, py, camX, camY, zoom) {
    return {
      x: camX + (px - VIEW_SIZE / 2) / zoom,
      y: camY + (py - VIEW_SIZE / 2) / zoom,
    };
  }

  function hitMeteor(skyX, skyY, zoom) {
    const tol = 24 / Math.sqrt(Math.max(0.5, zoom));
    for (const m of meteors) {
      if (m.wished) continue;
      if (Math.hypot(skyX - m.x, skyY - m.y) <= tol) {
        m.wished = true;
        addSparkles(m.x, m.y, "#ffe875", 22);
        return true;
      }
    }
    return false;
  }

  function step(dt, camX, camY, zoom) {
    nextMeteorAt -= dt;
    if (nextMeteorAt <= 0) {
      spawnMeteor(camX, camY, zoom, 1);
      nextMeteorAt = 2.4 + Math.random() * 3.0;
    }
    nextShowerAt -= dt;
    if (nextShowerAt <= 0) {
      const burst = 3 + Math.floor(Math.random() * 3);
      for (let i = 0; i < burst; i++) spawnMeteor(camX, camY, zoom, 1.3);
      nextShowerAt = 18 + Math.random() * 14;
    }

    for (let i = meteors.length - 1; i >= 0; i--) {
      const m = meteors[i];
      m.age += dt;
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      if (m.age >= m.life || m.x < -80 || m.x > SKY_W + 80 || m.y > SKY_H + 80) meteors.splice(i, 1);
    }

    for (let i = sparkles.length - 1; i >= 0; i--) {
      const sp = sparkles[i];
      sp.age += dt;
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.vx *= 0.94;
      sp.vy *= 0.94;
      if (sp.age >= sp.life) sparkles.splice(i, 1);
    }
  }

  function drawPlanet(ctx, p, sx, sy, t, drawScale) {
    ctx.save();
    ctx.translate(Math.round(sx), Math.round(sy));
    if (drawScale !== 1) ctx.scale(drawScale, drawScale);
    const sp = bodySprites[p.id];
    if (sp) {
      ctx.drawImage(sp, -Math.floor(sp.width / 2), -Math.floor(sp.height / 2));
      if (p.id === "jupiter") {
        for (let m = 0; m < 3; m++) {
          const ang = t * (0.42 - m * 0.1) + m * 2.2;
          const mx = Math.round(Math.cos(ang) * (p.radius + 8 + m * 5));
          const my = Math.round(Math.sin(ang) * (5 + m * 2));
          ctx.fillStyle = m === 0 ? "#fff2b3" : "#dce8ff";
          ctx.fillRect(mx, my, 2, 2);
        }
      }
    } else if (p.id === "emerald-galaxy") {
      const baseTilt = -0.45;
      const spin = t * 0.22;
      for (let arm = 0; arm < 2; arm++) {
        for (let k = 0; k < 44; k++) {
          const frac = k / 44;
          const dist = 2 + frac * 26;
          const theta = arm * Math.PI + frac * 3.1 + spin;
          const lx = Math.cos(theta) * dist;
          const ly = Math.sin(theta) * dist * 0.44;
          const px = Math.round(lx * Math.cos(baseTilt) - ly * Math.sin(baseTilt));
          const py = Math.round(lx * Math.sin(baseTilt) + ly * Math.cos(baseTilt));
          ctx.fillStyle = frac < 0.22 ? "#eafff3" : frac < 0.55 ? "#5cf2a2" : "#1d8c5e";
          ctx.fillRect(px, py, frac < 0.35 ? 2 : 1, frac < 0.35 ? 2 : 1);
        }
      }
      drawFourPointStar(ctx, 0, 0, 5, "#74ffb8", "#ffffff");
    }
    ctx.restore();
  }

  function drawEasterEgg(ctx, obj, sx, sy, t, drawScale) {
    ctx.save();
    ctx.translate(Math.round(sx), Math.round(sy));
    if (drawScale !== 1 && obj.id !== "dead-pixel") ctx.scale(drawScale, drawScale);

    switch (obj.id) {
      case "rayquaza": {
        const bob = Math.sin(t * 2.1) * 2;
        drawBitmap(ctx, RAYQUAZA_SPRITE, RAYQUAZA_PALETTE, 0, bob, 1);
        for (let i = 0; i < 4; i++) {
          const a = t * 1.4 + i * 1.57;
          ctx.fillStyle = i % 2 === 0 ? "#85ffad" : "#ffe266";
          ctx.fillRect(Math.round(Math.cos(a) * 18), Math.round(bob + Math.sin(a) * 14), 1, 1);
        }
        break;
      }
      case "ganeko-beacon": {
        drawBitmap(ctx, PROBE_SPRITE, PROBE_PALETTE, 0, 0, 1);
        // Double expanding cyan-gold telemetry arcs so the probe stands out clearly in Sector B3!
        for (let wave = 0; wave < 2; wave++) {
          const pulse = (t * 0.85 + wave * 0.5) % 1;
          ctx.strokeStyle = `rgba(102, 247, 255, ${(1 - pulse) * 0.9})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(0, -7, Math.round(7 + pulse * 18), -Math.PI * 0.88, -Math.PI * 0.12);
          ctx.stroke();
        }
        // Bright alternating golden/cyan beacon LED on top antenna
        ctx.fillStyle = Math.floor(t * 3.5) % 2 === 0 ? "#66f7ff" : "#ffe67a";
        ctx.fillRect(-1, -8, 3, 3);
        // Subtle tiny floating pixel tag "YT" / "DEV" glint below antenna
        ctx.fillStyle = "rgba(255, 232, 138, 0.72)";
        ctx.fillRect(-4, 10, 9, 1);
        break;
      }
      case "tardis": {
        ctx.globalAlpha = 0.72 + 0.28 * Math.sin(t * 2.4);
        drawBitmap(ctx, TARDIS_SPRITE, TARDIS_PALETTE, 0, 0, 1);
        if (Math.sin(t * 5) > 0.1) {
          ctx.fillStyle = "#fff9cc";
          ctx.fillRect(0, -7, 1, 1);
        }
        break;
      }
      case "death-star": {
        const sp = bodySprites["death-star"];
        if (sp) ctx.drawImage(sp, -Math.floor(sp.width / 2), -Math.floor(sp.height / 2));
        break;
      }
      case "nyan-cat": {
        const rainbow = ["#ff3b47", "#ff9933", "#ffe44d", "#4ae868", "#47a8ff", "#9b66ff"];
        const dir = Math.cos(t * 0.16) >= 0 ? -1 : 1;
        for (let step = 1; step <= 26; step++) {
          const wave = Math.round(Math.sin(t * 9 + step * 0.55) * 1.1);
          const rx = Math.round(dir * (4 + step));
          ctx.globalAlpha = Math.max(0.25, 1 - step / 28);
          for (let c = 0; c < rainbow.length; c++) {
            ctx.fillStyle = rainbow[c];
            ctx.fillRect(rx, Math.round(-3 + c + wave), 1, 1);
          }
        }
        ctx.globalAlpha = 1;
        drawBitmap(ctx, NYAN_SPRITE, NYAN_PALETTE, 0, 0, 1);
        break;
      }
      case "astronaut": {
        drawBitmap(ctx, ASTRONAUT_SPRITE, ASTRONAUT_PALETTE, 0, 0, 1);
        ctx.fillStyle = "rgba(220, 232, 255, 0.55)";
        for (let k = 1; k <= 6; k++) ctx.fillRect(-4 - k, Math.round(Math.sin(t * 2 + k * 0.8) * 2), 1, 1);
        break;
      }
      case "ufo": {
        ctx.fillStyle = `rgba(92, 255, 180, ${0.22 + 0.1 * Math.sin(t * 6)})`;
        for (let row = 2; row <= 15; row++) {
          const half = Math.floor(row * 0.45) + 1;
          ctx.fillRect(-half, row, half * 2 + 1, 1);
        }
        const rockY = 14 + Math.round(Math.sin(t * 2.6) * 1.5);
        ctx.fillStyle = "#8a8279";
        ctx.fillRect(-2, rockY, 5, 4);
        ctx.fillStyle = "#5c554e";
        ctx.fillRect(-1, rockY + 2, 3, 2);
        ctx.fillStyle = "#9ef5ff";
        ctx.fillRect(-2, -3, 5, 2);
        ctx.fillStyle = "#cfd8e6";
        ctx.fillRect(-5, -1, 11, 2);
        ctx.fillStyle = "#6c768a";
        ctx.fillRect(-4, 1, 9, 1);
        const blink = Math.floor(t * 5) % 3;
        ctx.fillStyle = blink === 0 ? "#ff6b8b" : "#5ef2ff";
        ctx.fillRect(-3, 0, 1, 1);
        ctx.fillStyle = blink === 1 ? "#ffe45e" : "#5ef2ff";
        ctx.fillRect(0, 0, 1, 1);
        ctx.fillStyle = blink === 2 ? "#70ff99" : "#ff6b8b";
        ctx.fillRect(3, 0, 1, 1);
        break;
      }
      case "wormhole": {
        const cols = ["#00fff7", "#ff2bd6", "#ffe600", "#11041a"];
        for (let k = 0; k < 28; k++) {
          const frac = k / 28;
          const ang = frac * Math.PI * 5 - t * 3.2;
          const rad = 1 + frac * 8.5;
          ctx.fillStyle = cols[k % cols.length];
          ctx.fillRect(Math.round(Math.cos(ang) * rad), Math.round(Math.sin(ang) * rad), 1, 1);
        }
        ctx.fillStyle = "#04020a";
        ctx.fillRect(-1, -1, 3, 3);
        break;
      }
      case "space-invader": {
        const stepX = Math.floor(t * 2) % 2 === 0 ? 0 : 1;
        drawBitmap(ctx, INVADER_SPRITE, INVADER_PALETTE, stepX, 0, 1);
        break;
      }
      case "asteroids-ship": {
        // White triangular vector ship on left aiming right at a pixel meteor
        drawPixelLine(ctx, -14, -4, -5, 0, "#ffffff");
        drawPixelLine(ctx, -14, 4, -5, 0, "#ffffff");
        drawPixelLine(ctx, -12, -3, -12, 3, "#cce8ff");
        // Single glowing white pixel laser bolt shooting toward the meteor!
        const boltX = -3 + Math.round(((t * 18) % 16));
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(boltX, 0, 2, 1);
        // Tumbling jagged meteor on right
        ctx.fillStyle = "#9aa0b0";
        ctx.fillRect(13, -4, 7, 7);
        ctx.fillStyle = "#626878";
        ctx.fillRect(14, -2, 5, 4);
        ctx.fillStyle = "#c8cfde";
        ctx.fillRect(14, -4, 3, 2);
        break;
      }
      case "luma-starbit": {
        drawBitmap(ctx, LUMA_SPRITE, LUMA_PALETTE, 0, Math.round(Math.sin(t * 3) * 1.5), 1);
        // Colorful sparkling Mario Galaxy Star Bits orbiting nearby
        const bits = [[-13, -7, "#64e8ff"], [12, -5, "#ff7ac8"], [-10, 9, "#7eff8c"], [13, 8, "#ffd452"]];
        for (let i = 0; i < bits.length; i++) {
          const [bx, by, col] = bits[i];
          const bob = Math.round(Math.sin(t * 3.5 + i * 1.7) * 1.5);
          ctx.fillStyle = col;
          ctx.fillRect(bx, by + bob, 2, 2);
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(bx, by + bob, 1, 1);
        }
        break;
      }
      case "kirby-warp": {
        const dir = Math.cos(t * 0.25) >= 0 ? -1 : 1;
        // Sparkling Warp Star stardust trail
        for (let k = 1; k <= 12; k++) {
          ctx.fillStyle = k % 2 === 0 ? "#ffe666" : "#ff9fd6";
          ctx.globalAlpha = Math.max(0.2, 1 - k / 13);
          ctx.fillRect(dir * (5 + k * 2), Math.round(Math.sin(t * 8 + k) * 2), 1, 1);
        }
        ctx.globalAlpha = 1;
        drawBitmap(ctx, KIRBY_SPRITE, KIRBY_PALETTE, 0, 0, 1);
        break;
      }
      case "space-core": {
        drawBitmap(ctx, SPACE_CORE_SPRITE, SPACE_CORE_PALETTE, 0, 0, 1);
        // Excitable glancing yellow eye glint
        const lookX = Math.round(Math.sin(t * 3.8));
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(lookX, -1, 1, 1);
        break;
      }
      case "outer-wilds": {
        // Tiny traveler's asteroid with crackling campfire & marshmallow roaster + Dark Bramble thorny vines!
        // Dark Bramble glowing tangled roots on upper-left
        drawPixelLine(ctx, -16, -12, -6, -3, "#405c4d");
        drawPixelLine(ctx, -18, -4, -7, -2, "#324a3e");
        drawPixelLine(ctx, -11, -15, -5, -5, "#4d6b59");
        ctx.fillStyle = Math.sin(t * 3.2) > -0.2 ? "#fff4c2" : "#b8d9ff";
        ctx.fillRect(-13, -9, 2, 2); // eerie Dark Bramble lure glow
        // Tiny rocky asteroid
        ctx.fillStyle = "#7a736b";
        ctx.fillRect(-5, 3, 12, 6);
        ctx.fillStyle = "#59534c";
        ctx.fillRect(-3, 5, 8, 4);
        // Crackling campfire + rising spark
        ctx.fillStyle = "#ff6a26";
        ctx.fillRect(-1, 0, 3, 3);
        ctx.fillStyle = "#ffe46b";
        ctx.fillRect(0, Math.floor(t * 7) % 2 === 0 ? -1 : 0, 2, 2);
        // Tiny seated traveler holding marshmallow stick
        ctx.fillStyle = "#91b0c9";
        ctx.fillRect(4, -1, 2, 4);
        ctx.fillStyle = "#f2f6ff";
        ctx.fillRect(2, 0, 2, 1);
        break;
      }
      case "space-whale": {
        // Subtle pulsing bioluminescent eye & stardust spots on the baked giant whale
        const pulse = 0.45 + 0.4 * Math.sin(t * 1.4);
        ctx.fillStyle = `rgba(170, 240, 255, ${pulse})`;
        ctx.fillRect(42, -4, 2, 2);
        ctx.fillRect(10, 8, 1, 1);
        ctx.fillRect(-26, 4, 1, 1);
        break;
      }
      case "cosmic-hourglass": {
        // Animated golden pixel stars trickling down through the nebula hourglass neck like sand!
        for (let i = 0; i < 14; i++) {
          const p = (t * 0.45 + i / 14) % 1;
          const syGrain = Math.round(-44 + p * 88);
          const spread = Math.max(1, Math.abs(syGrain) * 0.25);
          const sxGrain = Math.round(Math.sin(i * 4.7 + p * 5) * spread);
          ctx.fillStyle = p < 0.5 ? "#ffd4f0" : "#ffe27a";
          ctx.fillRect(sxGrain, syGrain, 1, 1);
        }
        break;
      }
      case "all-seeing-eye": {
        // Subtle orbiting photon glint around the black-hole pupil
        const a = t * 0.9;
        ctx.fillStyle = "rgba(255, 232, 156, 0.85)";
        ctx.fillRect(Math.round(Math.cos(a) * 14), Math.round(Math.sin(a) * 14), 2, 2);
        break;
      }
      case "yggdrasil": {
        // Shimmering electric lightning sparks climbing up Yggdrasil's canopy
        for (let i = 0; i < 6; i++) {
          const p = (t * 0.6 + i / 6) % 1;
          const ly = Math.round(45 - p * 110);
          const lx = Math.round(Math.sin(i * 2.9 + p * 6) * (p > 0.5 ? 36 : 12));
          ctx.fillStyle = i % 2 === 0 ? "#8cfaff" : "#fff099";
          ctx.fillRect(lx, ly, 2, 2);
        }
        break;
      }
      case "russells-teapot": {
        drawBitmap(ctx, TEAPOT_SPRITE, TEAPOT_PALETTE, 0, 0, 1);
        break;
      }
      case "space-car": {
        drawBitmap(ctx, ROADSTER_SPRITE, ROADSTER_PALETTE, 0, 0, 1);
        break;
      }
      case "red-balloon": {
        // Glossy red balloon + animated wavy 1px white string
        ctx.fillStyle = "#e62e3d";
        ctx.fillRect(-3, -6, 7, 7);
        ctx.fillRect(-2, -7, 5, 9);
        ctx.fillStyle = "#ff99a8";
        ctx.fillRect(-1, -5, 2, 2);
        ctx.fillStyle = "#dce8ff";
        for (let k = 1; k <= 9; k++) {
          ctx.fillRect(Math.round(Math.sin(t * 3.5 + k * 0.7) * 1.4), 2 + k, 1, 1);
        }
        break;
      }
      case "stop-sign": {
        // Lonely grey asteroid at bottom + crisp red octagonal PARE/STOP sign on a metal pole!
        ctx.fillStyle = "#7b7880";
        ctx.fillRect(-9, 5, 19, 8);
        ctx.fillStyle = "#56535c";
        ctx.fillRect(-7, 8, 15, 5);
        ctx.fillStyle = "#cbd5e6";
        ctx.fillRect(0, -3, 1, 9); // pole
        // Red octagon sign with crisp white border & horizontal bar
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(-4, -10, 9, 7);
        ctx.fillRect(-3, -11, 7, 9);
        ctx.fillStyle = "#e62c38";
        ctx.fillRect(-3, -9, 7, 5);
        ctx.fillRect(-2, -10, 5, 7);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(-2, -7, 5, 1);
        break;
      }
      case "dead-pixel": {
        // Single glaring neon-green stuck pixel (stays sharp 1-2px so it genuinely looks like a stuck pixel!)
        ctx.fillStyle = "#00ff44";
        ctx.fillRect(0, 0, drawScale >= 2 ? 2 : 1, drawScale >= 2 ? 2 : 1);
        break;
      }
      case "star-jellyfish": {
        // Translucent violet-cyan cosmic jellyfish dome + delicate 1px flowing tentacles!
        ctx.fillStyle = "rgba(155, 108, 255, 0.55)";
        ctx.fillRect(-6, -6, 13, 6);
        ctx.fillRect(-4, -8, 9, 2);
        ctx.fillStyle = "rgba(122, 238, 255, 0.78)";
        ctx.fillRect(-4, -5, 9, 3);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(-2, -6, 2, 1);
        const tentCols = ["#7ae8ff", "#c48aff", "#7ae8ff", "#e89eff", "#7ae8ff"];
        for (let i = 0; i < 5; i++) {
          const tx0 = -4 + i * 2;
          ctx.fillStyle = tentCols[i];
          for (let k = 1; k <= 14; k++) {
            const wave = Math.round(Math.sin(t * 3.4 - k * 0.45 + i * 0.9) * 1.6);
            ctx.globalAlpha = Math.max(0.2, 1 - k / 15);
            ctx.fillRect(tx0 + wave, k, 1, 1);
          }
        }
        ctx.globalAlpha = 1;
        break;
      }
      case "cosmic-serpent": {
        // Sinuous river of bright sapphire & golden stars curving gracefully across the eastern sky
        for (let k = -14; k <= 14; k++) {
          const px = k * 7;
          const py = Math.round(Math.sin(k * 0.42 + t * 0.5) * 26);
          const isHead = k === -14;
          const col = isHead ? "#ffe46b" : k % 3 === 0 ? "#8cf2ff" : "#b8caff";
          drawFourPointStar(ctx, px, py, isHead ? 4 : k % 4 === 0 ? 3 : 2, col, "#ffffff");
        }
        break;
      }
      case "great-atuin": {
        drawBitmap(ctx, TURTLE_SPRITE, TURTLE_PALETTE, 0, 0, 1);
        break;
      }
    }
    ctx.restore();
  }

  /** Render the circular eyepiece view into `outCtx`. */
  function render(outCtx, state) {
    ensureBaked();
    const {
      camX,
      camY,
      zoom,
      t,
      dayAmount,
      discovered,
      linkedEdges,
      selectedStar,
      hoverTarget,
    } = state;

    const clamped = clampCam(camX, camY, zoom);
    const srcSpan = VIEW_SIZE / zoom;
    const srcX0 = clamped.x - srcSpan / 2;
    const srcY0 = clamped.y - srcSpan / 2;

    bctx.imageSmoothingEnabled = false;
    bctx.fillStyle = "#04040e";
    bctx.fillRect(0, 0, VIEW_SIZE, VIEW_SIZE);
    bctx.drawImage(
      backdrop,
      srcX0 / BAKE_SCALE,
      srcY0 / BAKE_SCALE,
      srcSpan / BAKE_SCALE,
      srcSpan / BAKE_SCALE,
      0,
      0,
      VIEW_SIZE,
      VIEW_SIZE,
    );

    if (dayAmount > 0.45) {
      bctx.fillStyle = `rgba(18, 42, 92, ${Math.min(0.22, (dayAmount - 0.45) * 0.4)})`;
      bctx.fillRect(0, 0, VIEW_SIZE, VIEW_SIZE);
    }

    const drawScale = zoom >= 2.4 ? 2 : zoom < 0.7 ? 0.65 : 1;

    // Planets & deep-sky landmarks
    for (const p of SKY_PLANETS) {
      const sc = skyToScreen(p.x, p.y, clamped.x, clamped.y, zoom);
      if (sc.x < -80 || sc.x > VIEW_SIZE + 80 || sc.y < -80 || sc.y > VIEW_SIZE + 80) continue;
      drawPlanet(bctx, p, sc.x, sc.y, t, drawScale);
    }

    // All 26 Easter eggs & macro optical illusions
    for (const egg of EASTER_EGGS) {
      const pos = dynamicObjectPos(egg, t);
      const sc = skyToScreen(pos.x, pos.y, clamped.x, clamped.y, zoom);
      if (sc.x < -140 || sc.x > VIEW_SIZE + 140 || sc.y < -140 || sc.y > VIEW_SIZE + 140) continue;
      drawEasterEgg(bctx, egg, sc.x, sc.y, t, drawScale);
    }

    // Constellations
    for (const c of CONSTELLATIONS) {
      const isDone = discovered.has(c.id);
      const linked = linkedEdges.get(c.id);

      for (const [a, b] of c.edges) {
        const pa = skyToScreen(c.stars[a].x, c.stars[a].y, clamped.x, clamped.y, zoom);
        const pb = skyToScreen(c.stars[b].x, c.stars[b].y, clamped.x, clamped.y, zoom);
        if (
          Math.max(pa.x, pb.x) < -20 ||
          Math.min(pa.x, pb.x) > VIEW_SIZE + 20 ||
          Math.max(pa.y, pb.y) < -20 ||
          Math.min(pa.y, pb.y) > VIEW_SIZE + 20
        ) continue;
        const isLit = isDone || linked?.has(edgeKey(a, b));
        if (isLit) {
          drawPixelLine(bctx, pa.x, pa.y, pb.x, pb.y, c.secret ? "#ffe26a" : "#7be8ff", false);
        } else {
          drawPixelLine(
            bctx,
            pa.x,
            pa.y,
            pb.x,
            pb.y,
            c.secret ? "rgba(255, 224, 102, 0.16)" : "rgba(150, 210, 255, 0.24)",
            true,
          );
        }
      }

      let avgX = 0;
      let minY = Infinity;
      let visibleStars = 0;
      for (let i = 0; i < c.stars.length; i++) {
        const s = c.stars[i];
        const ps = skyToScreen(s.x, s.y, clamped.x, clamped.y, zoom);
        if (ps.x < -16 || ps.x > VIEW_SIZE + 16 || ps.y < -16 || ps.y > VIEW_SIZE + 16) continue;
        visibleStars += 1;
        avgX += ps.x;
        if (ps.y < minY) minY = ps.y;
        const twinkle = Math.sin(t * 4.2 + s.x * 0.1 + i) * 0.9;
        const r = Math.max(2, s.size + (isDone ? 2 : 1) + Math.round(twinkle));
        drawFourPointStar(bctx, ps.x, ps.y, r, s.color, "#ffffff");

        if (selectedStar && selectedStar.id === c.id && selectedStar.index === i) {
          bctx.strokeStyle = "#ffe57a";
          bctx.lineWidth = 1;
          bctx.strokeRect(Math.round(ps.x) - 6, Math.round(ps.y) - 6, 12, 12);
        }
      }

      if (isDone && visibleStars >= 2) {
        const lx = Math.round(avgX / visibleStars);
        const ly = Math.max(20, Math.round(minY - 12));
        bctx.font = "bold 8px monospace";
        bctx.textAlign = "center";
        bctx.fillStyle = "rgba(6, 10, 24, 0.75)";
        const tw = bctx.measureText(c.name.toUpperCase()).width + 8;
        bctx.fillRect(Math.round(lx - tw / 2), ly - 8, Math.round(tw), 11);
        bctx.fillStyle = c.secret ? "#ffe26a" : "#9ef0ff";
        bctx.fillText(c.name.toUpperCase(), lx, ly);
      }
    }

    // Shooting stars
    for (const m of meteors) {
      const sc = skyToScreen(m.x, m.y, clamped.x, clamped.y, zoom);
      if (sc.x < -80 || sc.x > VIEW_SIZE + 80 || sc.y < -80 || sc.y > VIEW_SIZE + 80) continue;
      const fadeIn = Math.min(1, m.age * 5);
      const fadeOut = Math.max(0, 1 - Math.max(0, (m.age - m.life * 0.65) / (m.life * 0.35)));
      drawMeteor(bctx, sc.x, sc.y, m.vx, m.vy, m.len * Math.min(1.5, Math.max(0.7, zoom)), fadeIn * fadeOut);
    }

    // Sparkles
    for (const sp of sparkles) {
      const sc = skyToScreen(sp.x, sp.y, clamped.x, clamped.y, zoom);
      bctx.globalAlpha = Math.max(0, 1 - sp.age / sp.life);
      bctx.fillStyle = sp.color;
      bctx.fillRect(Math.round(sc.x), Math.round(sc.y), 2, 2);
    }
    bctx.globalAlpha = 1;

    // Live target lock-on brackets (dynamically follows drifting easter eggs!)
    if (hoverTarget) {
      const livePos =
        hoverTarget.kind === "easter-egg"
          ? dynamicObjectPos(hoverTarget.entry, t)
          : { x: hoverTarget.x, y: hoverTarget.y };
      const sc = skyToScreen(livePos.x, livePos.y, clamped.x, clamped.y, zoom);
      const ix = Math.round(sc.x);
      const iy = Math.round(sc.y);
      const box = hoverTarget.kind === "star" ? 8 : Math.min(34, Math.round(16 * Math.sqrt(Math.max(0.6, zoom))));
      const arm = 4;
      bctx.fillStyle = discovered.has(hoverTarget.entry.id) ? "#7be8ff" : "#ffe46b";
      bctx.fillRect(ix - box, iy - box, arm, 1);
      bctx.fillRect(ix - box, iy - box, 1, arm);
      bctx.fillRect(ix + box - arm + 1, iy - box, arm, 1);
      bctx.fillRect(ix + box, iy - box, 1, arm);
      bctx.fillRect(ix - box, iy + box, arm, 1);
      bctx.fillRect(ix - box, iy + box - arm + 1, 1, arm);
      bctx.fillRect(ix + box - arm + 1, iy + box, arm, 1);
      bctx.fillRect(ix + box, iy + box - arm + 1, 1, arm);
    }

    // Center brass crosshair
    const mid = VIEW_SIZE / 2;
    bctx.fillStyle = "rgba(255, 226, 158, 0.34)";
    bctx.fillRect(mid - 9, mid, 5, 1);
    bctx.fillRect(mid + 5, mid, 5, 1);
    bctx.fillRect(mid, mid - 9, 1, 5);
    bctx.fillRect(mid, mid + 5, 1, 5);

    const ow = outCtx.canvas.width;
    const oh = outCtx.canvas.height;
    outCtx.imageSmoothingEnabled = false;
    outCtx.clearRect(0, 0, ow, oh);
    outCtx.drawImage(buffer, 0, 0, VIEW_SIZE, VIEW_SIZE, 0, 0, ow, oh);
  }

  /**
   * Render the ENTIRE 3600x1600 pixel-art Universe onto either the Full-Sky Map canvas
   * or the corner Minimap canvas, including sector grid, planets, macro illusions,
   * discovered pins, and live telescope viewport box!
   */
  function renderOverview(outCtx, state, { detailed = false } = {}) {
    ensureBaked();
    const { camX, camY, zoom, t, discovered } = state;
    const ow = outCtx.canvas.width;
    const oh = outCtx.canvas.height;
    const sx = ow / SKY_W;
    const sy = oh / SKY_H;

    outCtx.fillStyle = "#04040e";
    outCtx.fillRect(0, 0, ow, oh);
    // Blit pre-cached 900x400 overview texture (zero per-frame full-sky downscale cost!)
    outCtx.imageSmoothingEnabled = !detailed;
    outCtx.drawImage(overviewBackdrop, 0, 0, OVERVIEW_W, OVERVIEW_H, 0, 0, ow, oh);
    outCtx.imageSmoothingEnabled = false;

    // Subtle A1..F4 sector grid
    outCtx.strokeStyle = detailed ? "rgba(245, 204, 116, 0.16)" : "rgba(245, 204, 116, 0.12)";
    outCtx.lineWidth = 1;
    for (let c = 1; c < SECTOR_COLS; c++) {
      const gx = Math.round((c / SECTOR_COLS) * ow) + 0.5;
      outCtx.beginPath();
      outCtx.moveTo(gx, 0);
      outCtx.lineTo(gx, oh);
      outCtx.stroke();
    }
    for (let r = 1; r < SECTOR_ROWS; r++) {
      const gy = Math.round((r / SECTOR_ROWS) * oh) + 0.5;
      outCtx.beginPath();
      outCtx.moveTo(0, gy);
      outCtx.lineTo(ow, gy);
      outCtx.stroke();
    }

    if (detailed) {
      // Sector labels (A1..F4)
      outCtx.font = "bold 11px ui-monospace, monospace";
      outCtx.textAlign = "left";
      outCtx.fillStyle = "rgba(245, 204, 116, 0.45)";
      for (let r = 0; r < SECTOR_ROWS; r++) {
        for (let c = 0; c < SECTOR_COLS; c++) {
          const lx = Math.round((c / SECTOR_COLS) * ow) + 6;
          const ly = Math.round((r / SECTOR_ROWS) * oh) + 14;
          outCtx.fillText(`${String.fromCharCode(65 + c)}${r + 1}`, lx, ly);
        }
      }

      // Draw planets cleanly on the full-universe panorama
      for (const p of SKY_PLANETS) {
        drawPlanet(outCtx, p, p.x * sx, p.y * sy, t, Math.max(0.32, sx * 1.45));
      }

      // Draw Cosmic Serpent stars so it shines across the full panorama!
      const serp = EASTER_EGGS.find((e) => e.id === "cosmic-serpent");
      if (serp) {
        drawEasterEgg(outCtx, serp, serp.x * sx, serp.y * sy, t, Math.max(0.3, sx * 1.25));
      }

      // Draw completed constellation lines on the full map
      for (const c of CONSTELLATIONS) {
        if (!discovered.has(c.id)) continue;
        outCtx.strokeStyle = c.secret ? "rgba(255, 226, 106, 0.85)" : "rgba(123, 232, 255, 0.8)";
        outCtx.lineWidth = 1.5;
        for (const [a, b] of c.edges) {
          outCtx.beginPath();
          outCtx.moveTo(c.stars[a].x * sx, c.stars[a].y * sy);
          outCtx.lineTo(c.stars[b].x * sx, c.stars[b].y * sy);
          outCtx.stroke();
        }
      }
    }

    // Glowing pins for discovered catalog items (planets gold, constellations cyan, secrets violet)
    for (const item of [...SKY_PLANETS, ...CONSTELLATIONS, ...EASTER_EGGS]) {
      if (!discovered.has(item.id)) continue;
      const pos = item.category === "easter-egg" ? dynamicObjectPos(item, t) : entryCenter(item);
      const px = Math.round(pos.x * sx);
      const py = Math.round(pos.y * sy);
      const col =
        item.category === "planet" ? "#ffe27a" : item.category === "constellation" ? "#7be8ff" : "#df9eff";
      outCtx.fillStyle = col;
      const dot = detailed ? 4 : 2;
      outCtx.fillRect(px - Math.floor(dot / 2), py - Math.floor(dot / 2), dot, dot);
      if (detailed) {
        outCtx.font = "600 9px ui-monospace, monospace";
        outCtx.textAlign = "center";
        outCtx.fillStyle = "rgba(6, 10, 24, 0.78)";
        const label = item.name;
        const w = outCtx.measureText(label).width + 6;
        outCtx.fillRect(Math.round(px - w / 2), py - 14, Math.round(w), 11);
        outCtx.fillStyle = col;
        outCtx.fillText(label, px, py - 6);
      }
    }

    // Live telescope viewfinder rectangle
    const clamped = clampCam(camX, camY, zoom);
    const span = VIEW_SIZE / zoom;
    const vx = (clamped.x - span / 2) * sx;
    const vy = (clamped.y - span / 2) * sy;
    const vw = Math.max(8, span * sx);
    const vh = Math.max(8, span * sy);
    outCtx.strokeStyle = "#ffe47a";
    outCtx.lineWidth = detailed ? 2 : 1.5;
    outCtx.strokeRect(Math.round(vx) + 0.5, Math.round(vy) + 0.5, Math.round(vw), Math.round(vh));
  }

  return {
    prewarm,
    step,
    render,
    renderOverview,
    screenToSky,
    hitMeteor,
    addSparkles,
    spawnMeteor,
  };
}
