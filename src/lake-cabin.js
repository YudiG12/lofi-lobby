// 3D Low-Poly + Pixel-Art Modeling for the Lakeside Wooden Cabin (Exterior + Interior).
// Built in Three.js matching Lofi Lobby's 16px nearest-filtered pixel density and warm palette.
// Exterior: rustic timber log cabin with plank porch, stairs, stone chimney, glowing windows, firewood.
// Interior: wood walls & plank floor, woven rug, two wooden sofas with cushions, crackling stone hearth,
//           retro CRT TV with animated pixel screen, and floor game console with cartridges & 2 controllers.

import * as THREE from "three";
import { CABIN_EXTERIOR, CABIN_INTERIOR } from "./lake-cabin-layout.js";

// ---- Crisp 16px-scale pixel-art CanvasTexture helpers ----

function pixelTex(w, h, draw, { repeatX = 1, repeatY = 1, alpha = false } = {}) {
  const cv = Object.assign(document.createElement("canvas"), { width: w, height: h });
  const c = cv.getContext("2d");
  if (!alpha) {
    c.fillStyle = "#6e472b";
    c.fillRect(0, 0, w, h);
  }
  draw(c, w, h);
  const tex = new THREE.CanvasTexture(cv);
  tex.magFilter = tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Horizontal timber planks / log siding (warm cedar or deep walnut)
function woodPlankTexture({ base = "#9a663c", light = "#b37b4b", dark = "#6d4323", seam = "#472914", plankH = 8, repeatX = 2, repeatY = 2 } = {}) {
  return pixelTex(32, 32, (c, w, h) => {
    for (let y = 0; y < h; y += plankH) {
      for (let py = 0; py < plankH; py++) {
        c.fillStyle = py === 0 ? light : py === plankH - 1 ? seam : py === plankH - 2 ? dark : base;
        c.fillRect(0, y + py, w, 1);
      }
      // Subtle wood grain & knots
      const shift = ((y / plankH) * 11) % w;
      c.fillStyle = dark;
      c.fillRect((shift + 5) % w, y + 2, 4, 1);
      c.fillRect((shift + 19) % w, y + 4, 5, 1);
      c.fillStyle = light;
      c.fillRect((shift + 12) % w, y + 3, 3, 1);
      // Staggered vertical plank joint
      c.fillStyle = seam;
      c.fillRect((shift + 15) % w, y, 1, plankH);
      c.fillStyle = dark;
      c.fillRect((shift + 16) % w, y + 1, 1, plankH - 2);
    }
  }, { repeatX, repeatY });
}

// Vertical dark timber bark / structural log beam
function barkLogTexture({ repeatX = 1, repeatY = 2 } = {}) {
  return pixelTex(16, 16, (c) => {
    const cols = ["#4a2c16", "#5e3a1f", "#4e3019", "#6a4325", "#56351c", "#422612", "#5d3a20", "#4b2d17"];
    for (let x = 0; x < 16; x++) {
      c.fillStyle = cols[x % cols.length];
      c.fillRect(x, 0, 1, 16);
    }
    c.fillStyle = "#351d0d";
    for (let i = 0; i < 10; i++) c.fillRect((i * 5) % 16, (i * 7) % 16, 1, 3);
  }, { repeatX, repeatY });
}

// Overlapping wood roof shingles (warm cedar-mahogany)
function roofShingleTexture({ repeatX = 4, repeatY = 3 } = {}) {
  return pixelTex(32, 32, (c) => {
    c.fillStyle = "#5c2e22";
    c.fillRect(0, 0, 32, 32);
    for (let row = 0; row < 4; row++) {
      const y = row * 8;
      const offset = (row % 2) * 4;
      for (let x = -4; x < 36; x += 8) {
        c.fillStyle = (x + row * 3) % 16 === 0 ? "#7a3f2d" : "#6c3627";
        c.fillRect(x + offset, y, 7, 7);
        c.fillStyle = "#8a4b36";
        c.fillRect(x + offset, y, 7, 1);
        c.fillStyle = "#3f1c14";
        c.fillRect(x + offset, y + 7, 8, 1);
        c.fillRect(x + offset + 7, y, 1, 8);
      }
    }
  }, { repeatX, repeatY });
}

// Cobblestone masonry for chimney & fireplace hearth
function stoneTexture({ repeatX = 2, repeatY = 2 } = {}) {
  return pixelTex(32, 32, (c) => {
    c.fillStyle = "#484a50";
    c.fillRect(0, 0, 32, 32);
    const stones = [
      [1, 1, 13, 6, "#7b7f86"], [16, 1, 15, 6, "#6c7078"],
      [1, 9, 9, 6, "#686c74"], [12, 9, 12, 6, "#858991"], [26, 9, 5, 6, "#72767e"],
      [1, 17, 14, 6, "#80848c"], [17, 17, 14, 6, "#696d75"],
      [1, 25, 8, 6, "#757982"], [11, 25, 13, 6, "#666a72"], [26, 25, 5, 6, "#82868e"],
    ];
    for (const [x, y, w, h, col] of stones) {
      c.fillStyle = col;
      c.fillRect(x, y, w, h);
      c.fillStyle = "#9da1a8";
      c.fillRect(x, y, w, 1);
      c.fillStyle = "#52555c";
      c.fillRect(x, y + h - 1, w, 1);
    }
  }, { repeatX, repeatY });
}

// Warm glowing multi-pane wooden cabin window
function cabinWindowTexture() {
  return pixelTex(16, 16, (c) => {
    c.fillStyle = "#4d2e17";
    c.fillRect(0, 0, 16, 16);
    c.fillStyle = "#ffcb6b";
    c.fillRect(2, 2, 5, 5);
    c.fillRect(9, 2, 5, 5);
    c.fillRect(2, 9, 5, 5);
    c.fillRect(9, 9, 5, 5);
    c.fillStyle = "#ffe8a3";
    c.fillRect(3, 3, 2, 2);
    c.fillRect(10, 3, 2, 2);
    c.fillRect(3, 10, 2, 2);
    c.fillRect(10, 10, 2, 2);
  });
}

// Cozy woven pixel-art rug for the cabin floor
function wovenRugTexture() {
  return pixelTex(64, 48, (c, w, h) => {
    c.fillStyle = "#d9c29c";
    c.fillRect(0, 0, w, h);
    // Outer terracotta border
    c.fillStyle = "#9e4736";
    c.fillRect(2, 2, w - 4, h - 4);
    c.fillStyle = "#e3cfa9";
    c.fillRect(5, 5, w - 10, h - 10);
    // Inner teal-slate frame
    c.fillStyle = "#365968";
    c.fillRect(8, 8, w - 16, h - 16);
    c.fillStyle = "#c9864b";
    c.fillRect(11, 11, w - 22, h - 22);
    // Center pixel diamond motif
    c.fillStyle = "#ebd8b5";
    for (let i = 0; i < 8; i++) {
      c.fillRect(32 - i, 16 + i, i * 2, 1);
      c.fillRect(32 - i, 31 - i, i * 2, 1);
    }
    c.fillStyle = "#9e4736";
    c.fillRect(30, 22, 4, 4);
    // Subtle woven horizontal threads
    c.fillStyle = "rgba(40,20,10,0.12)";
    for (let y = 0; y < h; y += 2) c.fillRect(0, y, w, 1);
  });
}

// Animated pixel-art retro CRT TV screen (16-bit side-scrolling cozy game loop)
function createRetroTvScreen() {
  const cv = Object.assign(document.createElement("canvas"), { width: 32, height: 24 });
  const c = cv.getContext("2d");
  const tex = new THREE.CanvasTexture(cv);
  tex.magFilter = tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;

  const drawFrame = (t) => {
    // Twilight purple-blue retro sky
    c.fillStyle = "#1d2247";
    c.fillRect(0, 0, 32, 14);
    c.fillStyle = "#39376e";
    c.fillRect(0, 9, 32, 6);
    // Scrolling stars & moon
    c.fillStyle = "#ffe89a";
    c.fillRect(25, 3, 3, 3);
    c.fillStyle = "#9fd8ff";
    const starShift = Math.floor(t * 2) % 32;
    c.fillRect((4 + starShift) % 32, 3, 1, 1);
    c.fillRect((14 + starShift) % 32, 6, 1, 1);
    c.fillRect((20 + starShift) % 32, 2, 1, 1);
    // Scrolling pixel hills & grass platform
    const scroll = Math.floor(t * 6) % 16;
    c.fillStyle = "#2f7a57";
    c.fillRect(0, 15, 32, 9);
    c.fillStyle = "#56b868";
    c.fillRect(0, 15, 32, 2);
    // Scrolling blocks / coins
    for (let x = -scroll; x < 36; x += 16) {
      c.fillStyle = "#d9923b";
      c.fillRect(x + 8, 10, 3, 3);
      c.fillStyle = "#ffdf6b";
      c.fillRect(x + 9, 11, 1, 1);
    }
    // Little bouncing pixel hero character
    const jump = Math.max(0, Math.round(Math.sin(t * 5) * 4));
    c.fillStyle = "#ff5b6b";
    c.fillRect(7, 12 - jump, 3, 3);
    c.fillStyle = "#ffe0b2";
    c.fillRect(7, 11 - jump, 3, 1);
    // Subtle CRT scanlines
    c.fillStyle = "rgba(0,0,0,0.18)";
    for (let y = 0; y < 24; y += 2) c.fillRect(0, y, 32, 1);
    tex.needsUpdate = true;
  };
  drawFrame(0);
  return { tex, drawFrame };
}

// Cozy pixel-art fireplace flame sprite texture
function flameTexture() {
  return pixelTex(16, 16, (c) => {
    const px = (x, y, w, h, col) => ((c.fillStyle = col), c.fillRect(x, y, w, h));
    px(4, 11, 8, 4, "#d93b1c");
    px(3, 8, 10, 4, "#f05a22");
    px(5, 5, 6, 4, "#ff8c24");
    px(6, 2, 4, 4, "#ffae2b");
    px(7, 1, 2, 2, "#ffd954");
    px(6, 9, 4, 5, "#ffcf40");
    px(7, 11, 2, 3, "#fff4b0");
  }, { alpha: true });
}

// Cozy pixel-art framed lakeside sunset painting for the cabin wall
function paintingTexture() {
  return pixelTex(24, 16, (c) => {
    c.fillStyle = "#4a2c16";
    c.fillRect(0, 0, 24, 16);
    c.fillStyle = "#3c4b7a";
    c.fillRect(2, 2, 20, 6);
    c.fillStyle = "#d97a54";
    c.fillRect(2, 6, 20, 3);
    c.fillStyle = "#ffcf70";
    c.fillRect(10, 5, 4, 3);
    c.fillStyle = "#2d5a7b";
    c.fillRect(2, 9, 20, 5);
    c.fillStyle = "#ffcf70";
    c.fillRect(11, 10, 2, 1);
    c.fillRect(10, 12, 4, 1);
    c.fillStyle = "#1f3d28";
    c.fillRect(2, 7, 4, 3);
    c.fillRect(18, 7, 4, 3);
  });
}

function makeBox(own, w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0, cast = true) {
  const geo = new THREE.BoxGeometry(w, h, d);
  own.push(geo);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  return mesh;
}

// ============================================================================
// 1. EXTERIOR: Rustic Wooden Lakeside Cabin (Cabana de Madeira do Lago)
// ============================================================================

export function createCabinExterior() {
  const group = new THREE.Group();
  group.name = "LakeCabinExterior";
  const own = [];
  const keep = (x) => (own.push(x), x);

  const wallTex = keep(woodPlankTexture({ base: "#9b6438", light: "#b57b4a", dark: "#734622", seam: "#472913", repeatX: 3, repeatY: 2 }));
  const porchTex = keep(woodPlankTexture({ base: "#a97446", light: "#c28c5a", dark: "#80532d", seam: "#523218", repeatX: 4, repeatY: 4 }));
  const barkTex = keep(barkLogTexture({ repeatX: 1, repeatY: 2 }));
  const roofTex = keep(roofShingleTexture({ repeatX: 5, repeatY: 3 }));
  const stoneTex = keep(stoneTexture({ repeatX: 1, repeatY: 3 }));
  const winTex = keep(cabinWindowTexture());

  const matWall = keep(new THREE.MeshLambertMaterial({ map: wallTex }));
  const matPorch = keep(new THREE.MeshLambertMaterial({ map: porchTex }));
  const matBark = keep(new THREE.MeshLambertMaterial({ map: barkTex }));
  const matRoof = keep(new THREE.MeshLambertMaterial({ map: roofTex }));
  const matStone = keep(new THREE.MeshLambertMaterial({ map: stoneTex }));
  const matDoor = keep(new THREE.MeshLambertMaterial({ color: "#5e361b", flatShading: true }));
  const matGold = keep(new THREE.MeshLambertMaterial({ color: "#f0c252", flatShading: true }));
  const matMat = keep(new THREE.MeshLambertMaterial({ color: "#9e4736", flatShading: true }));
  const matWin = keep(new THREE.MeshLambertMaterial({ map: winTex, emissiveMap: winTex, emissive: "#ffaa44", emissiveIntensity: 0.75 }));
  const matLanternGlow = keep(new THREE.MeshBasicMaterial({ color: "#ffd884" }));
  const matSmoke = keep(new THREE.MeshLambertMaterial({ color: "#dfe6f0", transparent: true, opacity: 0.55, flatShading: true }));

  const { w, d } = CABIN_EXTERIOR; // 11.6 x 9.2
  const deckY = 0.5;
  const wallH = 5.4;

  // ---- Elevated wooden porch & deck ----
  group.add(makeBox(own, w + 1.2, 0.5, d + 3.6, matPorch, 0, deckY / 2, 1.4));
  // Wooden support stilts under the deck
  for (const sx of [-5.8, 0, 5.8]) {
    for (const sz of [-4.1, 2.2, 7.2]) {
      group.add(makeBox(own, 0.55, 0.6, 0.55, matBark, sx, 0.15, sz));
    }
  }
  // Wooden front steps leading onto the porch
  group.add(makeBox(own, 3.6, 0.28, 0.9, matPorch, 0, 0.14, 7.95));
  group.add(makeBox(own, 3.2, 0.22, 0.75, matPorch, 0, 0.36, 7.35));

  // Porch railing (left & right of the central stair opening)
  for (const side of [-1, 1]) {
    group.add(makeBox(own, 4.1, 0.18, 0.22, matBark, side * 4.15, deckY + 1.45, 7.55));
    group.add(makeBox(own, 4.1, 0.14, 0.18, matPorch, side * 4.15, deckY + 0.75, 7.55));
    for (const px of [2.25, 3.4, 4.7, 6.0]) {
      group.add(makeBox(own, 0.2, 1.5, 0.2, matBark, side * px, deckY + 0.75, 7.55));
    }
    // Side porch railings
    group.add(makeBox(own, 0.22, 0.18, 3.2, matBark, side * 6.0, deckY + 1.45, 5.95));
    group.add(makeBox(own, 0.2, 1.5, 0.2, matBark, side * 6.0, deckY + 0.75, 5.95));
    // Tall porch roof columns (extend cleanly into the sloped roof overhang)
    const colH = wallH + 0.85;
    group.add(makeBox(own, 0.45, colH, 0.45, matBark, side * 5.95, deckY + colH / 2, 7.5));
  }

  // ---- Main wooden cabin body ----
  group.add(makeBox(own, w, wallH, d, matWall, 0, deckY + wallH / 2, -0.4));

  // Protruding notched corner logs (classic log cabin charm!)
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      group.add(makeBox(own, 0.65, wallH + 0.15, 0.65, matBark, sx * (w / 2 + 0.05), deckY + wallH / 2, -0.4 + sz * (d / 2 + 0.05)));
      // Stacked log ends sticking slightly out
      for (let ly = 0.6; ly < wallH; ly += 0.95) {
        group.add(makeBox(own, 0.9, 0.42, 0.42, matBark, sx * (w / 2 + 0.35), deckY + ly, -0.4 + sz * (d / 2 - 0.25)));
      }
    }
  }

  // ---- Pitched wooden-shingle gable roof (covers cabin + extends over porch!) ----
  const roofBaseY = deckY + wallH;
  const ridgeH = 3.8;
  const halfSpan = w / 2 + 1.3;
  const slopeLen = Math.hypot(halfSpan, ridgeH);
  const slopeAngle = Math.atan2(ridgeH, halfSpan);
  const roofDepth = d + 4.8; // overhangs porch & back

  // Left & right roof slopes
  group.add(makeBox(own, slopeLen, 0.38, roofDepth, matRoof, -halfSpan / 2, roofBaseY + ridgeH / 2 + 0.1, 1.35, 0, 0, slopeAngle));
  group.add(makeBox(own, slopeLen, 0.38, roofDepth, matRoof, halfSpan / 2, roofBaseY + ridgeH / 2 + 0.1, 1.35, 0, 0, -slopeAngle));
  // Heavy timber ridge beam along the peak
  group.add(makeBox(own, 0.55, 0.55, roofDepth + 0.4, matBark, 0, roofBaseY + ridgeH + 0.15, 1.35));

  // Front & back triangular wooden gables (extruded cleanly via ShapeGeometry)
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-w / 2, 0);
  gableShape.lineTo(w / 2, 0);
  gableShape.lineTo(0, ridgeH);
  gableShape.closePath();
  const gableGeo = keep(new THREE.ShapeGeometry(gableShape));
  // Scale UVs so planks match wall scale
  const guv = gableGeo.attributes.uv;
  for (let i = 0; i < guv.count; i++) guv.setXY(i, guv.getX(i) / 4, guv.getY(i) / 4);
  for (const gz of [4.22, -5.02]) {
    const gMesh = new THREE.Mesh(gableGeo, matWall);
    gMesh.position.set(0, roofBaseY, gz);
    if (gz < 0) gMesh.rotation.y = Math.PI;
    gMesh.castShadow = gMesh.receiveShadow = true;
    group.add(gMesh);
  }
  // Small glowing attic loft window on the front gable
  group.add(makeBox(own, 1.5, 1.5, 0.25, matBark, 0, roofBaseY + 1.55, 4.25));
  group.add(makeBox(own, 1.15, 1.15, 0.3, matWin, 0, roofBaseY + 1.55, 4.28, 0, 0, 0, false));

  // ---- Front wooden door + welcome mat + windows ----
  const frontZ = 4.22;
  group.add(makeBox(own, 2.55, 3.85, 0.3, matBark, 0, deckY + 1.92, frontZ));
  group.add(makeBox(own, 2.1, 3.55, 0.34, matDoor, 0, deckY + 1.82, frontZ + 0.04));
  // Door cross-brace & golden doorknob
  group.add(makeBox(own, 1.9, 0.22, 0.38, matBark, 0, deckY + 2.55, frontZ + 0.05));
  group.add(makeBox(own, 1.9, 0.22, 0.38, matBark, 0, deckY + 1.05, frontZ + 0.05));
  group.add(makeBox(own, 0.2, 0.2, 0.24, matGold, 0.68, deckY + 1.8, frontZ + 0.22));
  // Welcome mat on porch
  group.add(makeBox(own, 2.4, 0.08, 1.3, matMat, 0, deckY + 0.04, frontZ + 1.15, 0, 0, 0, false));

  // Front windows (left & right of door) + side windows
  for (const wx of [-3.5, 3.5]) {
    group.add(makeBox(own, 2.2, 2.1, 0.28, matBark, wx, deckY + 2.65, frontZ));
    group.add(makeBox(own, 1.85, 1.75, 0.32, matWin, wx, deckY + 2.65, frontZ + 0.03, 0, 0, 0, false));
    group.add(makeBox(own, 2.4, 0.22, 0.45, matBark, wx, deckY + 1.55, frontZ + 0.1));
  }
  for (const side of [-1, 1]) {
    const sx = side * (w / 2 + 0.03);
    group.add(makeBox(own, 0.28, 2.1, 2.4, matBark, sx, deckY + 2.65, 1.1));
    group.add(makeBox(own, 0.32, 1.75, 2.05, matWin, sx + side * 0.03, deckY + 2.65, 1.1, 0, 0, 0, false));
  }

  // ---- Hanging warm porch lantern ----
  const lantern = new THREE.Group();
  lantern.position.set(1.9, roofBaseY - 0.1, 5.9);
  lantern.add(makeBox(own, 0.1, 0.7, 0.1, matBark, 0, -0.35, 0));
  lantern.add(makeBox(own, 0.55, 0.15, 0.55, matBark, 0, -0.72, 0));
  lantern.add(makeBox(own, 0.42, 0.55, 0.42, matLanternGlow, 0, -1.02, 0, 0, 0, 0, false));
  lantern.add(makeBox(own, 0.52, 0.12, 0.52, matBark, 0, -1.32, 0));
  const porchLight = new THREE.PointLight("#ffad54", 12, 16, 1.6);
  porchLight.position.set(0, -1.05, 0);
  lantern.add(porchLight);
  group.add(lantern);

  // ---- Rustic cobblestone chimney on the left side + rising smoke puffs ----
  const chimX = -(w / 2 + 0.45);
  const chimZ = -2.0;
  group.add(makeBox(own, 2.0, 4.0, 2.4, matStone, chimX, 2.0, chimZ));
  group.add(makeBox(own, 1.45, 7.2, 1.7, matStone, chimX + 0.1, 7.1, chimZ));
  group.add(makeBox(own, 1.8, 0.35, 2.05, matStone, chimX + 0.1, 10.75, chimZ));

  const smokePuffs = [];
  const puffGeo = keep(new THREE.IcosahedronGeometry(0.42, 0));
  for (let i = 0; i < 6; i++) {
    const puff = new THREE.Mesh(puffGeo, matSmoke);
    puff.userData.phase = i / 6;
    group.add(puff);
    smokePuffs.push(puff);
  }

  // ---- Stacked firewood logs under the right side eave ----
  const logGeo = keep(new THREE.CylinderGeometry(0.24, 0.24, 1.8, 6).rotateX(Math.PI / 2));
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 4 - row; col++) {
      const log = new THREE.Mesh(logGeo, matBark);
      log.position.set(w / 2 + 0.65 + col * 0.46 + row * 0.23, 0.26 + row * 0.4, -2.5);
      log.castShadow = log.receiveShadow = true;
      group.add(log);
    }
  }

  return {
    group,
    update(t, night = 0.7) {
      matWin.emissiveIntensity = 0.25 + night * 0.85;
      porchLight.intensity = 3 + night * 14 + Math.sin(t * 5.2) * 0.8;
      lantern.rotation.z = Math.sin(t * 1.4) * 0.04;
      for (const puff of smokePuffs) {
        const p = (t * 0.22 + puff.userData.phase) % 1;
        puff.position.set(
          chimX + 0.1 + Math.sin(t * 1.1 + puff.userData.phase * 6) * (0.2 + p * 0.8),
          11.1 + p * 4.2,
          chimZ + p * 0.7,
        );
        const s = 0.55 + p * 1.25;
        puff.scale.setScalar(s);
      }
    },
    dispose() {
      group.removeFromParent();
      own.forEach((x) => x.dispose?.());
    },
  };
}

// ============================================================================
// 2. INTERIOR: Cozy Wooden Cabin Room (Sofas + Fireplace + Retro TV & Console)
// ============================================================================

export function createCabinInterior() {
  const group = new THREE.Group();
  group.name = "LakeCabinInterior";
  const own = [];
  const keep = (x) => (own.push(x), x);

  const { w, d, wallH } = CABIN_INTERIOR; // 36 x 28, wallH 11.2

  const floorTex = keep(woodPlankTexture({ base: "#9f6c40", light: "#b98454", dark: "#7a4d28", seam: "#4f2e15", plankH: 8, repeatX: 11, repeatY: 9 }));
  const wallTex = keep(woodPlankTexture({ base: "#8b5832", light: "#a66d42", dark: "#663d1e", seam: "#3e220e", plankH: 8, repeatX: 10, repeatY: 4 }));
  const barkTex = keep(barkLogTexture({ repeatX: 1, repeatY: 4 }));
  const stoneTex = keep(stoneTexture({ repeatX: 2, repeatY: 4 }));
  const rugTex = keep(wovenRugTexture());
  const flameTex = keep(flameTexture());
  const paintTex = keep(paintingTexture());
  const tvScreen = createRetroTvScreen();
  keep(tvScreen.tex);

  const matFloor = keep(new THREE.MeshLambertMaterial({ map: floorTex }));
  const matWall = keep(new THREE.MeshLambertMaterial({ map: wallTex }));
  const matBark = keep(new THREE.MeshLambertMaterial({ map: barkTex }));
  const matStone = keep(new THREE.MeshLambertMaterial({ map: stoneTex }));
  const matRug = keep(new THREE.MeshLambertMaterial({ map: rugTex }));
  const matPaint = keep(new THREE.MeshLambertMaterial({ map: paintTex }));

  // Furniture & prop materials
  const matSofaWood = keep(new THREE.MeshLambertMaterial({ map: barkTex }));
  const matSofaCloth = keep(new THREE.MeshLambertMaterial({ color: "#3d6b57", flatShading: true })); // cozy pine green
  const matSofaCloth2 = keep(new THREE.MeshLambertMaterial({ color: "#a8543d", flatShading: true })); // warm terracotta loveseat
  const matPillowGold = keep(new THREE.MeshLambertMaterial({ color: "#e6b34c", flatShading: true }));
  const matPillowCream = keep(new THREE.MeshLambertMaterial({ color: "#ebd8b5", flatShading: true }));
  const matPillowRust = keep(new THREE.MeshLambertMaterial({ color: "#c45b42", flatShading: true }));
  const matPillowTeal = keep(new THREE.MeshLambertMaterial({ color: "#4e8094", flatShading: true }));
  const matDark = keep(new THREE.MeshLambertMaterial({ color: "#2b2c34", flatShading: true }));
  const matMidGray = keep(new THREE.MeshLambertMaterial({ color: "#494c57", flatShading: true }));
  const matConsole = keep(new THREE.MeshLambertMaterial({ color: "#d5d3dc", flatShading: true }));
  const matPurple = keep(new THREE.MeshLambertMaterial({ color: "#6c52b5", flatShading: true }));
  const matRed = keep(new THREE.MeshLambertMaterial({ color: "#d94343", flatShading: true }));
  const matBlue = keep(new THREE.MeshLambertMaterial({ color: "#3f7ad9", flatShading: true }));
  const matGreen = keep(new THREE.MeshLambertMaterial({ color: "#4aa65b", flatShading: true }));
  const matYellow = keep(new THREE.MeshLambertMaterial({ color: "#e8be3f", flatShading: true }));
  const matCharcoal = keep(new THREE.MeshLambertMaterial({ color: "#231a16", flatShading: true }));
  const matEmber = keep(new THREE.MeshBasicMaterial({ color: "#ff5c1a" }));
  const matFlame = keep(new THREE.MeshBasicMaterial({ map: flameTex, transparent: true, alphaTest: 0.25, side: THREE.DoubleSide }));
  const matSpark = keep(new THREE.MeshBasicMaterial({ color: "#ffdd66" }));
  const matTvScreen = keep(new THREE.MeshBasicMaterial({ map: tvScreen.tex }));
  const matSky = keep(new THREE.MeshBasicMaterial({ color: "#1d2c54" }));
  const matFrontDoor = keep(new THREE.MeshLambertMaterial({ color: "#6b4226", flatShading: true }));
  const matGold = keep(new THREE.MeshLambertMaterial({ color: "#d9b25a", flatShading: true }));
  const matDoorMat = keep(new THREE.MeshLambertMaterial({ color: "#8c3d2e", flatShading: true }));

  // ---- Wooden floor & warm room walls (south wall open for clear isometric camera!) ----
  group.add(makeBox(own, w, 0.5, d, matFloor, 0, -0.25, 0, 0, 0, 0, false));
  // North (back) wall
  group.add(makeBox(own, w + 0.8, wallH, 0.6, matWall, 0, wallH / 2, -d / 2 - 0.1));
  // West (left) wall
  group.add(makeBox(own, 0.6, wallH, d - 0.4, matWall, -w / 2 - 0.1, wallH / 2, 0));
  // East (right) wall
  group.add(makeBox(own, 0.6, wallH, d - 0.4, matWall, w / 2 + 0.1, wallH / 2, 0));

  // Timber baseboards, corner columns, and overhead rafters
  group.add(makeBox(own, w, 0.45, 0.25, matBark, 0, 0.22, -d / 2 + 0.22));
  group.add(makeBox(own, 0.25, 0.45, d, matBark, -w / 2 + 0.22, 0.22, 0));
  group.add(makeBox(own, 0.25, 0.45, d, matBark, w / 2 - 0.22, 0.22, 0));
  for (const [cx, cz] of [[-w / 2 + 0.15, -d / 2 + 0.15], [w / 2 - 0.15, -d / 2 + 0.15], [-w / 2 + 0.15, d / 2 - 0.15], [w / 2 - 0.15, d / 2 - 0.15]]) {
    const column = makeBox(own, 0.7, wallH + 0.2, 0.7, matBark, cx, wallH / 2, cz);
    column.userData.column = true; // stays when a wall is taken away
    group.add(column);
  }
  // Decorative top timber trim along walls
  group.add(makeBox(own, w + 0.4, 0.45, 0.5, matBark, 0, wallH - 0.15, -d / 2 + 0.15));
  group.add(makeBox(own, 0.5, 0.45, d + 0.4, matBark, -w / 2 + 0.15, wallH - 0.15, 0));
  group.add(makeBox(own, 0.5, 0.45, d + 0.4, matBark, w / 2 - 0.15, wallH - 0.15, 0));

  // Wide lakeside window on the back-left wall
  const winX = -7.2;
  const winZ = -d / 2 + 0.25;
  group.add(makeBox(own, 7.6, 4.0, 0.34, matBark, winX, 6.2, winZ));
  group.add(makeBox(own, 6.9, 3.3, 0.38, matSky, winX, 6.2, winZ + 0.03, 0, 0, 0, false));
  // Window muntins (cross bars) & wooden sill
  group.add(makeBox(own, 0.22, 3.4, 0.44, matBark, winX, 6.2, winZ + 0.07));
  group.add(makeBox(own, 7.0, 0.22, 0.44, matBark, winX, 6.2, winZ + 0.07));
  group.add(makeBox(own, 8.0, 0.28, 0.78, matBark, winX, 4.15, winZ + 0.2));

  // Wooden wall shelf & pixel-art painting on the east wall
  const eastX = w / 2 - 0.3;
  group.add(makeBox(own, 0.24, 3.0, 4.6, matPaint, eastX, 6.2, -1.8));
  group.add(makeBox(own, 1.1, 0.26, 5.4, matBark, eastX - 0.42, 5.6, 5.8));
  // Little books on the shelf
  group.add(makeBox(own, 0.6, 1.05, 0.3, matRed, eastX - 0.42, 6.25, 4.2));
  group.add(makeBox(own, 0.6, 0.9, 0.28, matBlue, eastX - 0.42, 6.18, 4.6));
  group.add(makeBox(own, 0.6, 1.0, 0.3, matYellow, eastX - 0.42, 6.23, 5.0));
  // Tiny potted plant on shelf
  group.add(makeBox(own, 0.58, 0.54, 0.58, matPillowRust, eastX - 0.42, 6.0, 7.0));
  group.add(makeBox(own, 0.82, 0.68, 0.82, matGreen, eastX - 0.42, 6.56, 7.0));

  // Cozy central woven rug (spans hearth lounge, coffee table, sofas, and floor console)
  group.add(makeBox(own, 19.0, 0.06, 14.0, matRug, 0.4, 0.03, -1.2, 0, 0, 0, false));

  // South exit doorway mat
  group.add(makeBox(own, 4.4, 0.07, 2.0, matDoorMat, 0, 0.035, 12.2, 0, 0, 0, false));

  // Corner indoor potted tree (north-west corner)
  group.add(makeBox(own, 1.5, 1.4, 1.5, matPillowRust, -15.2, 0.7, -11.2));
  group.add(makeBox(own, 0.42, 2.3, 0.42, matBark, -15.2, 2.3, -11.2));
  group.add(makeBox(own, 2.2, 1.7, 2.2, matGreen, -15.2, 3.9, -11.2));
  group.add(makeBox(own, 1.5, 1.2, 1.5, matSofaCloth, -15.2, 5.0, -11.2));

  // ---- FOGUEIRA / LAREIRA RÚSTICA (West wall, x = -15.4, z = -2.6) ----
  const hearth = new THREE.Group();
  hearth.position.set(-15.4, 0, -2.6);
  // Raised cobblestone hearth pad
  hearth.add(makeBox(own, 3.8, 0.48, 5.8, matStone, 0, 0.24, 0));
  // Stone firebox sides, back, and chimney breast up to the ceiling
  hearth.add(makeBox(own, 2.3, 3.8, 1.1, matStone, -0.58, 2.14, -2.15));
  hearth.add(makeBox(own, 2.3, 3.8, 1.1, matStone, -0.58, 2.14, 2.15));
  hearth.add(makeBox(own, 1.05, 4.0, 3.9, matStone, -1.35, 2.24, 0));
  hearth.add(makeBox(own, 2.4, 7.2, 4.6, matStone, -0.65, 7.6, 0));
  // Heavy wooden mantel shelf over the fireplace
  hearth.add(makeBox(own, 2.8, 0.44, 5.6, matBark, -0.35, 4.2, 0));
  // Tiny warm candles on the mantel
  hearth.add(makeBox(own, 0.28, 0.65, 0.28, matPillowCream, 0.78, 4.74, -1.7));
  hearth.add(makeBox(own, 0.28, 0.46, 0.28, matPillowCream, 0.82, 4.65, -1.2));
  hearth.add(makeBox(own, 0.28, 0.58, 0.28, matPillowCream, 0.78, 4.71, 1.6));
  // Glowing charcoal bed + crossed firewood logs
  hearth.add(makeBox(own, 1.45, 0.25, 2.4, matCharcoal, 0.08, 0.6, 0));
  hearth.add(makeBox(own, 1.15, 0.18, 1.9, matEmber, 0.18, 0.68, 0, 0, 0, 0, false));
  const fLogGeo = keep(new THREE.CylinderGeometry(0.26, 0.28, 2.3, 6));
  const log1 = new THREE.Mesh(fLogGeo, matBark);
  log1.position.set(0.24, 1.0, 0);
  log1.rotation.set(0.75, 0.3, 0.2);
  const log2 = new THREE.Mesh(fLogGeo, matBark);
  log2.position.set(0.18, 1.0, 0.12);
  log2.rotation.set(-0.78, -0.25, -0.18);
  hearth.add(log1, log2);

  // Layered animated pixel-art flames
  const flames = [];
  const flameGeo = keep(new THREE.PlaneGeometry(2.0, 2.25));
  for (let i = 0; i < 3; i++) {
    const f = new THREE.Mesh(flameGeo, matFlame);
    f.position.set(0.26 + (i - 1) * 0.14, 1.85, (i - 1) * 0.55);
    f.rotation.y = Math.PI / 2 + (i - 1) * 0.45;
    f.userData.phase = i * 2.1;
    hearth.add(f);
    flames.push(f);
  }
  // Rising glowing ember sparks
  const sparks = [];
  const sparkGeo = keep(new THREE.BoxGeometry(0.16, 0.16, 0.16));
  for (let i = 0; i < 8; i++) {
    const sp = new THREE.Mesh(sparkGeo, matSpark);
    sp.userData.phase = i / 8;
    sp.userData.zOff = ((i * 7) % 10 - 5) * 0.17;
    hearth.add(sp);
    sparks.push(sp);
  }
  // Warm flickering fireplace light!
  const fireLight = new THREE.PointLight("#ff8533", 36, 38, 1.3);
  fireLight.position.set(1.5, 2.2, 0);
  hearth.add(fireLight);
  group.add(hearth);

  // Firewood stack beside the hearth
  const stackGeo = keep(new THREE.CylinderGeometry(0.26, 0.26, 1.9, 6).rotateZ(Math.PI / 2));
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3 - (row === 2 ? 1 : 0); col++) {
      const l = new THREE.Mesh(stackGeo, matBark);
      l.position.set(-16.0, 0.26 + row * 0.45, 2.95 + col * 0.56 + (row === 2 ? 0.28 : 0));
      l.castShadow = l.receiveShadow = true;
      group.add(l);
    }
  }

  // ---- SOFÁS DE MADEIRA + ALMOFADAS ----
  function buildSofa({ width, clothMat, pillows }) {
    const s = new THREE.Group();
    const depth = 2.65;
    const seatY = 1.2;
    // Sturdy wooden legs & base frame
    for (const lx of [-width / 2 + 0.35, width / 2 - 0.35]) {
      for (const lz of [-depth / 2 + 0.28, depth / 2 - 0.28]) {
        s.add(makeBox(own, 0.36, 0.68, 0.36, matSofaWood, lx, 0.34, lz));
      }
    }
    s.add(makeBox(own, width, 0.38, depth, matSofaWood, 0, 0.74, 0));
    // Wooden side armrests with upholstered tops
    for (const side of [-1, 1]) {
      s.add(makeBox(own, 0.52, 1.45, depth, matSofaWood, side * (width / 2 - 0.26), 1.42, 0));
      s.add(makeBox(own, 0.6, 0.28, depth + 0.08, clothMat, side * (width / 2 - 0.26), 2.2, 0));
    }
    // Plush seat cushions (divided cleanly into segments)
    const innerW = width - 1.12;
    const segs = width > 7.0 ? 3 : 2;
    const segW = innerW / segs - 0.08;
    for (let i = 0; i < segs; i++) {
      const sx = -innerW / 2 + (i + 0.5) * (innerW / segs);
      s.add(makeBox(own, segW, 0.58, depth - 0.38, clothMat, sx, seatY, 0.12));
      // Backrest cushion (slightly angled)
      s.add(makeBox(own, segW, 1.55, 0.6, clothMat, sx, seatY + 0.96, -depth / 2 + 0.46, -0.14, 0, 0));
    }
    // Wooden back rail
    s.add(makeBox(own, width, 1.65, 0.28, matSofaWood, 0, seatY + 0.8, -depth / 2 + 0.14));
    // Decorative pillows
    for (const [px, py, pz, ry, rz, pMat] of pillows) {
      s.add(makeBox(own, 0.96, 0.84, 0.4, pMat, px, py, pz, -0.18, ry, rz));
    }
    return s;
  }

  // Main 3-seater sofa (facing UP toward the TV & floor console!)
  const sofaMain = buildSofa({
    width: 8.4,
    clothMat: matSofaCloth,
    pillows: [
      [-2.95, 1.88, -0.48, 0.32, 0.12, matPillowGold],
      [2.95, 1.88, -0.48, -0.35, -0.1, matPillowCream],
      [0.25, 1.82, -0.52, 0.08, 0.04, matPillowRust],
    ],
  });
  sofaMain.position.set(5.2, 0, 3.8);
  sofaMain.rotation.y = Math.PI; // back toward south, seat facing north (-Z) toward TV!
  group.add(sofaMain);

  // Side 2-seater loveseat (along east wall, facing LEFT toward hearth & rug!)
  const sofaSide = buildSofa({
    width: 6.2,
    clothMat: matSofaCloth2,
    pillows: [
      [-1.95, 1.86, -0.48, 0.28, 0.1, matPillowCream],
      [1.9, 1.86, -0.48, -0.3, -0.08, matPillowTeal],
    ],
  });
  sofaSide.position.set(14.6, 0, -1.8);
  sofaSide.rotation.y = -Math.PI / 2; // seat facing west (-X) toward the hearth!
  group.add(sofaSide);

  // Low rustic wooden coffee table with two mugs & an open book
  const table = new THREE.Group();
  table.position.set(-6.8, 0, -2.2);
  table.add(makeBox(own, 4.0, 0.26, 2.4, matFloor, 0, 1.15, 0));
  for (const lx of [-1.6, 1.6]) {
    for (const lz of [-0.9, 0.9]) table.add(makeBox(own, 0.28, 1.1, 0.28, matBark, lx, 0.55, lz));
  }
  // Coffee mugs & book on the table
  table.add(makeBox(own, 0.4, 0.44, 0.4, matPillowCream, -1.1, 1.5, 0.32));
  table.add(makeBox(own, 0.4, 0.44, 0.4, matPillowGold, -0.45, 1.5, -0.42));
  table.add(makeBox(own, 1.05, 0.16, 0.78, matBlue, 0.85, 1.36, 0.12, 0, 0.22, 0));
  table.add(makeBox(own, 0.96, 0.14, 0.7, matPillowCream, 0.85, 1.4, 0.12, 0, 0.22, 0));
  group.add(table);

  // ---- TV RETRÔ CRT + RACK DE MADEIRA (North wall, x = 5.2, z = -11.6) ----
  const tvArea = new THREE.Group();
  tvArea.position.set(5.2, 0, -11.6);
  // Low wooden media rack
  tvArea.add(makeBox(own, 6.4, 0.28, 2.6, matFloor, 0, 1.6, 0));
  tvArea.add(makeBox(own, 6.0, 0.2, 2.3, matFloor, 0, 0.62, 0));
  for (const lx of [-2.9, 2.9]) {
    for (const lz of [-1.05, 1.05]) tvArea.add(makeBox(own, 0.3, 1.55, 0.3, matBark, lx, 0.78, lz));
  }
  // VHS tapes / books tucked on the lower rack shelf
  tvArea.add(makeBox(own, 1.05, 0.28, 0.82, matRed, -1.75, 0.86, 0.25, 0, 0.1, 0));
  tvArea.add(makeBox(own, 1.05, 0.28, 0.82, matBlue, -1.7, 1.14, 0.2, 0, -0.05, 0));
  tvArea.add(makeBox(own, 1.05, 0.28, 0.82, matGreen, 1.8, 0.86, 0.15, 0, -0.15, 0));

  // Classic chunky retro CRT Television
  tvArea.add(makeBox(own, 4.0, 3.1, 2.5, matDark, 0, 3.3, -0.06));
  tvArea.add(makeBox(own, 2.9, 2.2, 0.95, matMidGray, 0, 3.28, -1.35)); // CRT tube bulge at back
  // Front bezel & glowing animated pixel screen
  tvArea.add(makeBox(own, 4.1, 3.2, 0.2, matMidGray, 0, 3.3, 1.14));
  const screenMesh = new THREE.Mesh(keep(new THREE.PlaneGeometry(2.85, 2.25)), matTvScreen);
  screenMesh.position.set(-0.34, 3.36, 1.27);
  tvArea.add(screenMesh);
  // Retro channel dials & speaker grille on right side of TV front
  tvArea.add(makeBox(own, 0.5, 0.5, 0.18, matDark, 1.54, 4.0, 1.25));
  tvArea.add(makeBox(own, 0.5, 0.5, 0.18, matDark, 1.54, 3.28, 1.25));
  tvArea.add(makeBox(own, 0.56, 0.78, 0.14, matCharcoal, 1.54, 2.4, 1.24));
  // Rabbit-ear V antennas on top of the TV!
  tvArea.add(makeBox(own, 0.78, 0.24, 0.65, matMidGray, 0, 4.96, 0));
  tvArea.add(makeBox(own, 0.09, 1.75, 0.09, matConsole, -0.54, 5.7, 0, 0, 0, 0.45));
  tvArea.add(makeBox(own, 0.09, 1.75, 0.09, matConsole, 0.54, 5.7, 0, 0, 0, -0.45));

  // Soft retro screen glow light on the floor & console
  const tvLight = new THREE.PointLight("#7ca8ff", 12, 18, 1.5);
  tvLight.position.set(0, 3.3, 2.6);
  tvArea.add(tvLight);
  group.add(tvArea);

  // ---- CONSOLE DE VIDEOGAME NO CHÃO + 2 CONTROLES + CARTUCHOS (x = 5.2, z = -7.2) ----
  const consoleGroup = new THREE.Group();
  consoleGroup.position.set(5.2, 0.06, -7.2);
  // Retro 16-bit console body (SNES-inspired pixel silhouette)
  consoleGroup.add(makeBox(own, 2.1, 0.48, 1.65, matConsole, 0, 0.24, 0));
  consoleGroup.add(makeBox(own, 1.75, 0.16, 1.3, matMidGray, 0, 0.51, -0.05));
  // Purple power/reset switches & glowing red power LED
  consoleGroup.add(makeBox(own, 0.3, 0.16, 0.38, matPurple, -0.55, 0.56, 0.36));
  consoleGroup.add(makeBox(own, 0.3, 0.16, 0.38, matPurple, 0.55, 0.56, 0.36));
  consoleGroup.add(makeBox(own, 0.14, 0.12, 0.14, matRed, -0.84, 0.5, 0.62, 0, 0, 0, false));
  // Game cartridge plugged vertically into the slot!
  consoleGroup.add(makeBox(own, 1.08, 0.62, 0.25, matMidGray, 0, 0.82, -0.25));
  consoleGroup.add(makeBox(own, 0.82, 0.38, 0.27, matYellow, 0, 0.86, -0.25));
  // AV cable running back from console to the TV rack
  consoleGroup.add(makeBox(own, 0.1, 0.08, 3.1, matDark, 0.2, 0.05, -2.25));

  // Two retro gamepads resting on the rug/floor with cords to the console!
  function buildController(x, z, rotY) {
    const pad = new THREE.Group();
    pad.position.set(x, 0.08, z);
    pad.rotation.y = rotY;
    pad.add(makeBox(own, 0.98, 0.16, 0.52, matConsole, 0, 0, 0));
    pad.add(makeBox(own, 0.27, 0.07, 0.09, matDark, -0.27, 0.09, 0));
    pad.add(makeBox(own, 0.09, 0.07, 0.27, matDark, -0.27, 0.09, 0));
    pad.add(makeBox(own, 0.11, 0.07, 0.11, matPurple, 0.31, 0.09, -0.08));
    pad.add(makeBox(own, 0.11, 0.07, 0.11, matRed, 0.2, 0.09, 0.08));
    pad.add(makeBox(own, 0.11, 0.07, 0.11, matBlue, 0.38, 0.09, 0.04));
    return pad;
  }
  consoleGroup.add(buildController(-1.6, 1.85, 0.28));
  consoleGroup.add(buildController(1.6, 1.9, -0.34));
  // Controller cords curving end-to-end from front ports to each gamepad
  consoleGroup.add(makeBox(own, 0.08, 0.05, 0.74, matDark, -0.65, 0.04, 1.1, 0, -0.69, 0));
  consoleGroup.add(makeBox(own, 0.08, 0.05, 0.8, matDark, -1.22, 0.04, 1.59, 0, -1.01, 0));
  consoleGroup.add(makeBox(own, 0.08, 0.05, 0.74, matDark, 0.65, 0.04, 1.11, 0, 0.67, 0));
  consoleGroup.add(makeBox(own, 0.08, 0.05, 0.8, matDark, 1.22, 0.04, 1.62, 0, 0.99, 0));

  // Stack of colorful game cartridge boxes on the floor next to the console
  consoleGroup.add(makeBox(own, 0.85, 0.2, 1.05, matRed, -1.95, 0.1, -0.3, 0, 0.18, 0));
  consoleGroup.add(makeBox(own, 0.85, 0.2, 1.05, matBlue, -1.9, 0.3, -0.24, 0, -0.1, 0));
  consoleGroup.add(makeBox(own, 0.85, 0.2, 1.05, matGreen, -1.92, 0.5, -0.27, 0, 0.25, 0));

  group.add(consoleGroup);

  // Two plush floor cushions right behind the controllers (sit spots for gaming on the floor!)
  group.add(makeBox(own, 1.9, 0.4, 1.7, matPillowGold, 3.4, 0.22, -3.2, 0, 0.12, 0));
  group.add(makeBox(own, 1.9, 0.4, 1.7, matPillowTeal, 7.0, 0.22, -3.2, 0, -0.15, 0));

  // Warm ambient ceiling lamp glow + subtle lounge fill so the larger cabin reads warmly at night
  const roomLight = new THREE.PointLight("#ffd6a3", 22, 54, 1.1);
  roomLight.position.set(1.5, 9.8, 1.5);
  group.add(roomLight);
  const loungeFill = new THREE.PointLight("#ffd8a8", 10, 34, 1.2);
  loungeFill.position.set(-7.5, 9.2, 5.5);
  group.add(loungeFill);

  // ---- the walls, seen as the camera turns ----
  // The front wall, with the door and a window at each side of it, as the cabin looks from outside.
  const front = new THREE.Group();
  const doorW = 3.4,
    doorH = 5.6,
    frontZ = d / 2 + 0.1,
    inner = frontZ - 0.3;
  for (const s of [-1, 1]) {
    const len = w / 2 + 0.4 - doorW / 2;
    front.add(makeBox(own, len, wallH, 0.6, matWall, s * (doorW / 2 + len / 2), wallH / 2, frontZ));
    const wx = s * 6;
    front.add(makeBox(own, 4.4, 3.8, 0.24, matBark, wx, 5.2, inner - 0.02));
    front.add(makeBox(own, 3.7, 3.1, 0.28, matSky, wx, 5.2, inner - 0.05, 0, 0, 0, false));
    front.add(makeBox(own, 0.2, 3.2, 0.34, matBark, wx, 5.2, inner - 0.08));
    front.add(makeBox(own, 3.8, 0.2, 0.34, matBark, wx, 5.2, inner - 0.08));
    front.add(makeBox(own, 4.8, 0.28, 0.7, matBark, wx, 3.2, inner - 0.2));
    front.add(makeBox(own, 0.3, doorH, 0.8, matBark, s * (doorW / 2 - 0.15), doorH / 2, frontZ));
  }
  front.add(makeBox(own, doorW, wallH - doorH, 0.6, matWall, 0, doorH + (wallH - doorH) / 2, frontZ));
  front.add(makeBox(own, doorW - 0.6, doorH - 0.3, 0.3, matFrontDoor, 0, (doorH - 0.3) / 2, frontZ));
  front.add(makeBox(own, doorW, 0.3, 0.8, matBark, 0, doorH - 0.15, frontZ));
  front.add(makeBox(own, 0.25, 0.25, 0.25, matGold, 0.9, 2.6, inner + 0.05));
  front.add(makeBox(own, w + 0.4, 0.45, 0.5, matBark, 0, wallH - 0.15, d / 2 - 0.35));

  // what stands on each wall; `out` points away from the room
  group.updateMatrixWorld(true);
  const walls = [
    { out: [0, -1], is: (b) => b.max.z <= -d / 2 + 1 },
    { out: [-1, 0], is: (b) => b.max.x <= -w / 2 + 1.7 },
    { out: [1, 0], is: (b) => b.min.x >= w / 2 - 1.7 },
  ].map(({ out, is }) => ({ out, parts: group.children.filter((o) => (o.isMesh || o.isGroup) && !o.userData.column && is(new THREE.Box3().setFromObject(o))) }));
  walls.push({ out: [0, 1], parts: [front] });
  group.add(front);
  // a wall taken away leaves its low wooden part
  const LOW = 1.2;
  for (const wall of walls) {
    const [ox, oz] = wall.out,
      low = new THREE.Group();
    const piece = (len, at) => {
      const x = ox ? ox * (w / 2 + 0.1) : at,
        z = ox ? at : oz * (d / 2 + 0.1);
      low.add(makeBox(own, ox ? 0.6 : len, LOW, ox ? len : 0.6, matWall, x, LOW / 2, z));
      low.add(makeBox(own, ox ? 0.7 : len, 0.16, ox ? len : 0.7, matBark, x, LOW + 0.08, z));
    };
    if (ox) piece(d - 0.4, 0);
    else if (oz < 0) piece(w + 0.8, 0);
    else for (const s of [-1, 1]) piece(w / 2 + 0.4 - doorW / 2, s * (doorW / 2 + (w / 2 + 0.4 - doorW / 2) / 2)); // the way out stays open
    low.visible = false;
    group.add(low);
    wall.low = low;
  }

  // the chimney, the mantel and its candles: taken away with the west wall, and the firebox comes down to the low part
  const chimney = hearth.children.filter((o) => o.isMesh && o.position.y >= 4);

  let lastTvTick = -1;
  return {
    group,
    update(t, night = 0.7, yaw = 0) {
      const lowHearth = -Math.sin(yaw) > 0.5; // the camera on the west side
      for (const o of chimney) o.visible = !lowHearth;
      hearth.scale.y = lowHearth ? 0.3 : 1;
      for (const { out, parts, low } of walls) {
        const near = out[0] * Math.sin(yaw) + out[1] * Math.cos(yaw) > 0.5; // between the camera and the room
        for (const o of parts) o.visible = !near;
        low.visible = near;
      }
      // Flickering hearth flames & warm light
      const flicker = Math.sin(t * 11) * 2.8 + Math.sin(t * 19.3) * 1.8;
      fireLight.intensity = 32 + night * 10 + flicker;
      for (const f of flames) {
        const ph = t * 8.5 + f.userData.phase;
        f.scale.set(0.92 + Math.sin(ph) * 0.14, 0.9 + Math.cos(ph * 1.3) * 0.18, 1);
      }
      for (const sp of sparks) {
        const p = (t * 0.65 + sp.userData.phase) % 1;
        sp.position.set(
          0.3 + Math.sin(t * 5 + sp.userData.phase * 12) * 0.22,
          1.4 + p * 2.5,
          sp.userData.zOff + Math.cos(t * 3 + sp.userData.phase * 8) * 0.15,
        );
        sp.scale.setScalar(1 - p * 0.7);
      }
      // Update retro TV pixel screen at ~12 fps (crisp classic game feel, zero CPU waste)
      const tick = Math.floor(t * 12);
      if (tick !== lastTvTick) {
        lastTvTick = tick;
        tvScreen.drawFrame(t);
      }
      tvLight.intensity = 10 + night * 5 + Math.sin(t * 4) * 0.9;
      // Back window reflects day vs starry night sky
      matSky.color.setHex(night > 0.5 ? 0x162244 : 0x7cb9e8);
    },
    dispose() {
      group.removeFromParent();
      own.forEach((x) => x.dispose?.());
    },
  };
}
