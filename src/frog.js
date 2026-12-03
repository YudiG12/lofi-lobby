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
  const SCALE = 2.6; // big enough for the frog to sit on, not perch on a post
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
// A frog king, side on, a gold crown on the back of its head, a big yellow eye and a white belly, its
// back leg folded at its side: 26x23 pixels a frame, a trainer's pixel. Frames: sitting, blinking, in
// a hop (the same pose, up in the air) and asleep in December (eye shut, snow on its crown and back,
// a little blue with the cold). O outline, G M L greens, W w belly, E e P the eye, K k h the crown, S snow.
const SIT = [
  "........O...O...O.........",
  ".......OhO.OhO.OhO........",
  ".......OKhOOKKOOKO........",
  ".......OKKKKKKKKkO........",
  ".......OkkkkkkkkkO.OOOOO..",
  "........OOOOOOOOOOOEEEEEO.",
  ".......OMLLLLLLLLOEWWPPeEO",
  "......OMLLLLLLLLLOEWWPPeEO",
  ".....OMMLLLLLLLLMOEeeeeeEO",
  "....OMMMMLLLLLLMMMOeEEEEO.",
  "....OMMMMMMMMMMMMMMOOOOOMO",
  "...OGMMMMMMMMMMMMMMMMMMMMO",
  "...OGMMMMMMMMMMMMMOOOOOOOO",
  "...OGMMLLMMMMMMMMOWWWWWWO.",
  "...OGMMMMMMMMMMMMMOWWWWWWO",
  "..OGMMMOOOOMMMMMMOWWWWWWWO",
  "..OGMMOLLLLOMMMMMOWWWWWWWO",
  "..OGMOLLLLLLOMMMOWWWWWWWwO",
  ".OGGMOLLLLLLOMMMOWWWWWWwO.",
  ".OGGMOOLLLLOOMMOWWWWWwwO..",
  ".OGGGGOOOOOGGMMOOwwwwwOOO.",
  "OGGGGGGGGGGGOMMMOOOOOOGGGO",
  "OOOOOOOOOOOOOOOOO....OOOO.",
];
const edit = (rows, fn) => rows.map((row, y) => [...row].map((ch, x) => fn(ch, x, y)).join(""));
// the eye shut: the lid down over it, a dark line where it closes
const BLINK = edit(SIT, (ch, x, y) => (y >= 6 && y <= 8 && x >= 19 && x <= 23 ? (y === 8 ? "O" : "M") : ch));
// asleep: snow on the crown's points and along its back
const SLEEP = edit(BLINK, (ch, x, y) => ((y <= 1 && "Oh".includes(ch) && ch !== "." && (y === 0 || ch === "h")) || (y === 6 && ch === "L") ? "S" : ch));
const FROG_ART = { sit: SIT, blink: BLINK, jump: SIT, sleep: SLEEP };
const FROG_FRAMES = ["sit", "blink", "jump", "sleep"];
const FROG_COLORS = {
  O: "#1d2414", G: "#3d7a24", M: "#8cc84b", L: "#c6eb8c", W: "#f6f7f0", w: "#d9ddd0",
  E: "#f5d020", e: "#c9960f", P: "#1d2414", K: "#f2b632", k: "#c9781f", h: "#fde69a", S: "#f4f9ff",
};
// asleep in the cold: every colour but the snow a fifth of the way to a winter blue
const COLD = new THREE.Color("#8fb4dc");
const coldColors = Object.fromEntries(
  Object.entries(FROG_COLORS).map(([k, v]) => [k, k === "S" ? v : "#" + new THREE.Color(v).lerp(COLD, 0.2).getHexString()]),
);
const FW = 26,
  FH = 23,
  PX = 5 / 32; // a trainer's pixel
export const FROG_SIZE = FW * PX; // its width in the world
const PERCH_HOP_MS = 11000; // now and then it hops up and lands where it was
const JUMP_MS = 500; // how long a hop is in the air
const ARC = 0.35; // how high it goes
const SNORE_MS = 3600; // a "z" floats up from it this often while it sleeps
const Z_ROWS = ["zzzz", "..z.", ".z..", "zzzz"];

/** The frog king: a pixel-art billboard sitting on its rock, asleep under the snow in December. */
export function createFrog() {
  // the frames side by side, the sleeping one in its cold colours
  const rows = Array.from({ length: FH }, (_, y) => FROG_FRAMES.map((f) => FROG_ART[f][y]).join(""));
  const warm = pixelTexture(rows, FROG_COLORS),
    cold = pixelTexture(rows, coldColors);
  const cv = Object.assign(document.createElement("canvas"), { width: FW * FROG_FRAMES.length, height: FH });
  const c = cv.getContext("2d");
  c.drawImage(warm.image, 0, 0);
  const sleep = FROG_FRAMES.indexOf("sleep") * FW;
  c.clearRect(sleep, 0, FW, FH);
  c.drawImage(cold.image, sleep, 0, FW, FH, sleep, 0, FW, FH);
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
  mesh.scale.x = -1; // drawn facing east: turned to face the island and the duck, its rival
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
          z.position.set(FW * PX * 0.2 + u * 0.35, FH * PX * 0.8 + u * 0.7, 0.01);
          z.scale.set(-(0.6 + u * 0.6), 0.6 + u * 0.6, 1); // the frog is turned (scale.x -1): turned back, so it reads as a z
          z.material.opacity = Math.sin(Math.PI * u);
        }
        return;
      }
      const u = (t % PERCH_HOP_MS) / JUMP_MS; // a little hop at the start of each stretch
      if (u < 1) mesh.position.y += Math.sin(Math.PI * u) * ARC;
      setFrame(u < 1 ? "jump" : t % 4000 < 150 ? "blink" : "sit"); // blinks now and then
    },
  };
}
