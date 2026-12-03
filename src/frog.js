// Water lilies on the pond and a frog that hops between them. Where the frog is comes only from the
// room's clock (main.js passes roomNow()), so everyone sees it on the same pad, with no message.
import * as THREE from "three";
import { pixelTexture, RING_ROWS } from "./fishing.js";

// ---- Lily pads ----
const padMat = new THREE.MeshLambertMaterial({ color: "#4f8a3a", flatShading: true, side: THREE.DoubleSide });
const rimMat = new THREE.MeshLambertMaterial({ color: "#8a3b3b", flatShading: true, side: THREE.DoubleSide });
const petalMat = new THREE.MeshLambertMaterial({ color: "#f3c1d3", flatShading: true });
const heartMat = new THREE.MeshLambertMaterial({ color: "#f5d36b", flatShading: true });
const NOTCH = 0.35; // the slit every pad has, in radians

/** A giant water lily: a flat pad with a slit and its rim turned up, its origin on the water. */
export function createLilyPad(r, flower = false) {
  const g = new THREE.Group();
  const pad = new THREE.Mesh(new THREE.CircleGeometry(r, 20, NOTCH / 2, Math.PI * 2 - NOTCH).rotateX(-Math.PI / 2), padMat);
  pad.position.y = 0.02;
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.97, 0.14, 20, 1, true, Math.PI / 2 + NOTCH / 2, Math.PI * 2 - NOTCH), rimMat);
  rim.position.y = 0.07;
  g.add(pad, rim);
  g.rotation.y = r * 7.3; // the slits don't all point the same way
  if (flower) {
    // toward the back of the pad (north, away from the camera): the frog sits in the middle
    const bloom = new THREE.Group();
    bloom.position.set(Math.sin(g.rotation.y), 0, -Math.cos(g.rotation.y)).multiplyScalar(r * 0.5);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const petal = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), petalMat);
      petal.scale.set(1, 0.6, 1.8);
      petal.position.set(Math.cos(a) * 0.18, 0.14, Math.sin(a) * 0.18);
      petal.rotation.y = -a + Math.PI / 2;
      bloom.add(petal);
    }
    const heart = new THREE.Mesh(new THREE.OctahedronGeometry(0.1, 0), heartMat);
    heart.position.y = 0.2;
    bloom.add(heart);
    g.add(bloom);
  }
  g.traverse((o) => o.isMesh && (o.receiveShadow = true));
  return g;
}

// ---- Ripples: a faint ring opening slowly around each pad, each in its own time, as if it bobbed ----
const ringTex = pixelTexture(RING_ROWS, { o: "#cfe6ff" });
const RING_SIZE = 2 / 0.81; // the ring's diameter is 0.81 of its picture: a plane this many radii wide rings a pad
const RIPPLE_MS = 4800;
function ringMesh() {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: ringTex, transparent: true, opacity: 0, depthWrite: false }),
  );
  m.renderOrder = 8;
  return m;
}
/**
 * @param {number} r the pad's radius
 * @param {number} phase 0..1, so the pads don't all ripple together
 * @returns {{ mesh: THREE.Mesh, update(t: number): void }} mesh: put it on the water at the pad's middle
 */
export function createPadRipple(r, phase) {
  const mesh = ringMesh();
  return {
    mesh,
    update(t) {
      const k = (t / RIPPLE_MS + phase) % 1;
      mesh.scale.setScalar(r * RING_SIZE * (1.05 + k * 0.55));
      mesh.material.opacity = (1 - k) * k * 0.7; // fades in, then out: ~0.18 at most
    },
  };
}

// ---- Frog ----
// 3 frames side by side, 10x8 logical pixels each (a trainer's pixel), drawn
// at 2x: 0 sitting, 1 blink, 2 jumping. Olive and earth tones, lit from above, with a soft dark
// green outline instead of black, so it sits on the pads like it grew there.
const W = 10,
  H = 8,
  P = 2,
  FRAMES = 3;
const C = {
  light: "#9aae5a", body: "#728a3c", dark: "#52672b", deep: "#3d4f22", belly: "#c9c28a", bellyShade: "#a9a26c",
  eye: "#e6dfb0", pupil: "#22281a", mouth: "#3d4f22", outline: "#283219",
};
export const HOP_MS = 3500; // a hop to another pad this often
const JUMP_MS = 600; // how long a hop is in the air
const ARC = 0.9; // how high it goes at the middle of a hop
export const FROG_SIZE = (W * 5) / 32; // its width in the world: a pixel the size of a trainer's (5/32)

function drawFrame(c, f) {
  const grid = Array.from({ length: H }, () => Array(W).fill(null));
  const fill = (x, y, col) => x >= 0 && x < W && y >= 0 && y < H && (grid[y][x] = col);
  const jumping = f === 2;
  const top = jumping ? 1 : 2; // stretched up while in the air
  const bottom = jumping ? H - 2 : H - 1;
  // the body: a low dome, light on its back, darker down its sides, the belly pale in front
  for (let y = top; y <= bottom; y++)
    for (let x = 0; x < W; x++) {
      const dx = (x - 4.5) / 4.6,
        dy = (y - bottom) / (bottom - top + 0.6);
      if (dx * dx + dy * dy > 1) continue;
      const side = Math.abs(dx) > 0.72;
      fill(x, y, y === top ? C.light : side ? C.dark : C.body);
    }
  for (let y = top + 3; y <= bottom; y++) for (let x = 3; x <= 6; x++) fill(x, y, y === bottom ? C.bellyShade : C.belly);
  fill(3, top + 1, C.dark), fill(7, top + 2, C.dark); // a few spots
  // the eyes bulging on top, and the mouth under them
  for (const ex of [1, 7]) {
    fill(ex, top - 1, C.light), fill(ex + 1, top - 1, C.light);
    if (f === 1) fill(ex, top, C.dark), fill(ex + 1, top, C.dark);
    else fill(ex, top, C.eye), fill(ex + 1, top, C.eye), fill(ex === 1 ? ex + 1 : ex, top, C.pupil); // looking at the middle
  }
  for (let x = 3; x <= 6; x++) fill(x, top + 2, C.mouth);
  if (jumping) {
    // the back legs stretched down and out
    fill(1, H - 1, C.deep), fill(0, H - 1, C.deep), fill(8, H - 1, C.deep), fill(9, H - 1, C.deep);
  } else {
    // folded legs at the sides, the front feet in front
    fill(0, H - 2, C.deep), fill(0, H - 1, C.deep), fill(9, H - 2, C.deep), fill(9, H - 1, C.deep);
    fill(2, H - 1, C.deep), fill(7, H - 1, C.deep);
  }
  // the outline: every empty pixel touching the frog
  const out = grid.map((row) => row.slice());
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      if (!grid[y][x] && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => grid[y + b]?.[x + a]))
        out[y][x] = C.outline;
  const x0 = f * (W + 2) * P + P; // a pixel of room on each side for the outline
  for (let y = 0; y < H; y++)
    for (let x = -1; x <= W; x++) {
      const col = x < 0 || x === W ? (grid[y][x < 0 ? 0 : W - 1] ? C.outline : null) : out[y][x];
      if (col) {
        c.fillStyle = col;
        c.fillRect(x0 + x * P, y * P, P, P);
      }
    }
}

/**
 * @param {(a: number, b: number) => number} hash the room's shared hash (catHash), so every tab picks the same pad
 */
export function createFrog(hash) {
  const cv = Object.assign(document.createElement("canvas"), { width: (W + 2) * P * FRAMES, height: H * P });
  const c = cv.getContext("2d");
  for (let f = 0; f < FRAMES; f++) drawFrame(c, f);
  const tex = new THREE.CanvasTexture(cv);
  tex.magFilter = tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.repeat.set(1 / FRAMES, 1);
  const geo = new THREE.PlaneGeometry(1, H / (W + 2));
  geo.translate(0, H / (W + 2) / 2, 0); // feet at the origin
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshLambertMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.45, alphaTest: 0.5, side: THREE.DoubleSide }),
  );
  mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ map: tex, alphaTest: 0.5, depthPacking: THREE.RGBADepthPacking });
  mesh.castShadow = true;
  mesh.scale.set((FROG_SIZE * (W + 2)) / W, (FROG_SIZE * (W + 2)) / W, 1);
  mesh.visible = false; // until there are pads
  const splash = ringMesh(); // where it lands: a ring opens on the water
  splash.visible = false;

  const setFrame = (f) => (tex.offset.x = f / FRAMES);
  // The way it goes, worked out once from the pads: a walk where each hop is to one of the two
  // pads nearest the one it is on (or a pad that has it among its two nearest), and then the same
  // walk back, so it ends where it began and loops. Hop k is tour[k % length]: the same for everyone.
  let tour = [];
  const makeTour = (pads) => {
    const near = pads.map(() => new Set());
    pads.forEach((p, i) => {
      const byDistance = pads.map((q, j) => j).filter((j) => j !== i).sort((a, b) => p.distanceTo(pads[a]) - p.distanceTo(pads[b]));
      for (const j of byDistance.slice(0, 2)) near[i].add(j), near[j].add(i);
    });
    const walk = [0];
    for (let s = 1; s < 40; s++) {
      const at = walk[s - 1];
      const options = [...near[at]].filter((j) => j !== walk[s - 2]); // not straight back, if it can help it
      const pick = options.length ? options : [...near[at]];
      walk.push(pick[hash(5, s) % pick.length]);
    }
    tour = [...walk, ...walk.slice(1, -1).reverse()];
  };
  return {
    mesh,
    splash,
    /** @param {number} t room time @param {THREE.Vector3[]} pads where each pad's middle is */
    update(t, pads) {
      if (pads.length < 2) return;
      if (!tour.length) makeTour(pads);
      mesh.visible = true;
      const k = Math.floor(t / HOP_MS);
      const from = pads[tour[(k - 1) % tour.length]],
        to = pads[tour[k % tour.length]];
      const u = Math.min(1, (t - k * HOP_MS) / JUMP_MS);
      mesh.position.lerpVectors(from, to, u);
      mesh.position.y += Math.sin(Math.PI * u) * ARC;
      const since = t - k * HOP_MS - JUMP_MS; // since it landed
      splash.visible = since >= 0 && since < 1200;
      if (splash.visible) {
        const a = since / 1200;
        splash.position.set(to.x, to.y - 0.01, to.z);
        splash.scale.setScalar(FROG_SIZE * (1.2 + a * 1.8));
        splash.material.opacity = (1 - a) * 0.45;
      }
      if (u < 1) setFrame(2);
      else setFrame(t % 4000 < 150 ? 1 : 0); // blinks now and then
    },
  };
}
