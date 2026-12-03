// Outdoor Japanese Mountain Onsen (Fontes Termais) & open-front Ryokan Rental Bathhouse.
// Turquoise caustic hot springs with rising steam, wooden kakehi waterfall chute, golden
// bamboo privacy fences (takegaki), crimson Japanese maples (momiji), arched red footbridge
// (taikobashi), stone tōrō lanterns, and a cozy walk-in Ryokan lounge.
import * as THREE from "three";
import {
  ONSEN_BOUNDS,
  ONSEN_POOLS,
  ONSEN_STREAM,
  ONSEN_BRIDGE,
  ONSEN_RYOKAN,
  ONSEN_BOARD,
  ONSEN_TORII,
  ONSEN_SOLIDS,
  ONSEN_MAPLES,
  ONSEN_BAMBOO_CLUSTERS,
  ONSEN_SEATS,
  ONSEN_WATER_Y,
  ONSEN_FLOOR_LANTERNS,
  isOnsenBlocked,
  onsenGroundY,
} from "./onsen-layout.js";

// ---- Procedural pixel-art textures (crisp NearestFilter, zero external assets) ----

function makeCanvasTex(w, h, draw, repeatX = 1, repeatY = 1) {
  const cv = Object.assign(document.createElement("canvas"), { width: w, height: h });
  draw(cv.getContext("2d"), w, h);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}

function onsenWaterTexture() {
  return makeCanvasTex(
    64,
    64,
    (c, w, h) => {
      c.fillStyle = "#1d9699";
      c.fillRect(0, 0, w, h);
      // Organic turquoise mineral pools + glowing caustic stone-cell web (inspired by reference photos)
      const cells = [
        [10, 12, 11], [32, 10, 12], [52, 16, 10],
        [18, 34, 13], [44, 34, 12], [6, 52, 11],
        [30, 54, 12], [54, 52, 11],
      ];
      for (const [cx, cy, r] of cells) {
        c.fillStyle = "#29b5b3";
        c.beginPath();
        c.arc(cx, cy, r, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = "rgba(182, 255, 246, 0.55)";
        c.lineWidth = 2;
        c.beginPath();
        c.arc(cx, cy, r + 1, 0, Math.PI * 2);
        c.stroke();
      }
      // Subtle bright caustic glints
      c.fillStyle = "rgba(225, 255, 252, 0.72)";
      for (let i = 0; i < 24; i++) {
        const x = (i * 19 + 5) % w;
        const y = (i * 29 + 11) % h;
        c.fillRect(x, y, 3, 1);
      }
    },
    6,
    5,
  );
}

function bambooFenceTexture(repeatX = 8, repeatY = 1) {
  return makeCanvasTex(
    64,
    64,
    (c, w, h) => {
      // Warm honey-gold vertical bamboo culms (takegaki)
      const cols = ["#cfa256", "#dfb569", "#ba8d43", "#d6aa5c"];
      for (let x = 0; x < w; x += 4) {
        c.fillStyle = cols[(x >> 2) % cols.length];
        c.fillRect(x, 0, 3, h);
        c.fillStyle = "#7a5824";
        c.fillRect(x + 3, 0, 1, h);
        // Subtle vertical bamboo node rings
        const nodeY = ((x * 7) % 44) + 10;
        c.fillStyle = "#916b2e";
        c.fillRect(x, nodeY, 3, 1);
      }
      // Three horizontal split-bamboo cross rails with dark rope ties
      for (const ry of [12, 34, 54]) {
        c.fillStyle = "#b5853b";
        c.fillRect(0, ry, w, 4);
        c.fillStyle = "#e6c178";
        c.fillRect(0, ry, w, 1);
        c.fillStyle = "#6e4d1e";
        c.fillRect(0, ry + 3, w, 1);
        // Black hemp rope knots
        c.fillStyle = "#211912";
        for (const kx of [8, 28, 48]) {
          c.fillRect(kx, ry - 1, 3, 6);
        }
      }
    },
    repeatX,
    repeatY,
  );
}

function flagstoneTexture(repeatX = 14, repeatY = 12) {
  return makeCanvasTex(
    64,
    64,
    (c, w, h) => {
      c.fillStyle = "#3f4940"; // mossy stone seams
      c.fillRect(0, 0, w, h);
      const stones = [
        [2, 2, 28, 18, "#6a6f75"], [32, 2, 30, 20, "#767c82"],
        [2, 22, 18, 20, "#63686e"], [22, 24, 24, 18, "#72787e"], [48, 24, 14, 18, "#666b72"],
        [2, 44, 26, 18, "#747980"], [30, 44, 32, 18, "#676d73"],
      ];
      for (const [x, y, sw, sh, col] of stones) {
        c.fillStyle = col;
        c.fillRect(x, y, sw, sh);
        c.fillStyle = "rgba(255,255,255,0.08)";
        c.fillRect(x, y, sw, 2);
        c.fillStyle = "rgba(0,0,0,0.12)";
        c.fillRect(x, y + sh - 2, sw, 2);
      }
    },
    repeatX,
    repeatY,
  );
}

function cedarWoodTexture(repeatX = 6, repeatY = 3) {
  return makeCanvasTex(
    64,
    64,
    (c, w, h) => {
      const shades = ["#9b683e", "#aa7549", "#8a5a34", "#9f6c41"];
      for (let y = 0; y < h; y += 8) {
        c.fillStyle = shades[(y >> 3) % shades.length];
        c.fillRect(0, y, w, 7);
        c.fillStyle = "#523219";
        c.fillRect(0, y + 7, w, 1);
      }
    },
    repeatX,
    repeatY,
  );
}

function tatamiTexture() {
  return makeCanvasTex(
    64,
    64,
    (c, w, h) => {
      c.fillStyle = "#b5bd7d";
      c.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 2) {
        c.fillStyle = y % 4 === 0 ? "#a9b370" : "#c1c88b";
        c.fillRect(0, y, w, 1);
      }
      // Classic dark emerald cloth border (heri)
      c.fillStyle = "#2b4a3a";
      c.fillRect(0, 0, w, 4);
      c.fillRect(0, h - 4, w, 4);
      c.fillRect(0, 0, 3, h);
      c.fillRect(w - 3, 0, 3, h);
    },
    3,
    2,
  );
}

function shojiTexture() {
  return makeCanvasTex(
    64,
    64,
    (c, w, h) => {
      c.fillStyle = "#f7ead0";
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#6e4729";
      for (let x = 0; x < w; x += 16) c.fillRect(x, 0, 2, h);
      for (let y = 0; y < h; y += 16) c.fillRect(0, y, w, 2);
      c.fillRect(0, h - 12, w, 12); // lower wooden kickboard
    },
    4,
    1,
  );
}

function norenTexture() {
  return makeCanvasTex(64, 48, (c, w, h) => {
    c.fillStyle = "#223c6b";
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#16284a";
    c.fillRect(0, 0, w, 4);
    // Iconic Japanese Onsen mark (♨ — steam bowl + 3 wavy rising steam lines) in crisp cream
    c.strokeStyle = "#f7eedb";
    c.lineWidth = 3;
    c.beginPath();
    c.arc(w / 2, 33, 12, 0.15, Math.PI - 0.15);
    c.stroke();
    for (const sx of [w / 2 - 7, w / 2, w / 2 + 7]) {
      c.fillStyle = "#f7eedb";
      c.fillRect(sx - 1, 12, 2, 5);
      c.fillRect(sx, 17, 2, 5);
      c.fillRect(sx - 1, 22, 2, 5);
    }
  });
}

function steamTexture() {
  return makeCanvasTex(32, 32, (c) => {
    c.clearRect(0, 0, 32, 32);
    const puffs = [
      [16, 16, 10, "rgba(235, 250, 255, 0.24)"],
      [12, 18, 8, "rgba(245, 252, 255, 0.28)"],
      [20, 14, 7, "rgba(245, 252, 255, 0.22)"],
      [16, 16, 5, "rgba(255, 255, 255, 0.26)"],
    ];
    for (const [x, y, r, col] of puffs) {
      c.fillStyle = col;
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.fill();
    }
  });
}

function ryokanSignTexture() {
  return makeCanvasTex(256, 56, (c, w, h) => {
    c.fillStyle = "#3a2414";
    c.fillRect(0, 0, w, h);
    c.strokeStyle = "#d9b066";
    c.lineWidth = 3;
    c.strokeRect(5, 5, w - 10, h - 10);
    c.fillStyle = "#f7e7c4";
    c.font = "bold 22px Georgia, serif";
    c.textAlign = "center";
    c.textBaseline = "middle";
    c.fillText("ONSEN · RYOKAN", w / 2, h / 2 + 1, w - 28);
  });
}

/**
 * Town signpost at the east end of Main Street pointing into the mountain Onsen.
 * @param {THREE.Object3D} parent
 */
export function createOnsenSign(parent) {
  const g = new THREE.Group();
  g.name = "OnsenSign";
  const wood = new THREE.MeshLambertMaterial({ color: "#7a4a2a", flatShading: true });
  const red = new THREE.MeshLambertMaterial({ color: "#b83227", flatShading: true });
  const board = new THREE.MeshLambertMaterial({ color: "#d6b072", flatShading: true });
  const glow = new THREE.MeshBasicMaterial({ color: "#ffcf73" });

  const add = (geo, mat, x, y, z, rz = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.z = rz;
    m.castShadow = m.receiveShadow = true;
    g.add(m);
    return m;
  };
  add(new THREE.BoxGeometry(0.28, 3.6, 0.28), wood, 0, 1.8, 0);
  add(new THREE.BoxGeometry(2.1, 0.2, 0.36), red, 0.15, 3.55, 0);
  add(new THREE.BoxGeometry(2.3, 0.8, 0.16), board, 0.25, 2.75, 0.12);
  // Tiny hanging paper chōchin lantern on the signpost arm
  add(new THREE.BoxGeometry(0.42, 0.56, 0.42), glow, 1.0, 2.95, 0.18).castShadow = false;
  add(new THREE.BoxGeometry(0.46, 0.08, 0.46), red, 1.0, 3.25, 0.18);
  add(new THREE.BoxGeometry(0.46, 0.08, 0.46), red, 1.0, 2.65, 0.18);

  const light = new THREE.PointLight("#ffbe6b", 0, 10, 1.6);
  light.position.set(1.0, 2.9, 0.4);
  light.castShadow = false;
  g.add(light);

  parent.add(g);
  return { root: g, light };
}

/**
 * Build the spacious outdoor Japanese Mountain Onsen sanctuary + open-front Ryokan Rental Cabin.
 * Matches the `worldOf` scene interface used by `src/main.js` (group, walk, box, water, seats,
 * seatBoxes, board, fireflies, blocked, update, dispose).
 */
export function createOnsen(kit = {}) {
  const group = new THREE.Group();
  group.name = "Onsen";
  const own = [];
  const keep = (x) => (own.push(x), x);

  const waterTex = keep(onsenWaterTexture());
  const bambooTex = keep(bambooFenceTexture(10, 1));
  const bambooShortTex = keep(bambooFenceTexture(5, 1));
  const stoneFloorTex = keep(flagstoneTexture(16, 14));
  const cedarTex = keep(cedarWoodTexture(6, 3));
  const tatamiTex = keep(tatamiTexture());
  const shojiTex = keep(shojiTexture());
  const norenTex = keep(norenTexture());
  const steamTex = keep(steamTexture());
  const signTex = keep(ryokanSignTexture());

  const lambert = (color, extra = {}) => keep(new THREE.MeshLambertMaterial({ color, flatShading: true, ...extra }));
  const matGround = lambert("#3d593a"); // lush mountain moss outer apron
  const matStoneFloor = keep(new THREE.MeshLambertMaterial({ map: stoneFloorTex }));
  const matRock = lambert("#5a5f66");
  const matRockDark = lambert("#3f444c");
  const matMoss = lambert("#486e3e");
  const matBambooFence = keep(new THREE.MeshLambertMaterial({ map: bambooTex }));
  const matBambooShort = keep(new THREE.MeshLambertMaterial({ map: bambooShortTex }));
  const matBambooStalk = lambert("#4d8a3c");
  const matBambooLeaf = lambert("#66ab4b");
  const matWoodDark = lambert("#4d2f1a");
  const matWood = lambert("#7d4f2c");
  const matCedar = keep(new THREE.MeshLambertMaterial({ map: cedarTex }));
  const matTatami = keep(new THREE.MeshLambertMaterial({ map: tatamiTex }));
  const matRoof = lambert("#2c323d");
  const matVermilion = lambert("#c43628");
  const matBrass = lambert("#dba948");
  const matShoji = keep(new THREE.MeshLambertMaterial({ map: shojiTex, emissive: "#ffb866", emissiveIntensity: 0.35 }));
  const matNoren = keep(new THREE.MeshLambertMaterial({ map: norenTex, side: THREE.DoubleSide }));
  const matSign = keep(new THREE.MeshLambertMaterial({ map: signTex, emissiveMap: signTex, emissive: "#ffe5b5", emissiveIntensity: 0.45 }));
  const matLanternGlow = keep(new THREE.MeshBasicMaterial({ color: "#ffe194" }));
  const matChochin = keep(new THREE.MeshBasicMaterial({ color: "#ff6640" }));
  const matWater = keep(
    new THREE.MeshLambertMaterial({
      map: waterTex,
      emissive: "#156e75",
      emissiveIntensity: 0.45,
      transparent: true,
      opacity: 0.9,
    }),
  );
  const matPoolBed = lambert("#10444d");
  const matFoam = keep(new THREE.MeshBasicMaterial({ color: "#e8fffd", transparent: true, opacity: 0.85 }));
  const matMaple1 = lambert("#c9382b");
  const matMaple2 = lambert("#e05336");
  const matMaple3 = lambert("#9e221b");
  const matCushion1 = lambert("#9e3333");
  const matCushion2 = lambert("#c9933a");
  const matTowelWhite = lambert("#f2eee4");
  const matTowelBlue = lambert("#5d8ab8");
  const matYukata = lambert("#3b5578");
  const matTeapot = lambert("#2e3836");
  const matYuzu = lambert("#f2be35");
  const matSteam = keep(new THREE.SpriteMaterial({ map: steamTex, transparent: true, opacity: 0.55, depthWrite: false }));

  const addBox = (w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0, shadow = true) => {
    const m = new THREE.Mesh(keep(new THREE.BoxGeometry(w, h, d)), mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = shadow;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };
  const addCyl = (rt, rb, h, segs, mat, x, y, z, rx = 0, ry = 0, rz = 0, shadow = true) => {
    const m = new THREE.Mesh(keep(new THREE.CylinderGeometry(rt, rb, h, segs)), mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, ry, rz);
    m.castShadow = shadow;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };

  // ---- 1. Ground Apron + Flagstone Sanctuary Terrace ----
  const outerGround = addBox(160, 0.6, 130, matGround, 0, -0.35, 0, 0, 0, 0, false);
  const terrace = addBox(74, 0.14, 60, matStoneFloor, -0.5, -0.07, -0.5, 0, 0, 0, false);
  // West entrance flagstone road connecting seamlessly back to Lofi Lobby
  addBox(16, 0.14, 8.6, matStoneFloor, -42, -0.07, 1.5, 0, 0, 0, false);
  const walk = [outerGround, terrace];

  // ---- 2. Turquoise Thermal Pools, Warm Stream & Natural Rock Rims ----
  const waterMeshes = [];
  for (const p of ONSEN_POOLS) {
    // Deep teal basin bed
    const bed = new THREE.Mesh(keep(new THREE.CylinderGeometry(1, 1, 0.2, 24)), matPoolBed);
    bed.scale.set(p.rx + 0.4, 1, p.rz + 0.4);
    bed.position.set(p.x, -0.22, p.z);
    bed.receiveShadow = true;
    group.add(bed);

    // Shimmering turquoise caustic hot-spring water surface
    const surf = new THREE.Mesh(keep(new THREE.CylinderGeometry(1, 1, 0.08, 24)), matWater);
    surf.scale.set(p.rx, 1, p.rz);
    surf.position.set(p.x, 0.06, p.z);
    surf.receiveShadow = true;
    group.add(surf);
    waterMeshes.push(surf);

    // Natural mossy river-stone rim hugging the pool perimeter (kept low & outward so soaking heads stay wide open!)
    const count = Math.round((p.rx + p.rz) * 2.4);
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2;
      const rx = p.x + Math.cos(ang) * (p.rx + 0.65);
      const rz = p.z + Math.sin(ang) * (p.rz + 0.65);
      // Leave clean opening where the warm stream joins the two pools and where the waterfall chute pours in
      if (rx > ONSEN_STREAM.minX - 0.8 && rx < ONSEN_STREAM.maxX + 0.8 && rz > ONSEN_STREAM.minZ - 0.5 && rz < ONSEN_STREAM.maxZ + 0.5) {
        continue;
      }
      if (p.id === "main-pool" && Math.hypot(rx - -12.3, rz - 0.7) < 2.3) continue;
      const s = 0.62 + ((i * 7) % 4) * 0.14;
      const rock = new THREE.Mesh(keep(new THREE.DodecahedronGeometry(s, 0)), i % 3 === 0 ? matRockDark : matRock);
      rock.position.set(rx, 0.14 + (i % 3) * 0.08, rz);
      rock.scale.set(1.18, 0.56, 1.08);
      rock.rotation.set(i * 0.4, i * 0.9, i * 0.2);
      rock.castShadow = rock.receiveShadow = true;
      group.add(rock);
    }
  }

  // Connecting warm turquoise stream between Main Pool & Maple Cove
  const streamW = ONSEN_STREAM.maxX - ONSEN_STREAM.minX;
  const streamD = ONSEN_STREAM.maxZ - ONSEN_STREAM.minZ;
  const streamCx = (ONSEN_STREAM.minX + ONSEN_STREAM.maxX) / 2;
  const streamCz = (ONSEN_STREAM.minZ + ONSEN_STREAM.maxZ) / 2;
  addBox(streamW, 0.16, streamD, matPoolBed, streamCx, -0.18, streamCz, 0, 0, 0, false);
  const streamWater = addBox(streamW, 0.08, streamD, matWater, streamCx, 0.06, streamCz, 0, 0, 0, false);
  waterMeshes.push(streamWater);
  // Natural mossy pebbles & boulders softening the stream ends & banks (skipping bridge zone z ∈ [5.4, 10.2])
  const streamRocks = [
    [10.2, -1.6, 0.95], [11.9, -1.8, 1.05], [13.7, -1.5, 0.9],
    [10.1, 15.6, 0.95], [12.0, 15.8, 1.1], [13.8, 15.5, 0.9],
    [9.6, 0.6, 0.72], [9.6, 3.2, 0.68], [9.6, 12.6, 0.74],
    [14.4, 0.8, 0.7], [14.4, 3.4, 0.72], [14.4, 12.8, 0.72],
  ];
  for (let i = 0; i < streamRocks.length; i++) {
    const [rx, rz, rs] = streamRocks[i];
    const rock = new THREE.Mesh(keep(new THREE.DodecahedronGeometry(rs, 0)), i % 2 === 0 ? matRock : matRockDark);
    rock.position.set(rx, 0.16, rz);
    rock.scale.set(1.2, 0.62, 1.1);
    rock.rotation.set(i * 0.3, i * 0.8, 0);
    rock.castShadow = rock.receiveShadow = true;
    group.add(rock);
  }
  walk.push(...waterMeshes);

  // ---- 3. Rock Waterfall & Wooden Kakehi Chute ----
  // Natural boulder cradle hugging the northwest pool rim with an open-top U-shaped wooden chute
  // extending cleanly over the turquoise water so the falling stream & foam land 100% in the pool
  const wfX = -13.5;
  const wfZ = -0.5;
  const rockParts = [
    [-0.55, 1.15, -0.55, 1.75, 1.4, 1.65],
    [-1.4, 1.65, -1.0, 1.45, 1.8, 1.35],
    [1.0, 0.68, -0.9, 1.2, 0.9, 1.1],
    [-1.0, 0.68, 0.9, 1.2, 0.85, 1.1],
  ];
  for (let i = 0; i < rockParts.length; i++) {
    const [dx, dy, dz, sx, sy, sz] = rockParts[i];
    const b = new THREE.Mesh(keep(new THREE.DodecahedronGeometry(1, 0)), i % 2 === 0 ? matRockDark : matRock);
    b.position.set(wfX + dx, dy, wfZ + dz);
    b.scale.set(sx, sy, sz);
    b.castShadow = b.receiveShadow = true;
    group.add(b);
  }
  // Open-top wooden kakehi trough (nested yaw -> gentle forward pitch so zero corners poke through rocks)
  const kakehiGroup = new THREE.Group();
  kakehiGroup.position.set(wfX + 1.05, 1.02, wfZ + 1.05);
  kakehiGroup.rotation.y = Math.PI / 4;
  const kakehiPitch = new THREE.Group();
  kakehiPitch.rotation.x = 0.14;
  const addChutePart = (w, h, d, mat, x, y, z, shadow = true) => {
    const m = new THREE.Mesh(keep(new THREE.BoxGeometry(w, h, d)), mat);
    m.position.set(x, y, z);
    m.castShadow = shadow;
    m.receiveShadow = true;
    kakehiPitch.add(m);
    return m;
  };
  addChutePart(1.24, 0.14, 2.05, matCedar, 0, 0, 0); // trough floor
  addChutePart(0.14, 0.44, 2.05, matWood, -0.55, 0.22, 0); // left side plank
  addChutePart(0.14, 0.44, 2.05, matWood, 0.55, 0.22, 0); // right side plank
  addChutePart(0.94, 0.08, 1.95, matFoam, 0, 0.12, 0.05, false); // flowing spring water inside trough
  kakehiGroup.add(kakehiPitch);
  // Falling water ribbon pouring cleanly from the front lip straight into the splash ring
  const waterRibbon = new THREE.Mesh(keep(new THREE.BoxGeometry(0.82, 0.98, 0.18)), matFoam);
  waterRibbon.position.set(0, -0.46, 1.18);
  waterRibbon.rotation.x = -0.22;
  kakehiGroup.add(waterRibbon);
  group.add(kakehiGroup);
  const splashRing = addCyl(1.05, 1.15, 0.05, 14, matFoam, wfX + 2.0, 0.115, wfZ + 2.0, 0, 0, 0, false);

  // Floating hinoki sake/tea trays & golden yuzu fruits bobbing in the hot springs!
  const floaters = [];
  const traySpots = [
    [-7.5, 5.2], [-0.8, 8.8], [24.2, 8.5],
  ];
  for (const [fx, fz] of traySpots) {
    const tray = new THREE.Group();
    tray.position.set(fx, 0.12, fz);
    const board = new THREE.Mesh(keep(new THREE.BoxGeometry(1.1, 0.1, 0.85)), matCedar);
    tray.add(board);
    const carafe = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.11, 0.16, 0.45, 7)), matTowelWhite);
    carafe.position.set(-0.22, 0.26, 0);
    const cup = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.1, 0.08, 0.18, 7)), matTowelBlue);
    cup.position.set(0.24, 0.14, 0.12);
    tray.add(carafe, cup);
    tray.userData = { baseY: 0.12, phase: fx * 0.7 + fz };
    group.add(tray);
    floaters.push(tray);
  }
  const yuzuSpots = [
    [-9.2, 8.5], [-4.8, 3.2], [1.4, 5.4], [-2.5, 10.2], [26.4, 10.8], [27.2, 7.2],
  ];
  for (const [yx, yz] of yuzuSpots) {
    const yuzu = new THREE.Mesh(keep(new THREE.SphereGeometry(0.22, 7, 6)), matYuzu);
    yuzu.position.set(yx, 0.11, yz);
    yuzu.userData = { baseY: 0.11, phase: yx + yz * 1.3 };
    group.add(yuzu);
    floaters.push(yuzu);
  }

  // ---- 4. Arched Vermilion Wooden Footbridge (Taikobashi) ----
  const bridgeSegs = 10;
  const bLen = ONSEN_BRIDGE.maxX - ONSEN_BRIDGE.minX;
  const bWidth = ONSEN_BRIDGE.maxZ - ONSEN_BRIDGE.minZ;
  const bCz = (ONSEN_BRIDGE.minZ + ONSEN_BRIDGE.maxZ) / 2;
  for (let i = 0; i < bridgeSegs; i++) {
    const u0 = i / bridgeSegs;
    const u1 = (i + 1) / bridgeSegs;
    const um = (u0 + u1) / 2;
    const x = ONSEN_BRIDGE.minX + um * bLen;
    const y = 0.25 + Math.sin(um * Math.PI) * 1.15;
    const slope = Math.cos(um * Math.PI) * (Math.PI * 1.15 / bLen);
    const plank = addBox(bLen / bridgeSegs + 0.12, 0.22, bWidth, matWood, x, y - 0.11, bCz, 0, 0, slope);
    walk.push(plank);
    // Vermilion side guardrails + posts with golden brass finials
    for (const side of [-1, 1]) {
      const rz = bCz + side * (bWidth / 2 + 0.08);
      addBox(bLen / bridgeSegs + 0.15, 0.18, 0.16, matVermilion, x, y + 1.05, rz, 0, 0, slope);
      addBox(bLen / bridgeSegs + 0.15, 0.12, 0.12, matVermilion, x, y + 0.55, rz, 0, 0, slope);
      if (i % 3 === 0 || i === bridgeSegs - 1) {
        addBox(0.22, 1.3, 0.22, matVermilion, x, y + 0.65, rz);
        addCyl(0.14, 0.14, 0.22, 6, matBrass, x, y + 1.4, rz);
      }
    }
  }

  // ---- 5. Open-Front Wooden Ryokan / Rental Bathhouse (Casinha de Locação) ----
  const ryCx = (ONSEN_RYOKAN.minX + ONSEN_RYOKAN.maxX) / 2; // -1.0
  const ryCz = (ONSEN_RYOKAN.minZ + ONSEN_RYOKAN.maxZ) / 2; // -19.25
  const ryW = ONSEN_RYOKAN.maxX - ONSEN_RYOKAN.minX; // 29.0
  const ryD = ONSEN_RYOKAN.maxZ - ONSEN_RYOKAN.minZ; // 13.5
  const deckY = ONSEN_RYOKAN.deckY;

  // Raised wooden engawa deck + front entry step facing the hot springs
  const ryDeck = addBox(ryW, deckY, ryD, matCedar, ryCx, deckY / 2, ryCz);
  const ryStep = addBox(ryW - 2.0, deckY * 0.5, 1.2, matWood, ryCx, deckY * 0.25, ONSEN_RYOKAN.maxZ + 0.55);
  walk.push(ryDeck, ryStep);

  // Back & side glowing shoji walls + heavy dark timber structural columns
  const wallH = 6.2;
  addBox(ryW, wallH, 0.45, matShoji, ryCx, deckY + wallH / 2, ONSEN_RYOKAN.minZ + 0.3);
  addBox(0.45, wallH, ryD, matShoji, ONSEN_RYOKAN.minX + 0.3, deckY + wallH / 2, ryCz);
  addBox(0.45, wallH, ryD, matShoji, ONSEN_RYOKAN.maxX - 0.3, deckY + wallH / 2, ryCz);
  // Timber columns along front, back, and wing divider
  for (const px of [ONSEN_RYOKAN.minX + 0.35, -3.5, 4.8, ONSEN_RYOKAN.maxX - 0.35]) {
    addBox(0.55, wallH + 0.4, 0.55, matWoodDark, px, deckY + wallH / 2, ONSEN_RYOKAN.maxZ - 0.35);
    addBox(0.55, wallH + 0.4, 0.55, matWoodDark, px, deckY + wallH / 2, ONSEN_RYOKAN.minZ + 0.35);
  }
  // Front top beam + overhanging tiled irimoya roof (included in walk so rain & snow land on the roof, not inside!)
  addBox(ryW + 1.0, 0.5, 0.55, matWoodDark, ryCx, deckY + wallH, ONSEN_RYOKAN.maxZ - 0.35);
  const roofMain = addBox(ryW + 3.2, 0.42, ryD + 3.4, matRoof, ryCx, deckY + wallH + 1.0, ryCz - 0.6, 0.16, 0, 0);
  const roofTop = addBox(ryW + 1.4, 1.35, ryD * 0.58, matRoof, ryCx, deckY + wallH + 2.15, ryCz - 1.2);
  walk.push(roofMain, roofTop);
  // Decorative ridge beam with brass end-caps
  addBox(ryW + 2.2, 0.45, 0.6, matWoodDark, ryCx, deckY + wallH + 2.95, ryCz - 1.2);
  // Ryokan signboard centered on the front eave (tilted slightly upward so it reads crisply from camera)
  addBox(5.6, 1.25, 0.18, matSign, -8.5, deckY + wallH + 0.35, ONSEN_RYOKAN.maxZ + 0.14, -0.32, 0, 0);

  // Indigo-blue 湯 Noren split curtains hanging along the front beam
  for (const nx of [-11.5, -9.2, -6.9, 1.2, 3.5, 8.8, 11.1]) {
    addBox(1.85, 1.65, 0.08, matNoren, nx, deckY + wallH - 1.05, ONSEN_RYOKAN.maxZ - 0.35, 0, 0, 0, false);
  }
  // Hanging glowing red chōchin paper lanterns under the front eaves
  const lanternLights = [];
  for (const lx of [-13.8, -3.5, 4.8, 12.2]) {
    const ch = addCyl(0.36, 0.36, 0.95, 8, matChochin, lx, deckY + wallH - 0.95, ONSEN_RYOKAN.maxZ + 0.4, 0, 0, 0, false);
    ch.userData.phase = lx * 0.5;
    addCyl(0.38, 0.38, 0.1, 8, matWoodDark, lx, deckY + wallH - 0.46, ONSEN_RYOKAN.maxZ + 0.4, 0, 0, 0, false);
    addCyl(0.38, 0.38, 0.1, 8, matWoodDark, lx, deckY + wallH - 1.44, ONSEN_RYOKAN.maxZ + 0.4, 0, 0, 0, false);
  }
  const ryokanLight = new THREE.PointLight("#ffc878", 18, 30, 1.4);
  ryokanLight.position.set(ryCx, deckY + 4.8, ryCz + 3.5);
  ryokanLight.castShadow = false;
  group.add(ryokanLight);
  lanternLights.push(ryokanLight);

  // Left Wing: Rental Counter (towels, hinoki bath buckets, folded yukata shelves)
  addBox(8.0, 1.85, 1.8, matWood, -9.5, deckY + 0.92, -20.4);
  addBox(8.4, 0.18, 2.2, matCedar, -9.5, deckY + 1.9, -20.4);
  // Folded stacks of white & sky-blue bath towels on the counter
  for (let i = 0; i < 3; i++) {
    addBox(1.15, 0.24, 0.85, i % 2 === 0 ? matTowelWhite : matTowelBlue, -12.0, deckY + 2.1 + i * 0.25, -20.3);
  }
  // Wooden hinoki bath buckets (oke) with brass bands
  for (const bx of [-9.4, -8.2]) {
    addCyl(0.42, 0.36, 0.52, 8, matCedar, bx, deckY + 2.24, -20.3);
    addCyl(0.43, 0.41, 0.08, 8, matBrass, bx, deckY + 2.22, -20.3, 0, 0, 0, false);
  }
  // Warm counter paper lamp
  addBox(0.45, 0.72, 0.45, matLanternGlow, -6.5, deckY + 2.35, -20.4, 0, 0, 0, false);
  // Back rental shelves holding neatly folded yukata robes & extra towels
  addBox(8.2, 3.8, 1.1, matWoodDark, -9.5, deckY + 1.9, -24.2);
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 4; col++) {
      const m = (row + col) % 3 === 0 ? matYukata : (row + col) % 3 === 1 ? matTowelWhite : matTowelBlue;
      addBox(1.4, 0.45, 0.85, m, -12.3 + col * 1.85, deckY + 1.0 + row * 1.15, -24.0);
    }
  }

  // Right Wing: Walk-in Tatami Tea Lounge + 2 Low Chabudai Tables + 4 Zabuton Cushions
  addBox(15.2, 0.08, 10.6, matTatami, 5.2, deckY + 0.04, -18.8, 0, 0, 0, false);
  for (const tx of [2.2, 8.8]) {
    // Low chabudai wooden tea table
    addBox(3.1, 0.16, 1.85, matWoodDark, tx, deckY + 0.82, -17.6);
    for (const lx of [-1.25, 1.25]) {
      for (const lz of [-0.7, 0.7]) addBox(0.2, 0.76, 0.2, matWoodDark, tx + lx, deckY + 0.38, -17.6 + lz);
    }
    // Ceramic teapot & two warm matcha cups on each table
    addCyl(0.22, 0.26, 0.34, 8, matTeapot, tx, deckY + 1.06, -17.6);
    addCyl(0.11, 0.09, 0.2, 7, matTowelWhite, tx - 0.75, deckY + 1.0, -17.7);
    addCyl(0.11, 0.09, 0.2, 7, matTowelWhite, tx + 0.75, deckY + 1.0, -17.5);
    // Two plush floor zabuton cushions behind each table (seats 12..15!)
    addBox(1.45, 0.22, 1.35, matCushion1, tx - 1.1, deckY + 0.16, -19.8);
    addBox(1.45, 0.22, 1.35, matCushion2, tx + 1.1, deckY + 0.16, -19.8);
  }

  // ---- 6. Golden Bamboo Privacy Fences (Takegaki) & Mountain Cliff Backdrop ----
  // Tall honey-gold bamboo walls wrapping north, east, and south sanctuary borders (Images 1, 2 & 3!)
  const fenceH = 6.4;
  addBox(74, fenceH, 0.55, matBambooFence, -0.5, fenceH / 2, -29.8); // North wall
  addBox(0.55, fenceH, 60, matBambooFence, 36.2, fenceH / 2, -0.5); // East wall
  addBox(74, fenceH, 0.55, matBambooFence, -0.5, fenceH / 2, 29.2); // South wall
  // West wall split cleanly around the wide entrance path (z ∈ [-4.5, 7.5])
  addBox(0.55, fenceH, 25.5, matBambooShort, -37.0, fenceH / 2, -17.2);
  addBox(0.55, fenceH, 21.5, matBambooShort, -37.0, fenceH / 2, 18.4);

  // Dramatic dark mossy mountain cliffs rising cleanly behind north & east fences (zero roof/fence clipping!)
  const cliffs = [
    [-26, 9, -46, 16, 18, 11], [-4, 11, -48, 20, 22, 11], [22, 10, -46, 18, 20, 11],
    [51, 9, -20, 10, 18, 16], [52, 10, 6, 10, 20, 16], [50, 8, 28, 10, 16, 13],
  ];
  for (let i = 0; i < cliffs.length; i++) {
    const [cx, cy, cz, sx, sy, sz] = cliffs[i];
    const m = new THREE.Mesh(keep(new THREE.DodecahedronGeometry(1, 0)), i % 2 === 0 ? matRockDark : matRock);
    m.position.set(cx, cy, cz);
    m.scale.set(sx, sy, sz);
    m.rotation.set(0.2, i * 0.7, 0.1);
    group.add(m);
    const cap = new THREE.Mesh(keep(new THREE.DodecahedronGeometry(0.95, 0)), matMoss);
    cap.position.set(cx, cy + sy * 0.42, cz);
    cap.scale.set(sx * 0.85, sy * 0.32, sz * 0.85);
    group.add(cap);
  }

  // ---- 7. Vermilion Wooden Torii Gate (West Entrance) ----
  const tx = ONSEN_TORII.x;
  const tz = ONSEN_TORII.z;
  const hs = ONSEN_TORII.halfSpan;
  addCyl(0.38, 0.44, 7.2, 8, matVermilion, tx, 3.6, tz - hs);
  addCyl(0.38, 0.44, 7.2, 8, matVermilion, tx, 3.6, tz + hs);
  addCyl(0.52, 0.56, 0.9, 8, matRockDark, tx, 0.45, tz - hs);
  addCyl(0.52, 0.56, 0.9, 8, matRockDark, tx, 0.45, tz + hs);
  addBox(0.75, 0.55, hs * 2 + 2.8, matVermilion, tx, 7.15, tz); // top kasagi lintel
  addBox(0.92, 0.25, hs * 2 + 3.1, matRoof, tx, 7.5, tz); // dark roof cap
  addBox(0.45, 0.42, hs * 2 + 1.2, matVermilion, tx, 5.75, tz); // lower nuki beam
  addBox(0.5, 1.0, 0.85, matWoodDark, tx, 6.45, tz); // center tablet

  // ---- 8. Crimson Japanese Maple Trees (Momiji) & Green Bamboo Groves ----
  for (let i = 0; i < ONSEN_MAPLES.length; i++) {
    const { x, z, scale } = ONSEN_MAPLES[i];
    const mg = new THREE.Group();
    mg.position.set(x, 0, z);
    mg.scale.setScalar(scale);
    // Graceful dark wood trunk + forked branches
    const trunk = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.3, 0.48, 4.4, 7)), matWoodDark);
    trunk.position.y = 2.2;
    trunk.castShadow = trunk.receiveShadow = true;
    mg.add(trunk);
    // Layered crimson-scarlet autumn maple clouds (Image 3!)
    const puffs = [
      [0, 5.2, 0, 2.5, 1.5, 2.5, matMaple1],
      [-1.7, 4.5, 0.8, 1.9, 1.2, 1.9, matMaple2],
      [1.6, 4.8, -0.7, 2.0, 1.3, 2.0, matMaple3],
      [0.3, 6.3, 0.4, 1.8, 1.1, 1.8, matMaple2],
    ];
    for (const [px, py, pz, sx, sy, sz, mat] of puffs) {
      const c = new THREE.Mesh(keep(new THREE.DodecahedronGeometry(1, 0)), mat);
      c.position.set(px, py, pz);
      c.scale.set(sx, sy, sz);
      c.castShadow = true;
      mg.add(c);
    }
    group.add(mg);
  }

  // Tall green bamboo culm clusters along the bamboo fences
  for (let i = 0; i < ONSEN_BAMBOO_CLUSTERS.length; i++) {
    const { x, z } = ONSEN_BAMBOO_CLUSTERS[i];
    for (let k = 0; k < 5; k++) {
      const ox = Math.cos(k * 1.3 + i) * 0.75;
      const oz = Math.sin(k * 1.3 + i) * 0.75;
      const h = 6.5 + ((i + k) % 4) * 1.4;
      addCyl(0.11, 0.14, h, 6, matBambooStalk, x + ox, h / 2, z + oz, (k - 2) * 0.03, 0, (k % 2 ? 1 : -1) * 0.03);
      addBox(1.1, 0.25, 0.55, matBambooLeaf, x + ox + 0.35, h - 0.6, z + oz, 0, k * 1.2, 0.2, false);
    }
  }

  // ---- 9. Stone Tōrō Lanterns & Rock-Mounted Warm Paper Lanterns ----
  const toroPositions = ONSEN_SOLIDS.filter((o) => o.id.startsWith("toro-"));
  for (let i = 0; i < toroPositions.length; i++) {
    const { x, z } = toroPositions[i];
    // Traditional stone tōrō pedestal + glowing paper firebox + pagoda cap
    addBox(1.1, 0.45, 1.1, matRock, x, 0.22, z);
    addCyl(0.24, 0.3, 1.5, 6, matRock, x, 1.15, z);
    addBox(0.95, 0.22, 0.95, matRock, x, 1.98, z);
    addBox(0.62, 0.72, 0.62, matLanternGlow, x, 2.45, z, 0, 0, 0, false);
    addCyl(0.2, 0.95, 0.55, 4, matRockDark, x, 3.08, z, 0, Math.PI / 4, 0);
    // Warm flickering lantern glow (zero shadow pass for silky 60fps!)
    const light = new THREE.PointLight("#ffba66", 14, 22, 1.5);
    light.position.set(x, 2.6, z);
    light.castShadow = false;
    group.add(light);
    lanternLights.push(light);
  }
  // Glowing floor/rock lanterns along the golden bamboo fence & boulders (Images 1 & 2!)
  for (const { x: lx, z: lz } of ONSEN_FLOOR_LANTERNS) {
    addBox(0.6, 0.9, 0.6, matLanternGlow, lx, 0.55, lz, 0, 0, 0, false);
    addBox(0.74, 0.12, 0.74, matWoodDark, lx, 1.05, lz, 0, 0, 0, false);
  }

  // ---- 10. Town Message Board & Foreground Occlusion Boxes ----
  const board = kit.createBoard ? kit.createBoard(group) : null;
  if (board) board.position.set(ONSEN_BOARD.x, 0, ONSEN_BOARD.z);

  // Foreground occlusion boxes so sitters & walkers tuck naturally behind tea tables, counter, bridge rail, & lanterns
  const OCCLUDE_HEIGHTS = {
    "tea-table-1": 1.75,
    "tea-table-2": 1.75,
    "ryokan-counter": 2.6,
    "ryokan-col-l": 6.8,
    "ryokan-col-r": 6.8,
    "bridge-rail-s": 2.6,
    "waterfall-rock": 3.0,
  };
  const seatBoxes = ONSEN_SOLIDS.filter((o) => OCCLUDE_HEIGHTS[o.id] || o.id.startsWith("toro-")).map((o) => {
    const h = OCCLUDE_HEIGHTS[o.id] || 3.4;
    return new THREE.Box3(
      new THREE.Vector3(o.x - o.w / 2, 0, o.z - o.d / 2),
      new THREE.Vector3(o.x + o.w / 2, h, o.z + o.d / 2),
    );
  });

  // ---- 11. Soak Water Ripples, Rising Steam Plumes & Slowly Drifting Crimson Maple Leaves ----
  // Soft concentric translucent white rings around any occupied soak seat so the water hugs the neck naturally
  const rippleInnerGeo = keep(new THREE.RingGeometry(0.55, 0.74, 22));
  const rippleOuterGeo = keep(new THREE.RingGeometry(0.86, 1.0, 22));
  const soakRipples = [];
  for (let i = 0; i < ONSEN_SEATS.length; i++) {
    const s = ONSEN_SEATS[i];
    if (!s.soak) continue;
    const matA = keep(new THREE.MeshBasicMaterial({ color: "#e6fffc", transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }));
    const matB = keep(new THREE.MeshBasicMaterial({ color: "#c2f7f2", transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }));
    const inner = new THREE.Mesh(rippleInnerGeo, matA);
    inner.rotation.x = -Math.PI / 2;
    // Sprite tilts back (-0.38 rad), so the neck slice at y = 0.10 sits ~0.48 units north of s.z
    inner.position.set(s.x, ONSEN_WATER_Y + 0.025, s.z - 0.48);
    inner.renderOrder = 11;
    inner.visible = false;
    const outer = new THREE.Mesh(rippleOuterGeo, matB);
    outer.rotation.x = -Math.PI / 2;
    outer.position.set(s.x, ONSEN_WATER_Y + 0.02, s.z - 0.48);
    outer.renderOrder = 11;
    outer.visible = false;
    group.add(inner, outer);
    soakRipples.push({ seatId: i, inner, outer, phase: i * 0.73 });
  }
  const steamPuffs = [];
  const steamOrigins = [
    [-9.5, 3.0], [-4.5, 6.5], [1.4, 4.5], [-7.0, 10.5], [0.5, 11.0],
    [-12.0, 6.5], [4.0, 8.2], [12.0, 7.5], [23.2, 7.8], [27.0, 10.8], [25.2, 6.2],
  ];
  for (let i = 0; i < steamOrigins.length * 2; i++) {
    const [ox, oz] = steamOrigins[i % steamOrigins.length];
    const sp = new THREE.Sprite(matSteam.clone());
    keep(sp.material);
    sp.userData = { ox, oz, phase: (i / (steamOrigins.length * 2)) + (i % 3) * 0.17 };
    group.add(sp);
    steamPuffs.push(sp);
  }

  const mapleLeaves = [];
  const leafGeo = keep(new THREE.BoxGeometry(0.28, 0.06, 0.24));
  for (let i = 0; i < 26; i++) {
    const tree = ONSEN_MAPLES[i % ONSEN_MAPLES.length];
    const leaf = new THREE.Mesh(leafGeo, i % 2 === 0 ? matMaple2 : matMaple1);
    leaf.userData = {
      ox: tree.x + ((i * 5) % 9 - 4) * 0.9,
      oz: tree.z + ((i * 7) % 9 - 4) * 0.9,
      phase: i / 26,
    };
    group.add(leaf);
    mapleLeaves.push(leaf);
  }

  const box = new THREE.Box3(
    new THREE.Vector3(ONSEN_BOUNDS.minX, 0, ONSEN_BOUNDS.minZ),
    new THREE.Vector3(ONSEN_BOUNDS.maxX, 12, ONSEN_BOUNDS.maxZ),
  );
  const fireflies = {
    min: new THREE.Vector3(-30, 0, -14),
    max: new THREE.Vector3(32, 0, 24),
  };

  return {
    group,
    walk,
    box,
    water: waterMeshes,
    seats: [],
    seatBoxes,
    board,
    fireflies,
    flat: false,
    blocked: (x, z, rad = 0.72) => isOnsenBlocked(x, z, rad),
    groundY: onsenGroundY,
    update(t, night = 0.7, ambient = true, isOccupied = null) {
      // Gentle caustic water shimmer
      waterTex.offset.x = (t * 0.03) % 1;
      waterTex.offset.y = (t * 0.02) % 1;
      matWater.emissiveIntensity = 0.25 + night * 0.42;
      matShoji.emissiveIntensity = 0.12 + night * 0.52;
      matSign.emissiveIntensity = 0.2 + night * 0.55;

      // Soft pulsing water ripple rings around soaking players
      for (const r of soakRipples) {
        const active = !!(isOccupied && isOccupied(r.seatId));
        r.inner.visible = active;
        r.outer.visible = active;
        if (!active) continue;
        const p1 = (t * 0.55 + r.phase) % 1;
        const p2 = (p1 + 0.5) % 1;
        r.inner.scale.setScalar(0.88 + p1 * 0.68);
        r.inner.material.opacity = Math.sin(p1 * Math.PI) * 0.55;
        r.outer.scale.setScalar(0.85 + p2 * 0.85);
        r.outer.material.opacity = Math.sin(p2 * Math.PI) * 0.4;
      }

      // Warm lantern intensities fade up gracefully at dusk/night
      for (let i = 0; i < lanternLights.length; i++) {
        const flicker = ambient ? Math.sin(t * 6.5 + i * 1.9) * 0.6 : 0;
        lanternLights[i].intensity = (i === 0 ? 6 + night * 18 : 2 + night * 14) + flicker;
      }

      // Waterfall water chute shimmer & splash
      waterRibbon.scale.y = 0.94 + Math.sin(t * 14) * 0.06;
      const splashS = 0.9 + Math.sin(t * 7.5) * 0.14;
      splashRing.scale.set(splashS, 1, splashS);

      // Floating hinoki sake trays & golden yuzu bobbing softly
      for (const fl of floaters) {
        fl.position.y = fl.userData.baseY + Math.sin(t * 1.8 + fl.userData.phase) * 0.045;
        fl.rotation.y = Math.sin(t * 0.45 + fl.userData.phase) * 0.35;
      }

      // Rising white steam wisps above the warm thermal pools
      for (const sp of steamPuffs) {
        sp.visible = ambient;
        if (!ambient) continue;
        const p = (t * 0.16 + sp.userData.phase) % 1;
        sp.position.set(
          sp.userData.ox + Math.sin(t * 0.7 + sp.userData.phase * 10) * (0.4 + p * 1.3),
          0.35 + p * 3.8,
          sp.userData.oz + Math.cos(t * 0.55 + sp.userData.phase * 8) * (0.3 + p * 0.9),
        );
        const s = 1.6 + p * 3.2;
        sp.scale.set(s, s * 0.85, 1);
        sp.material.opacity = Math.sin(p * Math.PI) * (0.28 + night * 0.22);
      }

      // Slowly drifting crimson Japanese maple leaves
      for (const leaf of mapleLeaves) {
        leaf.visible = ambient;
        if (!ambient) continue;
        const p = (t * 0.11 + leaf.userData.phase) % 1;
        leaf.position.set(
          leaf.userData.ox + Math.sin(t * 1.1 + leaf.userData.phase * 14) * 2.1,
          5.6 - p * 5.4,
          leaf.userData.oz + Math.cos(t * 0.9 + leaf.userData.phase * 12) * 1.6,
        );
        leaf.rotation.set(t * 1.4 + leaf.userData.phase * 6, t * 1.1, Math.sin(t * 2 + leaf.userData.phase * 8));
      }
    },
    dispose() {
      group.removeFromParent();
      own.forEach((x) => x.dispose?.());
    },
  };
}
