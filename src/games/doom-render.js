// 320x200 pixel-art 2.5D DDA Raycaster renderer inspired by 1993 DOOM.
// Procedural 32x32 wall textures, 1D Z-buffer billboard sprites, retro shotgun with walk bob &
// muzzle flash, classic steel status bar with animated mugshot, and phosphor-green Tab automap.
import { castRay } from "./doom-core.js";

export const DOOM_W = 320;
export const DOOM_H = 200;
const HUD_H = 34;
const VIEW_H = DOOM_H - HUD_H; // 166 px 3D viewport
const TEX_SIZE = 32;
const FOV = Math.PI / 3; // 60 deg

// Generate 32x32 RGBA Uint8ClampedArray procedural wall textures (tiles 1..7)
function buildWallTextures() {
  const make = (fn) => {
    const buf = new Uint8ClampedArray(TEX_SIZE * TEX_SIZE * 4);
    for (let y = 0; y < TEX_SIZE; y++) {
      for (let x = 0; x < TEX_SIZE; x++) {
        const [r, g, b] = fn(x, y);
        const i = (y * TEX_SIZE + x) * 4;
        buf[i] = r;
        buf[i + 1] = g;
        buf[i + 2] = b;
        buf[i + 3] = 255;
      }
    }
    return buf;
  };
  const hash = (x, y) => ((x * 73856093) ^ (y * 19349663)) & 15;

  return {
    // 1: Tech-base riveted concrete panels (classic E1M1 grey-tan industrial wall)
    1: make((x, y) => {
      const seam = x === 0 || y === 0 || y === 16 || x === 16;
      const rivet = (x === 3 || x === 28) && (y === 3 || y === 13 || y === 19 || y === 28);
      const n = hash(x, y) - 8;
      if (seam) return [56, 58, 64];
      if (rivet) return [150, 152, 160];
      if (y >= 26) return [82 + n, 76 + n, 66 + n];
      return [112 + n, 114 + n, 118 + n];
    }),
    // 2: Hellstone crimson masonry brick
    2: make((x, y) => {
      const row = (y >> 3) & 1;
      const bx = (x + row * 8) & 15;
      const mortar = y % 8 === 0 || bx === 0;
      const n = hash(x, y) - 7;
      if (mortar) return [48, 26, 24];
      return [136 + n, 52 + n, 44 + n];
    }),
    // 3: Amber industrial metal tech panel with glowing trim
    3: make((x, y) => {
      const n = hash(x, y) - 8;
      if (y === 14 || y === 15) return [240, 178, 66];
      if (x === 0 || x === 31 || y === 0 || y === 31) return [42, 46, 54];
      if (x >= 6 && x <= 25 && y >= 5 && y <= 10) return [64 + n, 72 + n, 82 + n];
      return [86 + n, 94 + n, 106 + n];
    }),
    // 4: Unlocked sliding hazard door
    4: make((x, y) => {
      const stripe = ((x + y) >> 2) & 1;
      if (y < 4 || y > 27) return stripe ? [216, 178, 48] : [36, 36, 40];
      if (x === 15 || x === 16) return [32, 34, 40];
      const n = hash(x, y) - 8;
      return [128 + n, 134 + n, 144 + n];
    }),
    // 5: EXIT switch wall (glowing red/green exit panel!)
    5: make((x, y) => {
      if (x >= 8 && x <= 23 && y >= 7 && y <= 22) {
        if (x === 8 || x === 23 || y === 7 || y === 22) return [230, 232, 238];
        if (y >= 11 && y <= 18 && x >= 11 && x <= 20) return [62, 232, 108];
        return [36, 42, 48];
      }
      const n = hash(x, y) - 8;
      return [98 + n, 96 + n, 104 + n];
    }),
    // 6: Blue Keycard locked door
    6: make((x, y) => {
      if (x < 4 || x > 27 || y < 4 || y > 27) return [48, 138, 250];
      if (x === 15 || x === 16) return [24, 38, 64];
      const n = hash(x, y) - 8;
      return [96 + n, 114 + n, 148 + n];
    }),
    // 7: Red Keycard locked door
    7: make((x, y) => {
      if (x < 4 || x > 27 || y < 4 || y > 27) return [235, 58, 52];
      if (x === 15 || x === 16) return [58, 24, 24];
      const n = hash(x, y) - 8;
      return [142 + n, 88 + n, 88 + n];
    }),
  };
}

const WALL_TEXTURES = buildWallTextures();

export function createDoomRenderer() {
  const off = Object.assign(document.createElement("canvas"), { width: DOOM_W, height: DOOM_H });
  const octx = off.getContext("2d");
  const imgData = octx.createImageData(DOOM_W, VIEW_H);
  const zBuf = new Float32Array(DOOM_W);

  // Pre-bake extended ceiling & floor vertical gradient once (supports Y-shear pitch via fast TypedArray.subarray!)
  const MAX_PITCH_PX = 52;
  const BG_ROWS = VIEW_H + MAX_PITCH_PX * 2;
  const BG_MID = VIEW_H / 2 + MAX_PITCH_PX;
  const bgPixels = new Uint8ClampedArray(DOOM_W * BG_ROWS * 4);
  for (let y = 0; y < BG_ROWS; y++) {
    const isCeil = y < BG_MID;
    const distFactor = Math.min(1, isCeil ? (BG_MID - y) / (VIEW_H / 2) : (y - BG_MID) / (VIEW_H / 2));
    const r = isCeil ? Math.round(32 + distFactor * 24) : Math.round(40 + distFactor * 42);
    const g = isCeil ? Math.round(34 + distFactor * 22) : Math.round(38 + distFactor * 36);
    const b = isCeil ? Math.round(44 + distFactor * 26) : Math.round(36 + distFactor * 32);
    const rowStart = y * DOOM_W * 4;
    for (let x = 0; x < DOOM_W; x++) {
      const i = rowStart + x * 4;
      bgPixels[i] = r;
      bgPixels[i + 1] = g;
      bgPixels[i + 2] = b;
      bgPixels[i + 3] = 255;
    }
  }

  function render(targetCtx, dstW, dstH, s, now) {
    const px = imgData.data;
    const pitchPx = Math.max(-MAX_PITCH_PX, Math.min(MAX_PITCH_PX, Math.round((s.pitch || 0) * MAX_PITCH_PX)));
    const horizon = VIEW_H / 2 + pitchPx;

    // 1. Copy pre-baked ceiling & floor gradient shifted by pitch (zero allocations!)
    const srcRow = MAX_PITCH_PX - pitchPx;
    px.set(bgPixels.subarray(srcRow * DOOM_W * 4, (srcRow + VIEW_H) * DOOM_W * 4));

    // 2. DDA textured raycast columns (320 rays!)
    const halfFov = FOV / 2;
    for (let x = 0; x < DOOM_W; x++) {
      const camX = (x / DOOM_W) * 2 - 1;
      const rayAngle = s.angle + Math.atan(camX * Math.tan(halfFov));
      const hit = castRay(s, s.px, s.py, rayAngle, 24);
      const perpDist = Math.max(0.08, hit.dist * Math.cos(rayAngle - s.angle));
      zBuf[x] = perpDist;

      const lineH = Math.floor(VIEW_H / perpDist);
      const wallTop = horizon - lineH / 2;
      const drawStart = Math.max(0, Math.floor(wallTop));
      const drawEnd = Math.min(VIEW_H - 1, Math.floor(horizon + lineH / 2));
      const tex = WALL_TEXTURES[hit.tile] || WALL_TEXTURES[1];
      const texX = Math.min(TEX_SIZE - 1, Math.max(0, Math.floor(hit.u * TEX_SIZE)));
      const shade = Math.max(0.24, Math.min(1, 1 - perpDist / 15)) * (hit.side === 1 ? 0.76 : 1);

      for (let y = drawStart; y <= drawEnd; y++) {
        const d = y - wallTop;
        const texY = Math.min(TEX_SIZE - 1, Math.max(0, Math.floor((d * TEX_SIZE) / lineH)));
        const ti = (texY * TEX_SIZE + texX) * 4;
        const pi = (y * DOOM_W + x) * 4;
        px[pi] = tex[ti] * shade;
        px[pi + 1] = tex[ti + 1] * shade;
        px[pi + 2] = tex[ti + 2] * shade;
        px[pi + 3] = 255;
      }
    }

    octx.putImageData(imgData, 0, 0);

    // 3. Z-buffered sprites (enemies, pickups, fireballs) sorted back-to-front
    const sprites = [];
    for (const e of s.enemies) {
      if (!e.alive) continue;
      sprites.push({ kind: "enemy", obj: e, x: e.x, y: e.y, dist: Math.hypot(e.x - s.px, e.y - s.py) });
    }
    for (const p of s.pickups) {
      if (p.taken) continue;
      sprites.push({ kind: "pickup", obj: p, x: p.x, y: p.y, dist: Math.hypot(p.x - s.px, p.y - s.py) });
    }
    for (const pr of s.projectiles) {
      sprites.push({ kind: "proj", obj: pr, x: pr.x, y: pr.y, dist: Math.hypot(pr.x - s.px, pr.y - s.py) });
    }
    sprites.sort((a, b) => b.dist - a.dist);

    const tanHalf = Math.tan(halfFov);
    for (const sp of sprites) {
      let rel = Math.atan2(sp.y - s.py, sp.x - s.px) - s.angle;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      if (Math.abs(rel) > halfFov + 0.35) continue;
      const perp = sp.dist * Math.cos(rel);
      if (perp <= 0.2) continue;

      const screenX = Math.floor((0.5 + Math.tan(rel) / (2 * tanHalf)) * DOOM_W);
      const scale = sp.kind === "proj" ? 0.32 : sp.kind === "pickup" ? 0.42 : 0.85;
      const size = Math.min(VIEW_H * 1.4, Math.floor((VIEW_H / perp) * scale));
      const x0 = Math.floor(screenX - size / 2);
      const x1 = Math.floor(screenX + size / 2);
      // Skip if completely occluded by walls in zBuf
      let visibleCols = 0;
      for (let cx = Math.max(0, x0); cx <= Math.min(DOOM_W - 1, x1); cx += 2) {
        if (perp < zBuf[cx]) visibleCols++;
      }
      if (!visibleCols) continue;

      octx.save();
      // Merge contiguous visible columns passing zBuf into horizontal clip spans
      octx.beginPath();
      let spanStart = -1;
      const cMin = Math.max(0, x0);
      const cMax = Math.min(DOOM_W - 1, x1);
      for (let cx = cMin; cx <= cMax + 1; cx++) {
        const vis = cx <= cMax && perp < zBuf[cx];
        if (vis && spanStart < 0) spanStart = cx;
        else if (!vis && spanStart >= 0) {
          octx.rect(spanStart, 0, cx - spanStart, VIEW_H);
          spanStart = -1;
        }
      }
      octx.clip();

      const footY = Math.floor(horizon + (VIEW_H / perp) * 0.45);
      const topY = sp.kind === "proj" || sp.obj.type === "caco" ? Math.floor(horizon - size * 0.55) : footY - size;
      drawSprite(octx, sp, x0, topY, size, now);
      octx.restore();
    }

    // 4. First-person retro shotgun / plasma blaster + muzzle flash + crosshair
    drawWeapon(octx, s, horizon);

    // Subtle hurt / pickup screen tint
    if (s.hurtFlash > 0.02) {
      octx.fillStyle = `rgba(220, 24, 24, ${(s.hurtFlash * 0.42).toFixed(2)})`;
      octx.fillRect(0, 0, DOOM_W, VIEW_H);
    } else if (s.pickupFlash > 0.02) {
      octx.fillStyle = `rgba(255, 224, 96, ${(s.pickupFlash * 0.25).toFixed(2)})`;
      octx.fillRect(0, 0, DOOM_W, VIEW_H);
    }

    // Top status banner message (keycard / door / episode name)
    if (s.messageTimer > 0 && s.message) {
      octx.fillStyle = "rgba(8, 10, 14, 0.72)";
      octx.fillRect(8, 6, DOOM_W - 16, 15);
      octx.fillStyle = s.dead ? "#ff665c" : s.victory ? "#68f294" : "#ffd666";
      octx.font = "bold 9px monospace";
      octx.textAlign = "center";
      octx.fillText(s.message, DOOM_W / 2, 16);
    }

    // 5. Optional phosphor-green Automap overlay (Tab)
    if (s.showMap) drawAutomap(octx, s);

    // 6. Classic 1993 steel bottom HUD status bar with animated mugshot!
    drawStatusBar(octx, s, now);

    // Scale 320x200 crisply onto target canvas
    targetCtx.imageSmoothingEnabled = false;
    targetCtx.drawImage(off, 0, 0, DOOM_W, DOOM_H, 0, 0, dstW, dstH);
  }

  return { render };
}

function drawSprite(c, sp, x, y, size, now) {
  if (sp.kind === "proj") {
    c.fillStyle = sp.obj.color || "#ff8c2b";
    c.beginPath();
    c.arc(x + size / 2, y + size / 2, Math.max(2, size * 0.36), 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#fff7cc";
    c.beginPath();
    c.arc(x + size / 2, y + size / 2, Math.max(1, size * 0.18), 0, Math.PI * 2);
    c.fill();
    return;
  }

  if (sp.kind === "pickup") {
    const bob = Math.sin(now * 0.005 + sp.obj.id) * (size * 0.08);
    const py = y + bob;
    if (sp.obj.type === "medkit") {
      c.fillStyle = "#f2efe6";
      c.fillRect(x + size * 0.15, py + size * 0.35, size * 0.7, size * 0.52);
      c.fillStyle = "#e0342b";
      c.fillRect(x + size * 0.43, py + size * 0.44, size * 0.14, size * 0.34);
      c.fillRect(x + size * 0.33, py + size * 0.54, size * 0.34, size * 0.14);
    } else if (sp.obj.type === "ammo") {
      c.fillStyle = "#6e653a";
      c.fillRect(x + size * 0.18, py + size * 0.4, size * 0.64, size * 0.46);
      c.fillStyle = "#e6b843";
      c.fillRect(x + size * 0.25, py + size * 0.48, size * 0.5, size * 0.12);
    } else {
      // Blue / Red keycard
      c.fillStyle = sp.obj.type === "key-blue" ? "#3b9eff" : "#f0463e";
      c.fillRect(x + size * 0.25, py + size * 0.3, size * 0.5, size * 0.52);
      c.fillStyle = "#fff4c2";
      c.fillRect(x + size * 0.33, py + size * 0.42, size * 0.34, size * 0.12);
    }
    return;
  }

  // Pixelated retro enemies (Imp / Pinky / Cacodemon)
  const e = sp.obj;
  const flash = e.hurtTimer > 0;
  const w = size;
  const h = size;
  if (e.type === "caco") {
    const hover = Math.sin(e.phase) * (h * 0.06);
    c.fillStyle = flash ? "#ffffff" : "#d9362b";
    c.beginPath();
    c.arc(x + w * 0.5, y + h * 0.48 + hover, w * 0.38, 0, Math.PI * 2);
    c.fill();
    // Single bright emerald cyclops eye + fanged grin
    c.fillStyle = "#52f074";
    c.fillRect(x + w * 0.4, y + h * 0.33 + hover, w * 0.2, h * 0.16);
    c.fillStyle = "#181a1c";
    c.fillRect(x + w * 0.47, y + h * 0.36 + hover, w * 0.06, h * 0.1);
    c.fillStyle = "#1c1c36";
    c.fillRect(x + w * 0.32, y + h * 0.56 + hover, w * 0.36, h * 0.15);
    c.fillStyle = "#f2f0e6";
    c.fillRect(x + w * 0.35, y + h * 0.56 + hover, w * 0.06, h * 0.06);
    c.fillRect(x + w * 0.58, y + h * 0.56 + hover, w * 0.06, h * 0.06);
  } else if (e.type === "pinky") {
    c.fillStyle = flash ? "#ffffff" : "#d9647a";
    c.fillRect(x + w * 0.18, y + h * 0.24, w * 0.64, h * 0.56);
    c.fillRect(x + w * 0.22, y + h * 0.78, w * 0.18, h * 0.22);
    c.fillRect(x + w * 0.6, y + h * 0.78, w * 0.18, h * 0.22);
    // Horns & glowing yellow eyes
    c.fillStyle = "#f0e3c7";
    c.fillRect(x + w * 0.2, y + h * 0.12, w * 0.1, h * 0.14);
    c.fillRect(x + w * 0.7, y + h * 0.12, w * 0.1, h * 0.14);
    c.fillStyle = "#ffe24f";
    c.fillRect(x + w * 0.32, y + h * 0.36, w * 0.1, h * 0.09);
    c.fillRect(x + w * 0.58, y + h * 0.36, w * 0.1, h * 0.09);
  } else {
    // Imp: brown horned silhouette with glowing red eyes
    const step = Math.sin(e.phase) * (h * 0.04);
    c.fillStyle = flash ? "#ffffff" : "#8f5432";
    c.fillRect(x + w * 0.3, y + h * 0.14, w * 0.4, h * 0.24); // head
    c.fillRect(x + w * 0.24, y + h * 0.36, w * 0.52, h * 0.34); // torso
    c.fillRect(x + w * 0.26, y + h * 0.7 + step, w * 0.18, h * 0.3); // left leg
    c.fillRect(x + w * 0.56, y + h * 0.7 - step, w * 0.18, h * 0.3); // right leg
    c.fillStyle = "#ff4433";
    c.fillRect(x + w * 0.38, y + h * 0.22, w * 0.08, h * 0.07);
    c.fillRect(x + w * 0.54, y + h * 0.22, w * 0.08, h * 0.07);
  }
}

function drawWeapon(c, s, horizon) {
  const bobX = Math.sin(s.bobPhase * 0.5) * 6 * s.bobAmp;
  const bobY = Math.abs(Math.cos(s.bobPhase * 0.5)) * 5 * s.bobAmp;
  const recoil = s.muzzleTimer > 0 ? 7 : 0;
  const gx = Math.floor(DOOM_W / 2 + bobX);
  const gy = Math.floor(VIEW_H + 4 + bobY + recoil);

  // Subtle center crosshair
  c.fillStyle = "rgba(255, 232, 140, 0.75)";
  c.fillRect(DOOM_W / 2 - 4, horizon, 3, 1);
  c.fillRect(DOOM_W / 2 + 2, horizon, 3, 1);
  c.fillRect(DOOM_W / 2, horizon - 4, 1, 3);
  c.fillRect(DOOM_W / 2, horizon + 2, 1, 3);

  // Muzzle flash
  if (s.muzzleTimer > 0) {
    c.fillStyle = "#ffaa2b";
    c.fillRect(gx - 18, gy - 64, 36, 22);
    c.fillStyle = "#fff5b8";
    c.fillRect(gx - 10, gy - 60, 20, 14);
  }

  // Retro double-barrel steel shotgun sprite
  c.fillStyle = "#2b2f38";
  c.fillRect(gx - 12, gy - 44, 24, 36);
  c.fillStyle = "#525866";
  c.fillRect(gx - 10, gy - 44, 8, 32);
  c.fillRect(gx + 2, gy - 44, 8, 32);
  c.fillStyle = "#8a92a3";
  c.fillRect(gx - 8, gy - 42, 3, 24);
  c.fillRect(gx + 4, gy - 42, 3, 24);
  // Warm wood pump stock
  c.fillStyle = "#7a4724";
  c.fillRect(gx - 15, gy - 14, 30, 16);
  c.fillStyle = "#a36436";
  c.fillRect(gx - 12, gy - 12, 24, 6);
}

function drawAutomap(c, s) {
  const cell = 7;
  const mw = s.w * cell;
  const mh = s.h * cell;
  const ox = Math.floor((DOOM_W - mw) / 2);
  const oy = Math.floor((VIEW_H - mh) / 2);
  c.fillStyle = "rgba(4, 12, 8, 0.84)";
  c.fillRect(ox - 6, oy - 6, mw + 12, mh + 12);
  c.strokeStyle = "#35d46b";
  c.strokeRect(ox - 6, oy - 6, mw + 12, mh + 12);

  for (let y = 0; y < s.h; y++) {
    for (let x = 0; x < s.w; x++) {
      if (!s.explored[y][x]) continue;
      const t = s.grid[y][x];
      if (t === 0) continue;
      c.fillStyle = t === 5 ? "#5cf27a" : t === 6 ? "#4da3ff" : t === 7 ? "#ff5c5c" : t === 4 ? "#ffd35c" : "#2fa85b";
      c.fillRect(ox + x * cell, oy + y * cell, cell - 1, cell - 1);
    }
  }
  // Player arrow
  const px = ox + s.px * cell;
  const py = oy + s.py * cell;
  c.fillStyle = "#ffffff";
  c.fillRect(px - 2, py - 2, 4, 4);
  c.strokeStyle = "#fff280";
  c.beginPath();
  c.moveTo(px, py);
  c.lineTo(px + Math.cos(s.angle) * 8, py + Math.sin(s.angle) * 8);
  c.stroke();
}

function drawStatusBar(c, s, now) {
  const y0 = VIEW_H;
  c.fillStyle = "#454852";
  c.fillRect(0, y0, DOOM_W, HUD_H);
  c.fillStyle = "#6c707d";
  c.fillRect(0, y0, DOOM_W, 2);
  c.fillStyle = "#26282e";
  c.fillRect(0, y0 + HUD_H - 2, DOOM_W, 2);

  const cell = (x, w, label, val, col = "#eb3d34") => {
    c.fillStyle = "#2b2d34";
    c.fillRect(x, y0 + 4, w, HUD_H - 8);
    c.fillStyle = col;
    c.font = "bold 12px monospace";
    c.textAlign = "center";
    c.fillText(String(val), x + w / 2, y0 + 18);
    c.fillStyle = "#b5b8c4";
    c.font = "bold 7px monospace";
    c.fillText(label, x + w / 2, y0 + 28);
  };

  cell(6, 56, "AMMO", s.ammo, s.ammo <= 5 ? "#ff5544" : "#ffd25c");
  cell(66, 62, "HEALTH", `${s.hp}%`, s.hp <= 30 ? "#ff4a40" : "#eb3d34");
  cell(188, 62, "KILLS", `${s.kills}/${s.totalEnemies}`, "#ffd25c");
  cell(254, 60, s.code, s.keys.blue || s.keys.red ? "KEYS" : "STAGE", "#8ce8ff");

  // Keycard indicators in right box
  if (s.keys.blue) {
    c.fillStyle = "#3b9eff";
    c.fillRect(262, y0 + 7, 10, 6);
  }
  if (s.keys.red) {
    c.fillStyle = "#f0463e";
    c.fillRect(296, y0 + 7, 10, 6);
  }

  // Center animated retro mugshot face (x = 132..184)
  const fx = 144;
  const fy = y0 + 4;
  c.fillStyle = "#22242a";
  c.fillRect(132, fy, 52, HUD_H - 8);
  // Head & cap
  c.fillStyle = s.dead ? "#7a8580" : "#e8b48a";
  c.fillRect(fx + 5, fy + 6, 18, 17);
  c.fillStyle = "#3d291a";
  c.fillRect(fx + 4, fy + 3, 20, 5);
  // Eyes glancing side-to-side
  const glance = s.dead ? 0 : Math.floor(now / 1100) % 3 - 1;
  c.fillStyle = "#ffffff";
  c.fillRect(fx + 8, fy + 11, 4, 3);
  c.fillRect(fx + 16, fy + 11, 4, 3);
  c.fillStyle = s.dead ? "#a32828" : "#1a1c22";
  c.fillRect(fx + 9 + glance, fy + 11, 2, 3);
  c.fillRect(fx + 17 + glance, fy + 11, 2, 3);
  // Mouth (grimace on hurt, grin on pickup, calm otherwise)
  c.fillStyle = s.hurtFlash > 0.1 ? "#fff2e6" : "#5e2b24";
  c.fillRect(fx + 10, fy + 18, 8, s.hurtFlash > 0.1 ? 3 : 2);
}
