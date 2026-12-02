// The café's waiter, who takes your order at the till: the Waiter from Pokémon Diamond/Pearl's overworld
// sprites (public/assets/cafe/waiter.png; where it comes from: ATTRIBUTION.txt beside it), the trainers'
// own game and size: a 32 px frame on a 5-unit plane. The sheet is one row: down, up, left, right, each as
// stand, step, step. Until it loads, or if it can't, he is drawn in code in the same layout, as the
// trainers and the barista have theirs. What he does comes from the room's clock (src/cafe-life.js).
import * as THREE from "three";

export const WAITER_SHEET = "/assets/cafe/waiter.png";
// On the step behind the counter, like the barista (src/barista.js: LIFT plus her sheet's foot), so the
// counter hides only his legs; and turned to the camera only part way, his back being near the wall.
export const STAND_Y = 2.05;
export const TILT = 0.35;
const F = 32, COLS = 12;
const DIRS = ["down", "up", "left", "right"];
const WALK = [0, 1, 0, 2]; // stand, a step, stand, the other step
// how fast the frames go, per pose (the others stand still); with the cloth the arms move
const BEAT = { walk: 150, wipe: 250 };

// ---- the stand-in: 16x16 pixels at 2x, a green beanie, a cream shirt and a dark green apron ----
const W = 16, H = 16, P = 2;
const C = {
  skin: "#e9b48c", shade: "#c98e66", hair: "#3b2a20", beanie: "#3f6b4a", fold: "#2f5238", shirt: "#efe3c8",
  apron: "#2f5a44", pants: "#2c2f3e", shoes: "#1b1b24", eye: "#1b1b24", outline: "#1b1b24",
};
// one frame as a grid of colours (null = transparent), outlined like the capybara.
// view: down | up | right (left is right, mirrored); f: the legs apart, on a step
function frame(view, f) {
  const g = Array.from({ length: H }, () => Array(W).fill(null));
  const r = (x, y, w, h, c) => {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (i >= 0 && i < W && j >= 0 && j < H) g[j][i] = c;
  };
  if (view === "right") {
    r(5, 0, 6, 2, C.beanie), r(5, 2, 6, 1, C.fold);
    r(6, 3, 5, 4, C.skin), r(5, 3, 2, 3, C.hair), r(11, 5, 1, 1, C.skin), r(9, 4, 1, 1, C.eye);
    r(6, 7, 4, 5, C.shirt), r(9, 8, 1, 5, C.apron), r(6, 11, 4, 2, C.apron);
    r(f ? 8 : 6, 8, 2, 2, C.shirt), r(f ? 9 : 6, 10, 1, 1, C.skin); // an arm swinging with the step
    if (f) r(5, 12, 2, 3, C.pants), r(9, 12, 2, 3, C.pants), r(5, 15, 2, 1, C.shoes), r(9, 15, 3, 1, C.shoes);
    else r(6, 12, 4, 3, C.pants), r(6, 15, 5, 1, C.shoes);
  } else {
    r(4, 0, 8, 2, C.beanie), r(4, 2, 8, 1, C.fold);
    if (view === "up") r(4, 3, 8, 4, C.hair);
    else r(4, 3, 8, 4, C.skin), r(4, 3, 1, 2, C.hair), r(11, 3, 1, 2, C.hair), r(6, 4, 1, 1, C.eye), r(9, 4, 1, 1, C.eye), r(7, 6, 2, 1, C.shade);
    r(4, 7, 8, 5, C.shirt);
    if (view === "up") r(7, 9, 2, 1, C.apron); // the apron's bow, on the back
    else r(5, 8, 6, 5, C.apron), r(5, 7, 1, 1, C.apron), r(10, 7, 1, 1, C.apron);
    r(3, 7, 1, 3, C.shirt), r(12, 7, 1, 3, C.shirt), r(3, 10, 1, 1, C.skin), r(12, 10, 1, 1, C.skin); // sleeves, hands
    r(5, 13, 2, 2, C.pants), r(9, 13, 2, 2, C.pants), r(5, 15, 2, 1, C.shoes), r(9, 15, 2, 1, C.shoes);
  }
  const out = g.map((row) => row.slice());
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) if (!g[y][x] && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => g[y + b]?.[x + a])) out[y][x] = C.outline;
  return out;
}
// the whole sheet drawn in code, laid out as waiter.png
function drawnSheet() {
  const cv = Object.assign(document.createElement("canvas"), { width: F * COLS, height: F });
  const c = cv.getContext("2d");
  DIRS.forEach((dir, d) =>
    [0, 1, 2].forEach((step) => {
      const mirror = dir === "left";
      const grid = frame(mirror ? "right" : dir, step > 0);
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
          const col = grid[y][mirror ? W - 1 - x : x];
          if (col) (c.fillStyle = col), c.fillRect((d * 3 + step) * F + x * P, y * P, P, P);
        }
    }),
  );
  return cv;
}

/** @returns {{ mesh: THREE.Mesh, set: (pose: string, dir: string, t: number) => void, dispose: () => void }} */
export function createWaiter() {
  const geo = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0); // the frame's bottom at his feet, as the barista's
  const tex = new THREE.CanvasTexture(drawnSheet());
  tex.magFilter = tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.repeat.set(1 / COLS, 1);
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide }));
  mesh.scale.set(5, 5, 1);
  mesh.name = "Waiter";
  let shown = -1;
  const show = (dir, step) => {
    const col = Math.max(0, DIRS.indexOf(dir)) * 3 + step;
    if (col !== shown) (shown = col), (tex.offset.x = col / COLS);
  };
  show("down", 0);
  // the real sprite, once it arrives; if it doesn't, the drawn one stays
  let gone = false;
  new THREE.ImageLoader().load(WAITER_SHEET, (img) => {
    if (gone) return;
    tex.image = img;
    tex.needsUpdate = true;
  }, undefined, () => {});
  return {
    mesh,
    /** @param {string} pose src/cafe-life.js's @param {string} dir @param {number} t the room's clock (ms) */
    set(pose, dir, t) {
      const beat = BEAT[pose];
      show(dir, beat ? WALK[Math.floor(t / beat) % 4] : 0);
    },
    dispose() {
      gone = true;
      geo.dispose();
      mesh.material.dispose();
      tex.dispose();
    },
  };
}
