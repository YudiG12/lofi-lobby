// The pond's island, east side: a mossy rock at its tip with a frog sitting on it, and water lilies
// in little clumps around the island, pink lotus flowers among them, loose petals on the water.
// What the frog does comes only from the room's clock (main.js passes roomNow()), the same for everyone.
import * as THREE from "three";
import { pixelTexture, RING_ROWS } from "./fishing.js";

// ---- Lily pads and lotus flowers ----
const padMat = new THREE.MeshLambertMaterial({ color: "#6fae4a", flatShading: true, side: THREE.DoubleSide });
const padEdgeMat = new THREE.MeshLambertMaterial({ color: "#4a8336", flatShading: true, side: THREE.DoubleSide });
const petalMat = new THREE.MeshLambertMaterial({ color: "#f2a2b9", flatShading: true });
const innerPetalMat = new THREE.MeshLambertMaterial({ color: "#f9cdd9", flatShading: true });
const heartMat = new THREE.MeshLambertMaterial({ color: "#f5d36b", flatShading: true });
const NOTCH = 0.4; // the slit every pad has, in radians

/** A lotus flower: an open ring of pink petals around a few paler ones standing up, a yellow heart. */
export function createLotus(size = 1) {
  const g = new THREE.Group();
  const petal = new THREE.OctahedronGeometry(0.15, 0);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const m = new THREE.Mesh(petal, petalMat);
    m.scale.set(0.9, 0.5, 1.9);
    m.position.set(Math.cos(a) * 0.2, 0.08, Math.sin(a) * 0.2);
    m.rotation.set(0, -a + Math.PI / 2, 0);
    m.rotateX(-0.35); // their tips lifted a little
    g.add(m);
  }
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    const m = new THREE.Mesh(petal, innerPetalMat);
    m.scale.set(0.8, 1.6, 0.8);
    m.position.set(Math.cos(a) * 0.08, 0.2, Math.sin(a) * 0.08);
    g.add(m);
  }
  const heart = new THREE.Mesh(new THREE.OctahedronGeometry(0.07, 0), heartMat);
  heart.position.y = 0.22;
  g.add(heart);
  g.scale.setScalar(size);
  return g;
}

/** A water lily pad lying on the water, a slit in it and its edge a shade darker; a lotus on it, maybe. */
export function createLilyPad(r, flower = false) {
  const g = new THREE.Group();
  const turn = r * 7.3; // the slits don't all point the same way
  const edge = new THREE.Mesh(new THREE.CircleGeometry(r, 18, turn + NOTCH / 2, Math.PI * 2 - NOTCH).rotateX(-Math.PI / 2), padEdgeMat);
  edge.position.y = 0.02;
  const pad = new THREE.Mesh(new THREE.CircleGeometry(r * 0.88, 18, turn + NOTCH / 2 + 0.05, Math.PI * 2 - NOTCH - 0.1).rotateX(-Math.PI / 2), padMat);
  pad.position.y = 0.035;
  g.add(edge, pad);
  if (flower) {
    const lotus = createLotus(0.8 + r * 0.35);
    lotus.position.set(-r * 0.15, 0.03, -r * 0.2); // a little toward the back of the pad
    g.add(lotus);
  }
  g.traverse((o) => o.isMesh && (o.receiveShadow = true));
  return g;
}

const looseGeo = new THREE.PlaneGeometry(0.16, 0.1).rotateX(-Math.PI / 2);
/** A petal fallen on the water. */
export function createLoosePetal(turn) {
  const m = new THREE.Mesh(looseGeo, petalMat);
  m.rotation.y = turn;
  return m;
}

// ---- The rock at the island's tip ----
const rockMats = ["#a57d5c", "#94704f", "#8a6446"].map((color) => new THREE.MeshLambertMaterial({ color, flatShading: true }));
const wetMat = new THREE.MeshLambertMaterial({ color: "#5e4634", flatShading: true });
const mossMat = new THREE.MeshLambertMaterial({ color: "#7fae3e", flatShading: true });
const bladeMat = new THREE.MeshLambertMaterial({ color: "#5f9a34", flatShading: true });
const snowMat = new THREE.MeshLambertMaterial({ color: "#f4f9ff", flatShading: true });
/**
 * A rock of a few blocks half in the water, moss on top and blades of grass around it; snow on it in December.
 * @returns {{ group: THREE.Group, seat: THREE.Vector3, setWinter(on: boolean): void }} origin on the water;
 *   seat: where the frog sits, in the group
 */
export function createRock() {
  const g = new THREE.Group();
  // a faceted lump: an icosahedron squashed and turned, its flat faces catching the light like chiselled pixels
  const lump = new THREE.IcosahedronGeometry(1, 0);
  const piece = (sx, sy, sz, x, y, z, turn, mat, parent = g) => {
    const m = new THREE.Mesh(lump, mat);
    m.scale.set(sx, sy, sz);
    m.position.set(x, y, z);
    m.rotation.set(0.1, turn, 0.05);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  piece(0.95, 0.38, 0.66, 0, 0.05, 0, 0.3, rockMats[1]); // the big slab, half in the water
  piece(0.55, 0.32, 0.46, 0.25, 0.46, -0.05, 1.1, rockMats[0]); // the boulder on it, the frog's seat
  piece(0.38, 0.22, 0.32, -0.72, 0.1, 0.3, 0.7, rockMats[2]); // a smaller one at its side
  piece(0.98, 0.06, 0.69, 0, -0.02, 0, 0.3, wetMat); // dark and wet where it meets the water
  // moss on the tops: [x, y, z, size]
  for (const [x, y, z, w] of [[-0.45, 0.36, -0.2, 0.2], [-0.15, 0.38, 0.3, 0.15], [0.5, 0.72, -0.25, 0.13], [-0.75, 0.29, 0.3, 0.14]])
    piece(w, 0.04, w * 0.8, x, y, z, x * 3, mossMat);
  for (const [x, z, h] of [[-1.0, -0.2, 0.45], [-0.95, 0.05, 0.3], [0.9, 0.4, 0.4], [0.75, 0.55, 0.28], [-0.3, 0.68, 0.32]]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.04, h, 0.04), bladeMat); // blades of grass in the water around it
    m.position.set(x, h / 2 - 0.05, z);
    g.add(m);
  }
  const snow = new THREE.Group();
  piece(0.7, 0.06, 0.5, -0.2, 0.38, 0.1, 0.3, snowMat, snow);
  piece(0.42, 0.06, 0.36, 0.25, 0.76, -0.05, 1.1, snowMat, snow);
  piece(0.26, 0.05, 0.22, -0.72, 0.29, 0.3, 0.7, snowMat, snow);
  snow.visible = false;
  g.add(snow);
  const SCALE = 1.4; // well bigger than the frog, like a rock and not a step
  g.scale.setScalar(SCALE);
  return { group: g, seat: new THREE.Vector3(0.25, 0.74, -0.05).multiplyScalar(SCALE), setWinter: (on) => ((snow.visible = on), bladeMat.color.set(on ? "#b59a5e" : "#5f9a34")) }; // the grass dries to straw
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
const PERCH_HOP_MS = 11000; // now and then it hops up and lands where it was
const JUMP_MS = 500; // how long a hop is in the air
const ARC = 0.35; // how high it goes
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

/** The frog: a pixel-art billboard sitting on its rock. */
export function createFrog() {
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
  mesh.visible = false; // until it has its rock

  const setFrame = (f) => (tex.offset.x = f / FRAMES);
  return {
    mesh,
    /** @param {number} t room time @param {THREE.Vector3} seat where it sits (its rock's top), in the world */
    update(t, seat) {
      mesh.visible = true;
      const u = (t % PERCH_HOP_MS) / JUMP_MS; // a little hop at the start of each stretch
      mesh.position.copy(seat);
      if (u < 1) mesh.position.y += Math.sin(Math.PI * u) * ARC;
      if (u < 1) setFrame(2);
      else setFrame(t % 4000 < 150 ? 1 : 0); // blinks now and then
    },
  };
}
