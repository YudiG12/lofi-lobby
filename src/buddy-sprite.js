// Three.js billboard sprite renderer for starter buddy Pokémon (PMDCollab/SpriteCollab sheets).
// Reuses Lucario's exact pixel-scale, per-row ground-foot calibration and 8-direction indexing,
// while sharing loaded HTMLImageElements across players so multiple trainers can pick the same buddy.
import * as THREE from "three";
import { buddyMeta } from "./buddies.js";

const TICK_MS = 1000 / 60;
// Compact pixel-scale matching the town's cats (~0.105 world units per sprite pixel),
// so 18-24 px starters stand knee-high (~1.9-2.5 world units) beside the trainer.
export const WORLD_PER_PIXEL = 0.105;
const ALPHA_MIN = 32;
// atan2 sectors: right, down-right, down, down-left, left, up-left, up, up-right
const DIRECTION_ROWS = [2, 1, 0, 7, 6, 5, 4, 3];

// Shared image + foot-row cache keyed by `/assets/buddies/<id>/<file>`
const sheetCache = new Map();

function loadSheetEntry(url, config) {
  let entry = sheetCache.get(url);
  if (entry) return entry;
  entry = { url, config, image: null, loaded: false, footRows: null, listeners: [] };
  const img = new Image();
  img.onload = () => {
    entry.image = img;
    entry.loaded = true;
    for (const fn of entry.listeners) fn(img);
    entry.listeners.length = 0;
  };
  img.onerror = () => {
    sheetCache.delete(url);
    for (const fn of entry.listeners) fn(null);
    entry.listeners.length = 0;
  };
  img.src = url;
  sheetCache.set(url, entry);
  return entry;
}

// frame: with it, the foot of that frame alone (PMD frames move up and down inside the sheet)
function footRowOf(entry, row, frame) {
  const { config, image } = entry;
  if (!entry.footRows) {
    if (!image?.width || !image?.height) return Math.floor(config.frameHeight * 0.72);
    try {
      const cv = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height });
      const ctx = cv.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(image, 0, 0);
      const pixels = ctx.getImageData(0, 0, image.width, image.height).data;
      const { frameWidth: fw, frameHeight: fh, columns, rows } = config;
      const x0 = Math.floor(fw * 0.2), x1 = Math.ceil(fw * 0.8);
      const footOf = (r, f) => {
        for (let y = fh - 1; y >= 0; y--) {
          const py = (r * fh + y) * image.width + f * fw;
          for (let x = x0; x < x1; x++) if (pixels[(py + x) * 4 + 3] >= ALPHA_MIN) return y;
        }
        return -1;
      };
      entry.footFrames = Array.from({ length: rows }, (_, r) => Array.from({ length: columns }, (_, f) => footOf(r, f)));
      entry.footRows = entry.footFrames.map((frames) => {
        const lowest = Math.max(...frames);
        return lowest >= 0 ? lowest : Math.floor(fh * 0.72);
      });
    } catch {
      return Math.floor(config.frameHeight * 0.72);
    }
  }
  const r = Math.min(row, entry.footRows.length - 1);
  const own = frame == null ? -1 : entry.footFrames[r][frame] ?? -1;
  return own >= 0 ? own : entry.footRows[r];
}

/**
 * Render a buddy's first idle front frame onto a small 32x32 canvas for UI pickers.
 * Cached once per buddy id.
 */
const iconCache = new Map();
export function buddyIcon(id) {
  const meta = buddyMeta(id);
  if (!meta) return Promise.resolve(null);
  if (!iconCache.has(meta.id)) {
    iconCache.set(meta.id, new Promise((done) => {
      const cfg = meta.anims.idle;
      const url = `/assets/buddies/${meta.id}/${cfg.file}`;
      const entry = loadSheetEntry(url, cfg);
      const draw = (img) => {
        if (!img) {
          iconCache.delete(meta.id);
          done(null);
          return;
        }
        const fw = cfg.frameWidth, fh = cfg.frameHeight;
        // Crop tight around opaque bounds of front frame (col 0, row 0) and center in 32x32
        const tmp = Object.assign(document.createElement("canvas"), { width: fw, height: fh });
        const tc = tmp.getContext("2d", { willReadFrequently: true });
        tc.drawImage(img, 0, 0, fw, fh, 0, 0, fw, fh);
        const data = tc.getImageData(0, 0, fw, fh).data;
        let x0 = fw, y0 = fh, x1 = -1, y1 = -1;
        for (let y = 0; y < fh; y++)
          for (let x = 0; x < fw; x++)
            if (data[(y * fw + x) * 4 + 3] >= ALPHA_MIN) {
              if (x < x0) x0 = x; if (x > x1) x1 = x;
              if (y < y0) y0 = y; if (y > y1) y1 = y;
            }
        const cv = Object.assign(document.createElement("canvas"), { width: 32, height: 32 });
        const ctx = cv.getContext("2d");
        ctx.imageSmoothingEnabled = false;
        if (x1 >= x0) {
          const bw = x1 - x0 + 1, bh = y1 - y0 + 1;
          const dx = Math.floor((32 - bw) / 2);
          const dy = Math.max(0, 29 - bh);
          ctx.drawImage(tmp, x0, y0, bw, bh, dx, dy, bw, bh);
        }
        done(cv);
      };
      if (entry.loaded && entry.image) draw(entry.image);
      else entry.listeners.push(draw);
    }));
  }
  return iconCache.get(meta.id);
}

/**
 * Create a self-contained Three.js buddy mesh + contact shadow for a player.
 * Caller supplies `litAround`, `useFeetDepth`, and `glowTexture` from main.js.
 * `id` is a buddy's id, or the same shape as a BUDDIES entry for any other Pokémon, with `base`
 * (the folder of its sheets) when they are not under /assets/buddies (the wild ones: src/wild.js), and
 * `perFrameFeet` to keep the feet of every frame on the ground (the caller then makes any jump).
 */
export function createBuddySprite(id, { litAround, useFeetDepth, glowTexture, outOfLampShadows }) {
  const meta = typeof id === "string" ? buddyMeta(id) : id;
  if (!meta) return null;

  let disposed = false;
  let pose = "idle";
  let directionRow = 0;
  let lastFrame = -1;
  let lastSheet = null;
  let lastRow = -1;
  let animTime = 0;
  const geometries = new Map();
  const sheets = {};

  for (const [poseName, cfg] of Object.entries(meta.anims)) {
    const url = `${meta.base ?? `/assets/buddies/${meta.id}`}/${cfg.file}`;
    const entry = loadSheetEntry(url, cfg);
    const texture = new THREE.Texture();
    texture.magFilter = texture.minFilter = THREE.NearestFilter;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.generateMipmaps = false;
    const bindImage = (img) => {
      if (disposed || !img) return;
      texture.image = img;
      texture.repeat.set(cfg.frameWidth / img.width, cfg.frameHeight / img.height);
      texture.needsUpdate = true;
      lastFrame = -1;
    };
    if (entry.loaded && entry.image) bindImage(entry.image);
    else entry.listeners.push(bindImage);
    sheets[poseName] = { cfg, entry, texture };
  }

  const geometryFor = (poseName, sheet, row, frame) => {
    const foot = footRowOf(sheet.entry, row, meta.perFrameFeet ? frame : undefined);
    const key = `${poseName}:${row}:${foot}`;
    let geo = geometries.get(key);
    if (!geo) {
      const { frameWidth: fw, frameHeight: fh } = sheet.cfg;
      geo = new THREE.PlaneGeometry(fw * WORLD_PER_PIXEL, fh * WORLD_PER_PIXEL);
      geo.translate(0, -(fh / 2 - (foot + 1)) * WORLD_PER_PIXEL, 0);
      geometries.set(key, geo);
    }
    return geo;
  };

  const initial = sheets.idle;
  const material = litAround(
    new THREE.MeshLambertMaterial({
      map: initial.texture,
      alphaTest: 0.5,
      transparent: false,
      side: THREE.DoubleSide,
    }),
  );
  const mesh = new THREE.Mesh(geometryFor("idle", initial, 0), material);
  mesh.customDepthMaterial = new THREE.MeshDepthMaterial({
    map: initial.texture,
    alphaTest: 0.5,
    depthPacking: THREE.RGBADepthPacking,
  });
  // Keep buddies out of point-light lamp shadow passes (like cats & owls) so they never leave
  // frozen ghost shadows under night lamps; sun/moon directional shadows remain active.
  let ownsDistanceMaterial = false;
  if (outOfLampShadows) {
    outOfLampShadows(mesh);
  } else {
    mesh.customDistanceMaterial = new THREE.MeshDistanceMaterial({
      map: initial.texture,
      alphaTest: 0.5,
    });
    ownsDistanceMaterial = true;
  }
  mesh.castShadow = true;
  mesh.receiveShadow = false;
  const feet = useFeetDepth(mesh);

  const shadowMat = new THREE.MeshBasicMaterial({
    map: glowTexture,
    color: 0,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
  });
  const shadowGeo = new THREE.CircleGeometry(0.44, 14);
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.renderOrder = 2;

  const setPose = (next) => {
    const safe = sheets[next] ? next : "idle";
    if (safe === pose) return;
    pose = safe;
    animTime = 0;
    lastFrame = -1;
    lastSheet = null;
    lastRow = -1;
    const sheet = sheets[pose];
    material.map = sheet.texture;
    material.needsUpdate = true;
    mesh.customDepthMaterial.map = sheet.texture;
    mesh.customDepthMaterial.needsUpdate = true;
    if (ownsDistanceMaterial) {
      mesh.customDistanceMaterial.map = sheet.texture;
      mesh.customDistanceMaterial.needsUpdate = true;
    }
  };

  const setDirection = (dx, dz) => {
    if (Math.abs(dx) < 0.001 && Math.abs(dz) < 0.001) return;
    const sector = (Math.round(Math.atan2(dz, dx) / (Math.PI / 4)) + 8) % 8;
    const next = DIRECTION_ROWS[sector];
    if (next !== directionRow) {
      directionRow = next;
      lastFrame = -1;
    }
  };

  const setFrame = (frame, sheet) => {
    const row = sheet.cfg.rows === 1 ? 0 : directionRow;
    if (frame === lastFrame && sheet === lastSheet && row === lastRow) return;
    const image = sheet.texture.image;
    if (!image?.width || !image?.height) return;
    lastFrame = frame;
    lastSheet = sheet;
    lastRow = row;
    const { frameWidth: fw, frameHeight: fh } = sheet.cfg;
    sheet.texture.repeat.set(fw / image.width, fh / image.height);
    sheet.texture.offset.set(
      (frame * fw) / image.width,
      1 - ((row + 1) * fh) / image.height,
    );
    mesh.geometry = geometryFor(pose, sheet, row, frame);
  };

  return {
    id: meta.id,
    mesh,
    shadow,
    feet,
    setPose,
    setDirection,
    update(dt, speedRatio = 1) {
      const sheet = sheets[pose];
      const durs = sheet.cfg.durations;
      const total = durs.reduce((sum, ticks) => sum + ticks * TICK_MS, 0);
      animTime = (animTime + dt * 1000 * speedRatio) % total;
      let elapsed = animTime;
      let frame = 0;
      while (frame < durs.length - 1) {
        const d = durs[frame] * TICK_MS;
        if (elapsed < d) break;
        elapsed -= d;
        frame++;
      }
      setFrame(frame, sheet);
    },
    setVisible(v) {
      mesh.visible = v;
      shadow.visible = v;
    },
    dispose() {
      disposed = true;
      for (const s of Object.values(sheets)) s.texture.dispose();
      for (const g of geometries.values()) g.dispose();
      geometries.clear();
      material.dispose();
      mesh.customDepthMaterial.dispose();
      if (ownsDistanceMaterial) mesh.customDistanceMaterial?.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
    },
  };
}
