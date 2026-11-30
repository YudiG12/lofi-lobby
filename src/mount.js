// Mounts: original pixel-art animals a trainer rides (the list is src/mount-kinds.js).
//
// Each mount is drawn in code, once, into a small sheet: 4 directions (down, up, left, right) x 3 frames
// (standing, and two walking frames). Every frame is drawn twice, in two rows:
//  - row 0, the whole animal: drawn just behind the trainer;
//  - row 1, only what is in front of the trainer: the flanks under the saddle, the legs, and the head
//    when it faces us (the tail from the back). Drawn just in front of the trainer.
// So the trainer sits *in* the saddle: its legs disappear behind the animal's side, as a rider's would.
// The trainer itself uses the sitting frames of its own sheet (the ones drawn for surfing).
//
// The sheet's pixel is a trainer sheet's pixel (5 world units per 32 px), and the bottom of each frame
// is the ground, under the hooves.
import * as THREE from "three";
import { MOUNTS } from "./mount-kinds.js";

export const MOUNT_W = 40;
export const MOUNT_H = 32;
const DIRS = ["down", "up", "left", "right"];
const FRAMES = 3; // 0 standing, 1-2 walking
const PX = 5 / 32; // one pixel in world units

// one frame: the colour of each pixel, whether it is in front of the trainer, and where the trainer sits
function drawFrame(K, dir, f) {
  const col = Array.from({ length: MOUNT_H }, () => Array(MOUNT_W).fill(null));
  const front = Array.from({ length: MOUNT_H }, () => Array(MOUNT_W).fill(false));
  const pal = K.pal;
  const set = (x, y, c, fr = false) => {
    x = Math.round(x);
    y = Math.round(y);
    if (x < 0 || x >= MOUNT_W || y < 0 || y >= MOUNT_H || !c) return;
    col[y][x] = c;
    front[y][x] = fr;
  };
  const rect = (x, y, w, h, c, fr) => {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) set(x + i, y + j, c, fr);
  };
  // a filled ellipse; `shade(v, u)` picks the colour from where the pixel is in it (v: -1 top, 1 bottom)
  const ell = (cx, cy, rx, ry, shade, fr, tilt = 0) => {
    const cs = Math.cos(tilt),
      sn = Math.sin(tilt);
    for (let y = Math.floor(cy - ry - 2); y <= Math.ceil(cy + ry + 2); y++)
      for (let x = Math.floor(cx - rx - 2); x <= Math.ceil(cx + rx + 2); x++) {
        const u = ((x - cx) * cs + (y - cy) * sn) / rx,
          v = (-(x - cx) * sn + (y - cy) * cs) / ry;
        if (u * u + v * v <= 1) set(x, y, typeof shade === "function" ? shade(v, u, x, y) : shade, typeof fr === "function" ? fr(x, y) : fr);
      }
  };
  // fur lit from above: light on top, darker underneath (or the belly, for who has one)
  const fur = (v) => (v < -0.45 ? pal.light : pal.belly && v > 0.35 ? pal.belly : v > 0.55 ? pal.dark : pal.base);
  const plain = (v) => (v < -0.4 ? pal.light : v > 0.5 ? pal.dark : pal.base);

  const L = K.legs;
  const bob = f === 2 ? -1 : 0; // the body rises a pixel as the legs pass each other
  const side = dir === "left" || dir === "right";
  const rx = side ? K.body.rx : K.body.rx - 4;
  const ry = K.body.ry;
  const cx = side ? 21 : 20;
  const cy = 31 - L - ry + 1 + bob;
  const saddleTop = cy - ry - 1;
  const below = (x, y) => y >= saddleTop + 2; // in front of the trainer's legs

  // a leg from under the body to the ground: the fur, the lower leg (black stockings on the guará), the paw
  const leg = (x, far, up = 0) => {
    const knee = 31 - Math.ceil(L * 0.55);
    for (let y = cy + ry - 3; y <= 31 - up; y++) {
      const paw = y === 31 - up;
      const c = paw ? pal.legDark : y >= knee ? (far ? pal.legDark : pal.leg) : far ? pal.dark : pal.base;
      set(x, y, c, true);
      set(x + 1, y, paw ? pal.legDark : far ? pal.legDark : y >= knee ? pal.leg : pal.dark, true);
    }
  };
  const isFur = (c) => c === pal.light || c === pal.base || c === pal.dark || c === pal.belly;
  // the jaguar's rosettes: little dark marks at fixed spots on the fur
  const rosettes = (pts) => {
    if (!K.spots) return;
    for (const [x, y] of pts)
      for (const [a, b] of [[0, 0], [1, 0], [0, 1]]) {
        const X = x + a,
          Y = y + b;
        if (Y >= 0 && Y < MOUNT_H && X >= 0 && X < MOUNT_W && isFur(col[Y][X])) set(X, Y, pal.accent, front[Y][X]);
      }
  };

  // the saddle across the back, under where the trainer sits (before the head, which can cover it)
  const saddle = () => {
    const x0 = cx - 5,
      w = 10;
    rect(x0 + 1, saddleTop, w - 2, 1, pal.saddleLight, false);
    rect(x0, saddleTop + 1, w, 1, pal.saddle, false);
    rect(x0, saddleTop + 2, w, 1, pal.saddle, true);
    rect(x0, saddleTop + 3, w, 1, pal.saddleTrim, true);
    if (side) rect(x0 + 2, saddleTop + 4, w - 4, 2, pal.saddle, true), rect(x0 + 2, saddleTop + 6, w - 4, 1, pal.saddleTrim, true);
  };

  if (side) {
    // drawn facing left; facing right is the mirror image
    const stride = f === 1 ? 2 : 0;
    // the far legs first (darker), behind the body
    leg(cx - rx + 6 + stride / 2, true);
    leg(cx + rx - 7 - stride / 2, true);
    // the tail, behind the body
    if (K.tail === "bushy") {
      ell(cx + rx + 2, cy + 1, 2.4, 4, (v) => (v > 0.35 ? pal.tip : v < -0.4 ? pal.light : pal.base), below, -0.5);
    } else if (K.tail === "long") {
      const pts = [[0, -2], [1, -2], [2, -1], [3, 0], [4, 1], [5, 2], [5, 3], [6, 4], [6, 5], [7, 5], [8, 4]];
      pts.forEach(([a, b], i) => {
        const c = i >= pts.length - 2 || i % 3 === 2 ? pal.tip : pal.base;
        set(cx + rx - 1 + a, cy + b, c, below(0, cy + b));
        set(cx + rx - 1 + a, cy + b + 1, i >= pts.length - 2 ? pal.tip : pal.dark, below(0, cy + b + 1));
      });
    }
    ell(cx, cy, rx, ry, fur, below);
    rosettes([[cx - 7, cy - 1], [cx - 3, cy + 2], [cx + 1, cy - 2], [cx + 5, cy + 1], [cx + 8, cy - 2], [cx - 5, cy - 3], [cx + 3, cy + 3], [cx - 9, cy + 2]]);
    // the near legs, in front
    leg(cx - rx + 3 - stride, false);
    leg(cx + rx - 5 + stride, false);
    saddle();

    // neck and head
    if (K.head === "wolf") {
      const hx = cx - rx - 1,
        hy = cy - ry - 3;
      for (let t = 0; t <= 1; t += 0.1) ell(cx - rx + 3 + (hx + 2 - (cx - rx + 3)) * t, cy - 1 + (hy + 2 - (cy - 1)) * t, 2.3, 2.3, plain, false);
      // the mane: a dark crest down the back of the neck
      for (let t = 0; t <= 1; t += 0.1) set(cx - rx + 5 + (hx + 3 - (cx - rx + 5)) * t, cy - ry + (hy - (cy - ry)) * t, pal.accent);
      for (let x = cx - rx + 5; x < cx - 4; x++) set(x, cy - ry, pal.accent);
      // the ears, big and upright (the far one darker, behind)
      const ear = (x, c, inner) => {
        rect(x, hy - 3, 3, 2, c);
        rect(x, hy - 5, 2, 2, c);
        set(x, hy - 6, c);
        if (inner) set(x + 1, hy - 3, pal.ear), set(x, hy - 4, pal.ear);
      };
      ear(hx + 2, pal.dark, false);
      ell(hx, hy, 3.6, 3, plain, false);
      ell(hx - 4, hy + 1.4, 3, 1.4, (v) => (v < -0.2 ? pal.base : pal.dark), false);
      ear(hx, pal.base, true);
      set(hx - 7, hy + 1, pal.nose), set(hx - 7, hy + 2, pal.nose);
      set(hx - 1, hy - 1, pal.nose); // the eye
      rect(hx - 1, hy + 3, 3, 2, pal.tip); // the white throat
    } else if (K.head === "cat") {
      const hx = cx - rx,
        hy = cy - ry - 1;
      ell(hx + 2, hy + 2, 3, 3, plain, false); // the neck
      ell(hx, hy, 3.7, 3.2, plain, false);
      ell(hx - 3, hy + 1.3, 1.9, 1.5, pal.belly, false);
      set(hx - 5, hy + 0, pal.nose), set(hx - 5, hy + 1, pal.nose);
      set(hx - 1, hy - 1, pal.outline); // the eye
      // small round ears, black at the back
      rect(hx + 1, hy - 4, 2, 2, pal.base);
      set(hx + 2, hy - 4, pal.ear);
      rosettes([[hx + 1, hy - 2], [hx + 2, hy + 1]]);
    } else {
      // capybara: a blocky head held low, the snout darker
      const hx = cx - rx - 1,
        hy = cy - ry + 1;
      for (let y = hy - 3; y <= hy + 3; y++)
        for (let x = hx - 6; x <= hx + 3; x++) {
          const corner = (x === hx - 6 && (y === hy - 3 || y === hy + 3)) || (x === hx + 3 && y === hy - 3);
          if (!corner) set(x, y, x <= hx - 5 ? pal.tip : y < hy - 1 ? pal.light : y > hy + 1 ? pal.dark : pal.base);
        }
      set(hx - 6, hy - 1, pal.nose); // the nostril
      set(hx - 1, hy - 2, pal.nose), set(hx - 1, hy - 1, pal.nose); // the eye
      rect(hx + 1, hy - 5, 2, 2, pal.ear); // the little ear
    }
  } else {
    // facing us (down) or away from us (up): the body seen end-on
    const lx = cx - rx + 2,
      rxl = cx + rx - 3;
    const upL = f === 1 ? 1 : 0,
      upR = f === 2 ? 1 : 0;
    if (dir === "up") {
      // the head, beyond the body (mostly behind the trainer)
      const hy = saddleTop - 2;
      if (K.head === "wolf") {
        rect(cx - 5, hy - 6, 3, 4, pal.dark), rect(cx + 3, hy - 6, 3, 4, pal.dark);
        set(cx - 5, hy - 7, pal.dark), set(cx + 5, hy - 7, pal.dark);
      } else if (K.head === "cat") rect(cx - 4, hy - 4, 2, 2, pal.ear), rect(cx + 3, hy - 4, 2, 2, pal.ear);
      else set(cx - 3, hy - 3, pal.ear), set(cx + 3, hy - 3, pal.ear);
      ell(cx, hy, 3.6, 3, plain, false);
      if (K.head === "wolf") rect(cx - 1, hy - 1, 3, 4, pal.accent); // the mane down the neck
    }
    leg(lx, false, upL);
    leg(rxl, false, upR);
    ell(cx, cy, rx, ry, dir === "up" ? plain : fur, below);
    rosettes([[cx - 4, cy - 1], [cx + 3, cy + 1], [cx - 1, cy + 3], [cx + 1, cy - 3]]);
    // the saddle's flaps down both sides
    for (const x of [cx - rx, cx + rx - 1]) {
      rect(x, cy - ry + 1, 2, 4, pal.saddle, (x2, y2) => below(x2, y2));
      rect(x, cy - ry + 5, 2, 1, pal.saddleTrim, true);
    }
    saddle();
    if (dir === "up") {
      if (K.tail === "bushy") ell(cx, cy + 3, 2.2, 4.2, (v) => (v > 0.3 ? pal.tip : v < -0.4 ? pal.light : pal.base), true);
      else if (K.tail === "long")
        [[0, 0], [0, 1], [0, 2], [0, 3], [1, 4], [1, 5], [2, 6], [3, 6], [4, 5]].forEach(([a, b], i, all) =>
          rect(cx + a, cy + b, 1, 1, i >= all.length - 2 || i % 3 === 2 ? pal.tip : pal.base, true),
        );
    } else {
      // facing us: the head in front of the trainer
      const hy = cy - 2;
      if (K.head === "wolf") {
        ell(cx, hy - 2, 4, 2, pal.accent, false); // the mane, a ruff behind the head
        for (const s of [-1, 1]) {
          const x = s < 0 ? cx - 5 : cx + 3;
          rect(x, hy - 4, 3, 2, pal.base, true);
          rect(x + (s < 0 ? 0 : 1), hy - 6, 2, 2, pal.base, true);
          set(x + (s < 0 ? 0 : 2), hy - 7, pal.base, true);
          set(x + 1, hy - 4, pal.ear, true), set(x + (s < 0 ? 1 : 1), hy - 5, pal.ear, true);
        }
        ell(cx, hy, 4.2, 3.4, plain, true);
        ell(cx, hy + 2.4, 2.2, 1.5, pal.belly, true);
        rect(cx - 1, hy + 2, 2, 1, pal.nose, true);
        set(cx - 2, hy - 1, pal.nose, true), set(cx + 1, hy - 1, pal.nose, true);
        rect(cx - 1, hy + 4, 2, 2, pal.tip, true); // the white throat
      } else if (K.head === "cat") {
        rect(cx - 5, hy - 4, 2, 2, pal.base, true), rect(cx + 3, hy - 4, 2, 2, pal.base, true);
        set(cx - 5, hy - 4, pal.ear, true), set(cx + 4, hy - 4, pal.ear, true);
        ell(cx, hy, 4.4, 3.5, plain, true);
        ell(cx, hy + 2, 2.2, 1.4, pal.belly, true);
        rect(cx - 1, hy + 1, 2, 1, pal.nose, true);
        set(cx - 2, hy - 1, pal.outline, true), set(cx + 1, hy - 1, pal.outline, true);
        for (const [x, y] of [[cx, hy - 3], [cx - 3, hy - 2], [cx + 2, hy - 2]]) set(x, y, pal.accent, true);
      } else {
        set(cx - 4, hy - 4, pal.ear, true), set(cx + 3, hy - 4, pal.ear, true);
        for (let y = hy - 3; y <= hy + 3; y++)
          for (let x = cx - 4; x <= cx + 3; x++) {
            const corner = (x === cx - 4 || x === cx + 3) && (y === hy - 3 || y === hy + 3);
            if (!corner) set(x, y, y >= hy + 1 ? pal.tip : y < hy - 1 ? pal.light : pal.base, true);
          }
        set(cx - 2, hy + 2, pal.nose, true), set(cx + 1, hy + 2, pal.nose, true);
        set(cx - 3, hy - 1, pal.nose, true), set(cx + 2, hy - 1, pal.nose, true);
      }
    }
  }

  // the outline: every empty pixel touching the animal, on the layer of what it touches
  const out = col.map((r) => r.slice());
  const outFront = front.map((r) => r.slice());
  for (let y = 0; y < MOUNT_H; y++)
    for (let x = 0; x < MOUNT_W; x++) {
      if (col[y][x]) continue;
      let any = false,
        fr = false;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const c = col[y + b]?.[x + a];
        if (c) (any = true), (fr ||= front[y + b][x + a]);
      }
      if (any) (out[y][x] = pal.outline), (outFront[y][x] = fr);
    }
  // facing right: the mirror image of facing left
  if (dir === "right") out.forEach((r, y) => (r.reverse(), outFront[y].reverse()));
  return { col: out, front: outFront, riderRow: saddleTop + 3 };
}

// the sheet of one mount, drawn once and shared by everyone riding it
const sheets = new Map();
function sheetOf(kind) {
  if (sheets.has(kind)) return sheets.get(kind);
  const K = MOUNTS[kind];
  const cv = Object.assign(document.createElement("canvas"), { width: MOUNT_W * DIRS.length * FRAMES, height: MOUNT_H * 2 });
  const c = cv.getContext("2d");
  const riderRow = {};
  DIRS.forEach((dir, d) => {
    riderRow[dir] = [];
    for (let f = 0; f < FRAMES; f++) {
      const fr = drawFrame(K, dir, f);
      riderRow[dir][f] = fr.riderRow;
      const x0 = (d * FRAMES + f) * MOUNT_W;
      for (let y = 0; y < MOUNT_H; y++)
        for (let x = 0; x < MOUNT_W; x++) {
          const p = fr.col[y][x];
          if (!p) continue;
          c.fillStyle = p;
          c.fillRect(x0 + x, y, 1, 1);
          if (fr.front[y][x]) c.fillRect(x0 + x, MOUNT_H + y, 1, 1);
        }
    }
  });
  const tex = new THREE.CanvasTexture(cv);
  tex.magFilter = tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  const sheet = { tex, riderRow };
  sheets.set(kind, sheet);
  return sheet;
}

const geo = new THREE.PlaneGeometry(1, 1);
geo.translate(0, 0.5 - 0.25 / MOUNT_H, 0); // the hooves on the ground

function layerMesh(shadow) {
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ alphaTest: 0.5, side: THREE.DoubleSide }));
  if (shadow) {
    mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ alphaTest: 0.5, depthPacking: THREE.RGBADepthPacking });
    mesh.customDistanceMaterial = new THREE.MeshDistanceMaterial({ alphaTest: 0.5 });
  }
  mesh.castShadow = shadow;
  mesh.scale.set(MOUNT_W * PX, MOUNT_H * PX, 1);
  mesh.visible = false;
  return mesh;
}

// One rider's mount: the animal behind the trainer and the part of it in front. `feetDepth(mesh, feet,
// order)` gives a mesh the trainers' depth rule (src/main.js); the two layers take the rider's feet pulled
// a hair back and forth, so the trainer always lands between them.
export function createMountRig(scene, feetDepth) {
  const back = layerMesh(true),
    front = layerMesh(false);
  const backFeet = new THREE.Vector3(),
    frontFeet = new THREE.Vector3();
  feetDepth(back, backFeet, 9);
  feetDepth(front, frontFeet, 11);
  scene.add(back, front);
  let kind = 0;
  const _toCam = new THREE.Vector3();
  const use = (k) => {
    if (k === kind) return;
    kind = k;
    if (!k) return;
    const { tex } = sheetOf(k);
    for (const [m, row] of [[back, 0], [front, 1]]) {
      const t = tex.clone(); // shares the image: one upload for every rider of this mount
      t.repeat.set(1 / (DIRS.length * FRAMES), 0.5);
      t.offset.y = row === 0 ? 0.5 : 0;
      m.material.map = t;
      if (m.customDepthMaterial) m.customDepthMaterial.map = m.customDistanceMaterial.map = t;
      m.userData.tex?.dispose();
      m.userData.tex = t;
      for (const mat of [m.material, m.customDepthMaterial, m.customDistanceMaterial]) if (mat) mat.needsUpdate = true;
    }
  };
  return {
    back,
    front,
    get kind() {
      return kind;
    },
    // Shows mount `k` (0 hides it) at (x, y, z) on the ground, facing `dir`, on frame `f` (0 standing,
    // 1-2 walking), turned like the trainer. Returns how high the trainer's feet go, in world units.
    place(k, x, y, z, dir, f, rotation) {
      use(k);
      back.visible = front.visible = !!k;
      if (!k) return 0;
      const col = DIRS.indexOf(dir) * FRAMES + f;
      for (const m of [back, front]) {
        m.position.set(x, y, z);
        m.rotation.copy(rotation);
        m.userData.tex.offset.x = col / (DIRS.length * FRAMES);
      }
      // the trainer's lowest pixel is 2 px over the bottom of its frame (src/main.js: characterGeo)
      return (MOUNT_H - 1 - sheetOf(k).riderRow[dir][f]) * PX - 0.0625;
    },
    // after the rider's feet are set: the two layers just behind and just in front of them
    setFeet(feet, camera) {
      _toCam.copy(camera.position).sub(feet).normalize();
      backFeet.copy(feet).addScaledVector(_toCam, -0.08);
      frontFeet.copy(feet).addScaledVector(_toCam, 0.08);
    },
    dispose() {
      scene.remove(back, front);
      for (const m of [back, front]) {
        m.userData.tex?.dispose();
        m.material.dispose();
        m.customDepthMaterial?.dispose();
        m.customDistanceMaterial?.dispose();
      }
    },
  };
}

export const MOUNT_DIRS = DIRS;
export const MOUNT_FRAMES = FRAMES;
// the drawn sheet of mount `kind` (row 0 the whole animal, row 1 its front layer): for previews and tests
export const mountSheet = (kind) => sheetOf(kind).tex.image;
