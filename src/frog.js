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
  piece(0.55, 0.32, 0.46, 0.25, 0.42, -0.4, 1.1, rockMats[0]); // the boulder on it, behind the frog (it sits on the slab in front)
  piece(0.38, 0.22, 0.32, -0.72, 0.1, 0.3, 0.7, rockMats[2]); // a smaller one at its side
  piece(0.98, 0.06, 0.69, 0, -0.02, 0, 0.3, wetMat); // dark and wet where it meets the water
  // moss on the tops: [x, y, z, size]
  for (const [x, y, z, w] of [[-0.45, 0.36, -0.2, 0.2], [-0.15, 0.38, 0.3, 0.15], [0.5, 0.68, -0.6, 0.13], [-0.75, 0.29, 0.3, 0.14]])
    piece(w, 0.04, w * 0.8, x, y, z, x * 3, mossMat);
  for (const [x, z, h] of [[-1.0, -0.2, 0.45], [-0.95, 0.05, 0.3], [0.9, 0.4, 0.4], [0.75, 0.55, 0.28], [-0.3, 0.68, 0.32]]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.04, h, 0.04), bladeMat); // blades of grass in the water around it
    m.position.set(x, h / 2 - 0.05, z);
    g.add(m);
  }
  const snow = new THREE.Group();
  piece(0.7, 0.06, 0.5, -0.2, 0.38, 0.1, 0.3, snowMat, snow);
  piece(0.42, 0.06, 0.36, 0.25, 0.72, -0.4, 1.1, snowMat, snow);
  piece(0.26, 0.05, 0.22, -0.72, 0.29, 0.3, 0.7, snowMat, snow);
  snow.visible = false;
  g.add(snow);
  const SCALE = 1.9; // wider than the frog, so it sits on the rock and not on a post
  g.scale.setScalar(SCALE);
  return { group: g, seat: new THREE.Vector3(0.1, 0.4, 0.3).multiplyScalar(SCALE), setWinter: (on) => ((snow.visible = on), bladeMat.color.set(on ? "#b59a5e" : "#5f9a34")) }; // the grass dries to straw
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
// The pond's frog seen from the front, its eyes bulging on top and looking at the middle: 16x12
// pixels a frame, a trainer's pixel. Frames: idle, croaking (a pale sac puffs out under its mouth)
// and asleep in December (eyes shut, snow on its head, a little blue with the cold).
const FW = 16,
  FH = 12,
  PX = 5 / 32; // a trainer's pixel
export const FROG_SIZE = FW * PX; // its width in the world
const FROG_FRAMES = ["idle", "croak", "sleep"];
const C = {
  body: "#5fae3e", dark: "#3d7d2a", belly: "#c9e08a", eye: "#f5f0c8", pupil: "#1b1b24", mouth: "#2a5a1e", outline: "#1b1b24",
  sac: "#eef7c8", sacEdge: "#2a5a1e", shine: "#ffffff", snow: "#f4f9ff",
};
// asleep in the cold: every colour but the snow a fifth of the way to a winter blue
const COLD = new THREE.Color("#8fb4dc");
const coldOf = (hex) => "#" + new THREE.Color(hex).lerp(COLD, 0.2).getHexString();
const CROAK_EVERY = 7000; // it croaks this often: two puffs of its throat
const PUFF_MS = 350;
const SNORE_MS = 3600; // a "z" floats up from it this often while it sleeps
const Z_ROWS = ["zzzz", "..z.", ".z..", "zzzz"];

function drawFrame(c, f) {
  const name = FROG_FRAMES[f];
  const grid = Array.from({ length: FH }, () => Array(FW).fill(null));
  const fill = (x, y, col) => x >= 0 && x < FW && y >= 0 && y < FH && (grid[y][x] = col);
  const top = 4;
  // body: a wide, low dome, belly lighter
  for (let y = top; y < FH - 1; y++)
    for (let x = 0; x < FW; x++) {
      const dx = (x - 7.5) / 6,
        dy = (y - (FH - 1)) / (FH - 1 - top);
      if (dx * dx + dy * dy > 1) continue;
      const bx = (x - 7.5) / 3.2,
        by = (y - (FH - 1)) / ((FH - 1 - top) * 0.6);
      fill(x, y, bx * bx + by * by <= 1 ? C.belly : C.body);
    }
  // spots on the back
  fill(4, top + 3, C.dark), fill(11, top + 2, C.dark), fill(10, top + 4, C.dark);
  // the eyes bulging on top
  for (const ex of [4, 10]) {
    for (let y = top - 2; y < top + 1; y++) for (let x = ex; x < ex + 2; x++) fill(x, y, C.body);
    if (name === "sleep") fill(ex, top - 1, C.dark), fill(ex + 1, top - 1, C.dark);
    else fill(ex, top - 1, C.eye), fill(ex + 1, top - 1, C.eye), fill(ex === 4 ? ex + 1 : ex, top - 1, C.pupil); // looking at the middle
  }
  // the mouth, a wide line
  for (let x = 5; x < 11; x++) fill(x, top + 2, C.mouth);
  if (name === "croak") {
    // the sac puffed out under the mouth: a pale ball with a darker rim and a glint
    for (let y = top + 3; y <= top + 7; y++)
      for (let x = 4; x <= 11; x++) {
        const dx = (x - 7.5) / 3.7,
          dy = (y - (top + 5)) / 2.4;
        if (dx * dx + dy * dy > 1) continue;
        fill(x, y, dx * dx + dy * dy > 0.5 ? C.sacEdge : C.sac);
      }
    fill(6, top + 4, C.shine), fill(5, top + 5, C.shine);
  }
  // folded legs at the sides and the front feet
  for (let y = FH - 4; y < FH - 1; y++) fill(1, y, C.dark), fill(14, y, C.dark);
  fill(0, FH - 1, C.dark), fill(1, FH - 1, C.dark), fill(14, FH - 1, C.dark), fill(15, FH - 1, C.dark);
  fill(5, FH - 1, C.dark), fill(10, FH - 1, C.dark);
  // outline: every empty pixel touching the frog
  const out = grid.map((row) => row.slice());
  for (let y = 0; y < FH; y++)
    for (let x = 0; x < FW; x++)
      if (!grid[y][x] && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => grid[y + b]?.[x + a]))
        out[y][x] = C.outline;
  if (name === "sleep")
    for (let x = 2; x < FW - 2; x++) {
      const y = out.findIndex((row) => row[x]); // snow on the top of its head and eyes
      if (y >= 0 && y <= top) out[y][x] = C.snow;
    }
  for (let y = 0; y < FH; y++)
    for (let x = 0; x < FW; x++)
      if (out[y][x]) {
        c.fillStyle = name === "sleep" && out[y][x] !== C.snow ? coldOf(out[y][x]) : out[y][x];
        c.fillRect(f * FW + x, y, 1, 1);
      }
}

/** The frog: a pixel-art billboard sitting on its rock, asleep under the snow in December. */
export function createFrog() {
  const cv = Object.assign(document.createElement("canvas"), { width: FW * FROG_FRAMES.length, height: FH });
  const c = cv.getContext("2d");
  FROG_FRAMES.forEach((_, f) => drawFrame(c, f));
  const tex = new THREE.CanvasTexture(cv);
  tex.magFilter = tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.repeat.set(1 / FROG_FRAMES.length, 1);
  const geo = new THREE.PlaneGeometry(FW * PX, FH * PX).translate(0, (FH * PX) / 2, 0); // feet at the origin
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshLambertMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.45, alphaTest: 0.5, side: THREE.DoubleSide }),
  );
  mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ map: tex, alphaTest: 0.5, depthPacking: THREE.RGBADepthPacking });
  mesh.castShadow = true;
  mesh.visible = false; // until it has its rock
  // the "z" it snores, rising from above its head and fading
  const z = new THREE.Mesh(
    new THREE.PlaneGeometry(4 * PX * 0.7, 4 * PX * 0.7),
    new THREE.MeshBasicMaterial({ map: pixelTexture(Z_ROWS, { z: "#e8f1ff" }), transparent: true, depthWrite: false, side: THREE.DoubleSide }),
  );
  z.visible = false;
  mesh.add(z);

  const setFrame = (name) => (tex.offset.x = FROG_FRAMES.indexOf(name) / FROG_FRAMES.length);
  return {
    mesh,
    /**
     * @param {number} t room time
     * @param {THREE.Vector3} seat where it sits (its rock's top), in the world
     * @param {boolean} [asleep] December: it sleeps through the cold, snoring now and then
     * @param {boolean} [ambient] the snoring "z" (off on low quality)
     */
    update(t, seat, asleep = false, ambient = true) {
      mesh.visible = true;
      mesh.position.copy(seat);
      z.visible = false;
      if (asleep) {
        setFrame("sleep");
        const k = (t % SNORE_MS) / SNORE_MS;
        if (ambient && k < 0.6) {
          const u = k / 0.6;
          z.visible = true;
          z.position.set(FW * PX * 0.3 + u * 0.35, FH * PX + 0.1 + u * 0.7, 0.01);
          z.scale.setScalar(0.6 + u * 0.6);
          z.material.opacity = Math.sin(Math.PI * u);
        }
        return;
      }
      const k = t % CROAK_EVERY;
      setFrame(k < PUFF_MS * 3 && Math.floor(k / PUFF_MS) !== 1 ? "croak" : "idle"); // puff, rest, puff
    },
  };
}
