// Santa's corner (where everything stands: src/santa-layout.js), built in code: Santa a pixel-art
// billboard like the trainers (5 units per 32 px), sitting in a red armchair; his sleigh with a sack
// of presents, presents about, a little decorated tree and two candy canes, all low-poly boxes and
// cones in one mesh (vertex colours), and the tree's and the sleigh's bulbs, unlit so they glow at
// night. ~1,000 triangles in 3 draw calls. Shown only at Christmas (setOn).
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { SANTA } from "./santa-layout.js";

const RED = "#c8312d", DARK_RED = "#8e1f1c", WHITE = "#efe9dc", GOLD = "#d9a92e", GREEN = "#2f7d3a",
  DARK_GREEN = "#1f5a2a", WOOD = "#6b4226", SACK = "#8a5a34";
const BULBS = ["#ffd66b", "#ff5a4e", "#7dff8a", "#6bb8ff", "#ffffff"];

const _c = new THREE.Color();
function paint(g, color) {
  const geo = g.index ? g.toNonIndexed() : g;
  if (geo !== g) g.dispose();
  _c.set(color);
  const col = new Float32Array(geo.attributes.position.count * 3);
  for (let v = 0; v < geo.attributes.position.count; v++) _c.toArray(col, v * 3);
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  geo.deleteAttribute("uv");
  return geo;
}
const box = (w, h, d, color, x, y, z, ry = 0, rx = 0) =>
  paint(new THREE.BoxGeometry(w, h, d).rotateX(rx).rotateY(ry).translate(x, y, z), color);

// Santa, sitting, seen from the front: 24 x 30 px, drawn pixel by pixel (no art file)
function drawSanta() {
  const W = 24, H = 30;
  const cv = Object.assign(document.createElement("canvas"), { width: W, height: H });
  const c = cv.getContext("2d");
  const px = (color, x, y, w = 1, h = 1) => ((c.fillStyle = color), c.fillRect(x, y, w, h));
  const OUT = "#2a1414", SUIT = "#d0342c", SUIT_D = "#9c2420", FUR = "#f4f1ea", FUR_D = "#cfcac0",
    SKIN = "#f2c49b", CHEEK = "#e8907a", BOOT = "#241a17", BELT = "#1c1412", BUCKLE = "#e8c04a", GLOVE = "#3a2a22";
  // the hat, falling to his right, its pompom
  for (let y = 0; y < 6; y++) px(SUIT, 8 + Math.max(0, 3 - y), 1 + y, 8 - Math.max(0, 3 - y) + Math.min(y, 2), 1);
  px(SUIT_D, 15, 2, 3, 2), px(SUIT_D, 17, 4, 2, 2);
  px(FUR, 18, 5, 3, 3), px(FUR_D, 18, 7, 3, 1);
  px(FUR, 6, 7, 12, 2), px(FUR_D, 6, 8, 12, 1); // its brim
  // the face: eyes, rosy cheeks, a nose
  px(SKIN, 8, 9, 8, 3);
  px(OUT, 9, 10), px(OUT, 14, 10);
  px(CHEEK, 8, 11), px(CHEEK, 15, 11), px(CHEEK, 11, 11, 2, 1);
  // the beard and moustache
  px(FUR, 7, 12, 10, 2), px(FUR, 6, 14, 12, 3), px(FUR, 7, 17, 10, 2), px(FUR, 9, 19, 6, 1);
  px(FUR_D, 8, 18, 8, 1), px(FUR_D, 10, 19, 4, 1);
  px(SKIN, 11, 13, 2, 1); // the mouth's hint, under the moustache
  // the coat: shoulders, arms down to his knees, white cuffs, gloves
  px(SUIT, 4, 15, 3, 7), px(SUIT, 17, 15, 3, 7), px(SUIT, 6, 18, 12, 4);
  px(SUIT_D, 4, 19, 1, 3), px(SUIT_D, 19, 19, 1, 3);
  px(FUR, 4, 21, 3, 1), px(FUR, 17, 21, 3, 1);
  px(GLOVE, 4, 22, 3, 2), px(GLOVE, 17, 22, 3, 2);
  // the belt and its buckle, the coat's white band down the middle
  px(BELT, 6, 21, 12, 1), px(BUCKLE, 10, 20, 4, 3), px(BELT, 11, 21, 2, 1);
  px(FUR, 11, 18, 2, 2);
  // the legs, sitting (toward you), the boots
  px(SUIT, 6, 22, 5, 4), px(SUIT, 13, 22, 5, 4), px(SUIT_D, 6, 25, 5, 1), px(SUIT_D, 13, 25, 5, 1);
  px(FUR, 6, 26, 5, 1), px(FUR, 13, 26, 5, 1);
  px(BOOT, 6, 27, 5, 3), px(BOOT, 13, 27, 5, 3), px("#3d2c26", 6, 27, 5, 1), px("#3d2c26", 13, 27, 5, 1);
  // an outline, one pixel, where a filled pixel meets an empty one (as the trainers' sheets have)
  const img = c.getImageData(0, 0, W, H), a = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : img.data[(y * W + x) * 4 + 3]);
  const edge = [];
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!a(x, y) && (a(x - 1, y) || a(x + 1, y) || a(x, y - 1) || a(x, y + 1))) edge.push([x, y]);
  for (const [x, y] of edge) px(OUT, x, y);
  const tex = new THREE.CanvasTexture(cv);
  tex.magFilter = tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  return { tex, w: W, h: H };
}

export function createSantaCorner() {
  const root = new THREE.Group();
  root.name = "SantaCorner";
  const own = [];
  const keep = (x) => (own.push(x), x);
  const { chair, sleigh, tree } = SANTA;
  const parts = [];

  // ---- the armchair: red velvet, gold trim, a high back ----
  const cx = chair.x, cz = chair.z;
  parts.push(
    box(2.8, 0.9, 1.7, DARK_RED, cx, 0.45, cz), // the seat's base
    box(2.6, 0.25, 1.5, RED, cx, 1.0, cz + 0.05), // its cushion
    box(2.8, 3.2, 0.45, DARK_RED, cx, 1.6, cz - 0.75), // the back
    box(2.4, 2.6, 0.12, RED, cx, 1.75, cz - 0.5), // its padding
    box(2.95, 0.22, 0.55, GOLD, cx, 3.25, cz - 0.75), // the gold top
    box(0.4, 1.0, 1.7, DARK_RED, cx - 1.45, 1.1, cz), box(0.4, 1.0, 1.7, DARK_RED, cx + 1.45, 1.1, cz), // the arms
    box(0.48, 0.12, 1.75, GOLD, cx - 1.45, 1.62, cz), box(0.48, 0.12, 1.75, GOLD, cx + 1.45, 1.62, cz),
  );
  // ---- the present beside it, where you sit ----
  const sx = SANTA.seat.x, sz = SANTA.seat.z;
  parts.push(box(1.3, 0.9, 1.3, GREEN, sx, 0.45, sz), box(1.34, 0.92, 0.2, GOLD, sx, 0.46, sz), box(0.2, 0.92, 1.34, GOLD, sx, 0.46, sz));
  // ---- the sleigh: gold runners, a red body curling up in front, white trim, the sack ----
  const lx = sleigh.x, lz = sleigh.z;
  for (const dz of [-0.55, 0.55]) {
    parts.push(box(3.6, 0.12, 0.14, GOLD, lx, 0.08, lz + dz));
    parts.push(box(0.14, 0.7, 0.14, GOLD, lx + 1.9, 0.38, lz + dz, 0, 0)); // the runners' curl
    parts.push(box(0.4, 0.12, 0.14, GOLD, lx + 1.75, 0.74, lz + dz));
    for (const ox of [-1.1, 0.9]) parts.push(box(0.12, 0.35, 0.12, GOLD, lx + ox, 0.3, lz + dz));
  }
  parts.push(
    box(3.0, 0.9, 1.5, RED, lx - 0.1, 0.9, lz), // the body
    box(0.5, 1.4, 1.5, RED, lx + 1.45, 1.25, lz, 0, 0), // its front, rising
    box(0.5, 1.6, 1.5, RED, lx - 1.45, 1.35, lz), // its back
    box(3.1, 0.12, 1.6, WHITE, lx - 0.1, 1.38, lz), // the trim
    box(0.55, 0.12, 1.6, GOLD, lx + 1.45, 1.98, lz), box(0.55, 0.12, 1.6, GOLD, lx - 1.45, 2.18, lz),
  );
  const sack = paint(new THREE.DodecahedronGeometry(0.75, 0).scale(1, 1.1, 0.9).translate(lx - 0.5, 1.9, lz), SACK);
  parts.push(sack, box(0.5, 0.5, 0.5, "#2f6fb5", lx + 0.4, 1.65, lz + 0.2, 0.4), box(0.4, 0.4, 0.4, GOLD, lx + 0.6, 1.6, lz - 0.35, 0.8));
  // ---- the presents about, each with a gold ribbon ----
  for (const [x, z, s, color] of SANTA.presents) {
    const ry = (x * 7.1) % 1;
    parts.push(box(s, s * 0.85, s, color, x, (s * 0.85) / 2, z, ry), box(s + 0.04, s * 0.87, 0.1, GOLD, x, (s * 0.85) / 2, z, ry), box(0.1, s * 0.87, s + 0.04, GOLD, x, (s * 0.85) / 2, z, ry));
  }
  // ---- the tree: a trunk, three tiers, a gold star ----
  parts.push(box(0.35, 0.6, 0.35, WOOD, tree.x, 0.3, tree.z));
  [[1.35, 1.4, 1.1], [1.05, 1.25, 1.95], [0.72, 1.05, 2.7]].forEach(([r, h, y], k) =>
    parts.push(paint(new THREE.ConeGeometry(r, h, 7).rotateY(k * 0.4).translate(tree.x, y, tree.z), k % 2 ? DARK_GREEN : GREEN)));
  parts.push(paint(new THREE.OctahedronGeometry(0.28).translate(tree.x, 3.4, tree.z), GOLD));
  // ---- the candy canes: red and white blocks, a hook ----
  for (const [x, z] of SANTA.canes) {
    for (let k = 0; k < 6; k++) parts.push(box(0.2, 0.35, 0.2, k % 2 ? RED : WHITE, x, 0.175 + k * 0.35, z));
    parts.push(box(0.5, 0.2, 0.2, RED, x + 0.15, 2.18, z), box(0.2, 0.3, 0.2, WHITE, x + 0.4, 2.0, z));
  }
  // ---- the rug in front of the chair ----
  const r = SANTA.rug;
  parts.push(box(r.x1 - r.x0, 0.04, r.z1 - r.z0, DARK_RED, (r.x0 + r.x1) / 2, 0.02, (r.z0 + r.z1) / 2), box(r.x1 - r.x0 - 0.5, 0.05, r.z1 - r.z0 - 0.5, RED, (r.x0 + r.x1) / 2, 0.03, (r.z0 + r.z1) / 2));
  const mesh = new THREE.Mesh(keep(mergeGeometries(parts)), keep(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })));
  parts.forEach((g) => g.dispose());
  mesh.name = "SantaCorner";
  mesh.castShadow = mesh.receiveShadow = true;
  root.add(mesh);

  // ---- bulbs on the tree and along the sleigh's trim: unlit, so they glow at night ----
  const spots = [];
  for (let k = 0; k < 12; k++) {
    const a = k * 2.4, y = 1.0 + (k / 12) * 2.1, rr = 1.25 - (k / 12) * 0.9;
    spots.push([tree.x + Math.sin(a) * rr, y, tree.z + Math.cos(a) * rr]);
  }
  for (let k = 0; k < 7; k++) spots.push([lx - 1.5 + k * 0.5, 1.48, lz + 0.82]);
  const bulbs = new THREE.InstancedMesh(keep(new THREE.OctahedronGeometry(0.1)), keep(new THREE.MeshBasicMaterial({ color: "#ffffff" })), spots.length);
  const m4 = new THREE.Matrix4();
  spots.forEach(([x, y, z], k) => {
    bulbs.setMatrixAt(k, m4.makeTranslation(x, y, z));
    bulbs.setColorAt(k, _c.set(BULBS[k % BULBS.length]));
  });
  bulbs.castShadow = false;
  root.add(bulbs);

  // ---- Santa: a billboard in the chair, his feet at its front ----
  const art = drawSanta();
  keep(art.tex);
  const height = (5 * art.h) / 32, width = (5 * art.w) / 32;
  const geo = keep(new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0));
  const santa = new THREE.Mesh(geo, keep(new THREE.MeshLambertMaterial({ map: art.tex, alphaTest: 0.5, side: THREE.DoubleSide })));
  santa.customDepthMaterial = keep(new THREE.MeshDepthMaterial({ map: art.tex, alphaTest: 0.5, depthPacking: THREE.RGBADepthPacking }));
  santa.scale.set(width * 1.1, height * 1.1, 1);
  santa.position.set(cx, 0.05, cz + 0.85);
  santa.castShadow = true;
  santa.name = "Santa";
  root.add(santa);

  // what nobody walks through, in the corner's own space (y over its ground): the chair with Santa,
  // the sleigh, the tree, the presents; the present you sit on too (you sit on it, not in it)
  const solids = [
    { x0: cx - 1.7, x1: cx + 1.7, z0: cz - 1.0, z1: cz + 1.2 },
    { x0: sx - 0.7, x1: sx + 0.7, z0: sz - 0.7, z1: sz + 0.7 },
    { x0: lx - 1.9, x1: lx + 2.1, z0: lz - 0.85, z1: lz + 0.85 },
    { x0: tree.x - 1.3, x1: tree.x + 1.3, z0: tree.z - 1.3, z1: tree.z + 1.3 },
    ...SANTA.presents.map(([x, z, s]) => ({ x0: x - s / 2, x1: x + s / 2, z0: z - s / 2, z1: z + s / 2 })),
    ...SANTA.canes.map(([x, z]) => ({ x0: x - 0.15, x1: x + 0.55, z0: z - 0.15, z1: z + 0.15 })),
  ];

  return {
    root,
    santa, // the billboard: src/main.js gives it the trainers' feet depth and tilt
    solids,
    setOn(on) {
      root.visible = on;
    },
    dispose() {
      root.removeFromParent();
      for (const x of own) x.dispose();
      bulbs.dispose();
    },
  };
}
