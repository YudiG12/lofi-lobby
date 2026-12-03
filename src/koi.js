// Procedural pixel-art koi shoal & pond feeding renderer for the town pond and the Lago.
// Uses top-down 4-frame S-curve pixel-art sprites swimming gently just below the water surface,
// soft underwater shadows, arcing/floating food pellets, and pooled splash ripples via stones.splash.
import * as THREE from "three";
import {
  KOI_VARIETIES,
  CRUMB_FLIGHT_MS,
  createShoal,
  spawnFeedCrumbs,
  stepShoal,
} from "./koi-sim.js";

// Top-down koi pixel palettes (classic Japanese Nishikigoi patterns — vivid day & night!)
const PALETTES = {
  kohaku: { base: "#fff7eb", spot1: "#e63b2e", spot2: "#c7271c", fin: "#f7e8d4", eye: "#1b1c24" },
  sanke: { base: "#fff8ee", spot1: "#e6432e", spot2: "#222530", fin: "#f5e6d2", eye: "#1b1c24" },
  yamabuki: { base: "#f8cf46", spot1: "#ffea8a", spot2: "#d99a1e", fin: "#ffe99e", eye: "#1b1c24" },
  shusui: { base: "#d6ebff", spot1: "#eb5534", spot2: "#4b749f", fin: "#e8f3ff", eye: "#1b1c24" },
  tancho: { base: "#ffffff", spot1: "#e32d2d", spot2: "#e8eef5", fin: "#eef4fa", eye: "#1b1c24" },
  benigoi: { base: "#f26b29", spot1: "#ff9d42", spot2: "#c23b15", fin: "#ffc980", eye: "#1b1c24" },
};

// Draw one top-down 24x12 pixel-art koi facing +X with sinusoidal S-curve tail sway (`phase`)
function drawKoiFrame(variety, frameIdx) {
  const cv = Object.assign(document.createElement("canvas"), { width: 24, height: 12 });
  const c = cv.getContext("2d");
  const p = PALETTES[variety] || PALETTES.kohaku;
  // 4-frame smooth left-center-right-center S-wave
  const wave = [0, 1, 0, -1][frameIdx];

  const px = (x, y, col, w = 1, h = 1) => {
    c.fillStyle = col;
    c.fillRect(Math.round(x), Math.round(y), w, h);
  };

  // Translucent pectoral side fins fanning near the shoulders (x = 13..16)
  px(13, 2, p.fin, 3, 2);
  px(14, 1, p.fin, 2, 1);
  px(13, 8, p.fin, 3, 2);
  px(14, 10, p.fin, 2, 1);

  // Flowing forked tail fin swaying with wave (x = 1..6)
  const ty = 5 + wave * 1.4;
  px(1, ty - 2, p.fin, 2, 2);
  px(1, ty + 2, p.fin, 2, 2);
  px(3, ty - 1, p.fin, 3, 4);
  px(5, 5 + wave * 0.8, p.base, 2, 2);

  // Tapered koi spine & plump rounded body (x = 6..21)
  const bodySlices = [
    [6, 2, wave * 0.7],
    [7, 3, wave * 0.55],
    [8, 4, wave * 0.4],
    [9, 4, wave * 0.25],
    [10, 5, wave * 0.12],
    [11, 6, 0],
    [12, 6, 0],
    [13, 6, 0],
    [14, 6, 0],
    [15, 6, 0],
    [16, 6, 0],
    [17, 6, 0],
    [18, 5, 0],
    [19, 4, 0],
    [20, 4, 0],
    [21, 2, 0],
  ];
  for (const [x, h, off] of bodySlices) {
    const y0 = 6 - h / 2 + off;
    px(x, y0, p.base, 1, h);
  }

  // Classic dorsal koi markings per variety
  if (variety === "tancho") {
    // Crisp snow-white koi with iconic crimson crown dot on forehead
    px(17, 5, p.spot1, 3, 2);
    px(18, 4, p.spot1, 1, 4);
  } else if (variety === "kohaku") {
    px(16, 4, p.spot1, 4, 4);
    px(10, 4, p.spot1, 4, 4);
    px(11, 5, p.spot2, 2, 2);
  } else if (variety === "sanke") {
    px(16, 4, p.spot1, 4, 4);
    px(11, 4, p.spot1, 3, 3);
    px(13, 6, p.spot2, 2, 2);
    px(8, 5, p.spot2, 2, 2);
  } else if (variety === "shusui") {
    px(10, 5, p.spot2, 9, 2);
    px(13, 3, p.spot1, 4, 1);
    px(13, 8, p.spot1, 4, 1);
  } else {
    // Yamabuki gold / Benigoi orange warm dorsal sheen
    px(12, 4, p.spot1, 6, 4);
    px(8, 5, p.spot2, 4, 2);
  }

  // Dark tiny eyes near the snout
  px(19, 4, p.eye, 1, 1);
  px(19, 7, p.eye, 1, 1);

  const tex = new THREE.CanvasTexture(cv);
  tex.magFilter = tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Build shared 4-frame materials per koi variety once
let spriteCache = null;
function getKoiMaterials() {
  if (spriteCache) return spriteCache;
  spriteCache = {};
  for (const v of KOI_VARIETIES) {
    spriteCache[v] = [0, 1, 2, 3].map((f) => {
      const map = drawKoiFrame(v, f);
      return new THREE.MeshLambertMaterial({
        map,
        emissiveMap: map,
        emissive: 0xffffff,
        emissiveIntensity: 0.38,
        transparent: true,
        opacity: 0.92,
        alphaTest: 0.08,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
    });
  }
  return spriteCache;
}

const koiGeo = new THREE.PlaneGeometry(1.9, 0.95).rotateX(-Math.PI / 2);
const shadowGeo = new THREE.PlaneGeometry(1.75, 0.85).rotateX(-Math.PI / 2);
const crumbGeo = new THREE.BoxGeometry(0.18, 0.1, 0.18);
const holeGeo = new THREE.CircleGeometry(1.55, 22).rotateX(-Math.PI / 2);
const holeRimGeo = new THREE.RingGeometry(1.48, 1.76, 22).rotateX(-Math.PI / 2);

function createShadowTex() {
  const cv = Object.assign(document.createElement("canvas"), { width: 16, height: 8 });
  const c = cv.getContext("2d");
  c.fillStyle = "rgba(4, 10, 22, 0.65)";
  c.beginPath();
  c.ellipse(8, 4, 7, 3, 0, 0, Math.PI * 2);
  c.fill();
  const tex = new THREE.CanvasTexture(cv);
  tex.magFilter = tex.minFilter = THREE.NearestFilter;
  return tex;
}

/**
 * Create a 3D koi shoal + interactive food pellet renderer attached to `scene`.
 * Supports switching seamlessly between `lobby` (town pond) and `lago` (mountain lake).
 * @param {THREE.Scene} scene
 * @param {{ waterY: (x: number, z: number) => number | null, isWater: (x: number, z: number) => boolean, splash: (x: number, y: number, z: number, big: boolean) => void }} deps
 */
export function createKoiShoal(scene, { waterY, isWater, splash }) {
  const root = new THREE.Group();
  root.name = "KoiShoal";
  scene.add(root);

  const mats = getKoiMaterials();
  const shadowMat = new THREE.MeshBasicMaterial({
    map: createShadowTex(),
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
  });
  const crumbMat = new THREE.MeshLambertMaterial({
    color: "#f2c66d",
    emissive: "#d99a38",
    emissiveIntensity: 0.42,
  });
  const holeMat = new THREE.MeshBasicMaterial({
    color: "#071f44",
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
  });
  const holeRimMat = new THREE.MeshBasicMaterial({
    color: "#cde6ff",
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });

  // Per-scene shoal instances (created lazily when entering lobby or lago)
  const shoals = new Map();
  let activeScene = null;
  let sceneWaterY = null;
  let lastIce = -1;
  let lastNight = -1;
  let fishMeshes = [];
  const crumbPool = [];
  const activeCrumbMeshes = new Map();
  const liveIds = new Set();
  const iceHoles = []; // { x, z, openAt, closeAt, group }

  // Reused simulation callback options (zero per-frame allocations)
  const simOpts = {
    isWater,
    frozen: false,
    onLand(lx, lz) {
      if (sceneWaterY !== null) splash(lx, sceneWaterY, lz, false);
    },
    onNibble(nx, nz) {
      if (sceneWaterY !== null) splash(nx, sceneWaterY, nz, false);
    },
    onWake(wx, wz) {
      if (sceneWaterY !== null && !simOpts.frozen) splash(wx, sceneWaterY, wz, false);
    },
  };

  function getCrumbMesh() {
    const m = crumbPool.pop() ?? new THREE.Mesh(crumbGeo, crumbMat);
    m.renderOrder = 10;
    return m;
  }

  function clearMeshes() {
    for (const pair of fishMeshes) {
      pair.mesh.removeFromParent();
      pair.shadow.removeFromParent();
    }
    fishMeshes = [];
    for (const m of activeCrumbMeshes.values()) {
      m.removeFromParent();
      crumbPool.push(m);
    }
    activeCrumbMeshes.clear();
    for (const h of iceHoles.splice(0)) h.group.removeFromParent();
  }

  function rebuildFishMeshes(shoal) {
    clearMeshes();
    for (const k of shoal.fish) {
      const m = new THREE.Mesh(koiGeo, mats[k.variety][0]);
      m.scale.setScalar(k.size);
      m.renderOrder = 9;
      const sh = new THREE.Mesh(shadowGeo, shadowMat);
      sh.scale.setScalar(k.size);
      sh.renderOrder = 8;
      root.add(sh, m);
      fishMeshes.push({ koi: k, mesh: m, shadow: sh });
    }
  }

  /** Activate (or initialize) the koi shoal for `sceneId`, or hide it in indoor/dry scenes. */
  function setScene(sceneId, anchors, count = 9, seed = 42) {
    if (!anchors || !anchors.length) {
      if (activeScene === null && !root.visible) return;
      const prev = activeScene ? shoals.get(activeScene) : null;
      if (prev) prev.crumbs.length = 0;
      activeScene = null;
      sceneWaterY = null;
      root.visible = false;
      clearMeshes();
      return;
    }
    root.visible = true;
    if (activeScene === sceneId && shoals.has(sceneId) && fishMeshes.length) return;
    const prev = activeScene ? shoals.get(activeScene) : null;
    if (prev) prev.crumbs.length = 0;
    activeScene = sceneId;
    sceneWaterY = null;
    let shoal = shoals.get(sceneId);
    if (!shoal) {
      shoal = createShoal({ count, anchors, seed, isWater });
      shoals.set(sceneId, shoal);
    } else {
      shoal.crumbs.length = 0;
    }
    rebuildFishMeshes(shoal);
  }

  /** Toss a handful of food pellets from `from` onto open water around `(x, z)`. */
  function feed(from, x, z, now = performance.now()) {
    const shoal = activeScene ? shoals.get(activeScene) : null;
    if (!shoal) return;
    const spawned = spawnFeedCrumbs(shoal, {
      from,
      target: { x, z },
      now,
      count: 6,
      isWater,
    });
    if (!spawned.length) return;
    // Record a winter ice-feeding hole at (x, z) — rendered smoothly only when the water is frozen!
    const existing = iceHoles.find((h) => Math.hypot(h.x - x, h.z - z) < 2.2);
    if (existing) {
      existing.closeAt = Math.max(existing.closeAt, now + CRUMB_FLIGHT_MS + 14500);
    } else {
      const g = new THREE.Group();
      const hole = new THREE.Mesh(holeGeo, holeMat);
      hole.renderOrder = 7;
      const rim = new THREE.Mesh(holeRimGeo, holeRimMat);
      rim.position.y = 0.004;
      rim.renderOrder = 7;
      g.add(hole, rim);
      g.visible = false;
      root.add(g);
      iceHoles.push({ x, z, openAt: now + CRUMB_FLIGHT_MS - 60, closeAt: now + CRUMB_FLIGHT_MS + 14500, group: g });
      if (iceHoles.length > 6) iceHoles.shift().group.removeFromParent();
    }
  }

  /** Per-frame simulation & visual update. */
  function update(dt, now, { frozen = false, ice = 0, night = 0.5 } = {}) {
    if (!activeScene || !root.visible) return;
    const shoal = shoals.get(activeScene);
    if (!shoal) return;

    // Resolve the scene's flat water height once per scene (zero per-frame raycasts!)
    if (sceneWaterY === null) {
      for (const a of shoal.anchors) {
        const y = waterY(a.x, a.z);
        if (y !== null) {
          sceneWaterY = y;
          break;
        }
      }
      if (sceneWaterY === null) return;
    }

    simOpts.frozen = frozen;
    stepShoal(shoal, dt, now, simOpts);

    // Update winter ice-feeding holes (open cleanly around tossed pellets, refreeze once crumbs are gone)
    for (let i = iceHoles.length - 1; i >= 0; i--) {
      const h = iceHoles[i];
      const hasCrumbs = shoal.crumbs.some((c) => Math.hypot(c.x - h.x, c.z - h.z) < 2.4);
      if (!hasCrumbs && now > h.openAt + 1200) h.closeAt = Math.min(h.closeAt, now + 1800);
      if (now > h.closeAt) {
        h.group.removeFromParent();
        iceHoles.splice(i, 1);
        continue;
      }
      const showHole = ice > 0.15 && now >= h.openAt;
      h.group.visible = showHole;
      if (showHole) {
        const openU = Math.min(1, (now - h.openAt) / 280);
        const closeU = Math.min(1, (h.closeAt - now) / 600);
        const s = Math.max(0.01, openU * closeU);
        h.group.position.set(h.x, sceneWaterY + 0.022, h.z);
        h.group.scale.set(s, 1, s);
      }
    }

    // Soft underwater glow at night, remaining clearly visible gliding beneath winter ice (update only on change)
    if (Math.abs(ice - lastIce) > 0.005 || Math.abs(night - lastNight) > 0.005) {
      lastIce = ice;
      lastNight = night;
      const koiOpacity = 0.92 * (1 - ice * 0.28);
      const emissiveBoost = 0.28 + night * 0.28;
      for (const v of KOI_VARIETIES) {
        for (const m of mats[v]) {
          m.opacity = koiOpacity;
          m.emissiveIntensity = emissiveBoost;
        }
      }
      shadowMat.opacity = 0.26 * (1 - ice * 0.65);
    }

    // Update koi meshes & shadows
    for (const { koi: k, mesh, shadow } of fishMeshes) {
      mesh.visible = true;
      shadow.visible = true;
      const frame = Math.floor((k.phase / (Math.PI * 2)) * 4) & 3;
      const targetMat = mats[k.variety][frame];
      if (mesh.material !== targetMat) mesh.material = targetMat;
      // PlaneGeometry rotated -PI/2 around X faces +X at rotation.y = 0, so -k.angle aligns +X with (cos(a), sin(a))!
      const sway = Math.sin(k.phase) * (0.06 + k.excited * 0.05);
      mesh.position.set(k.x, sceneWaterY + 0.035, k.z);
      mesh.rotation.y = -k.angle + sway;
      shadow.position.set(k.x + 0.16, sceneWaterY + 0.015, k.z + 0.16);
      shadow.rotation.y = -k.angle + sway;
    }

    // Sync flying & floating food pellet meshes (zero allocations when idle)
    if (shoal.crumbs.length || activeCrumbMeshes.size) {
      liveIds.clear();
      for (const c of shoal.crumbs) {
        liveIds.add(c.id);
        let m = activeCrumbMeshes.get(c.id);
        if (!m) {
          m = getCrumbMesh();
          root.add(m);
          activeCrumbMeshes.set(c.id, m);
        }
        if (c.air) {
          const u = Math.max(0, Math.min(1, (now - c.bornAt) / Math.max(1, c.landAt - c.bornAt)));
          const arc = 4 * 1.45 * u * (1 - u);
          m.position.set(
            c.fromX + (c.x - c.fromX) * u,
            c.fromY + (sceneWaterY + 0.05 - c.fromY) * u + arc,
            c.fromZ + (c.z - c.fromZ) * u,
          );
          m.rotation.set(u * 6, u * 4, 0);
        } else {
          const bob = Math.sin(now * 0.005 + c.bobPhase) * 0.025;
          m.position.set(c.x, sceneWaterY + 0.05 + bob, c.z);
          m.rotation.set(0, c.bobPhase, 0);
        }
      }
      for (const [id, m] of activeCrumbMeshes) {
        if (!liveIds.has(id)) {
          m.removeFromParent();
          crumbPool.push(m);
          activeCrumbMeshes.delete(id);
        }
      }
    }
  }

  return { setScene, feed, update, root };
}
