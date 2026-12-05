// The fair's big sign: a board on two posts standing at the side of the way in, on the grass between the
// pond and the rides (not an arch over the way), in the fair's candy-cane look (src/roller-coaster.js).
// Its name is drawn on a canvas, on both sides, and glows at night with a row of bulbs. Built in code.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export const FAIR_SIGN = { x: -10.5, z: 60.6, half: 4.6, name: "LOFI PARK" }; // half: from the middle to each post

const RED = "#c0392b",
  WHITE = "#f4efe4",
  GOLD = "#e0b23c",
  GREEN = "#1f7a5c";
const BULBS = ["#ffdf7a", "#ff8a6b", "#8fd3ff", "#b6f09c"];

function nameTexture(name) {
  const cv = Object.assign(document.createElement("canvas"), { width: 512, height: 112 });
  const c = cv.getContext("2d");
  c.fillStyle = RED;
  c.fillRect(0, 0, 512, 112);
  c.strokeStyle = GOLD;
  c.lineWidth = 6;
  c.strokeRect(7, 7, 498, 98);
  c.font = "bold 70px Georgia, serif";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillStyle = "#5a1410";
  c.fillText(name, 259, 62);
  c.fillStyle = WHITE;
  c.fillText(name, 256, 58);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * @param {THREE.Object3D} parent
 * @returns {{ root: THREE.Group, posts: {x: number, z: number}[] }} the posts nobody walks through
 */
export function createFairSign(parent) {
  const g = new THREE.Group();
  const { half } = FAIR_SIGN;
  const byColor = new Map();
  const box = (w, h, d, color, x, y, z) => {
    if (!byColor.has(color)) byColor.set(color, []);
    byColor.get(color).push(new THREE.BoxGeometry(w, h, d).translate(x, y, z));
  };
  for (const x of [-half, half]) {
    box(1.3, 0.6, 1.3, GREEN, x, 0.3, 0); // foot
    for (let k = 0; k < 9; k++) box(0.6, 0.5, 0.6, k % 2 ? RED : WHITE, x, 0.85 + k * 0.5, 0); // candy cane
    box(0.9, 0.9, 0.9, GOLD, x, 5.55, 0); // a gold ball on top
  }
  box(half * 2 + 0.6, 0.35, 0.5, GREEN, 0, 1.75, 0); // the garland under the board
  box(half * 2 - 1.2, 2.9, 0.4, "#7a2018", 0, 3.6, 0); // the board's back
  box(half * 2 - 0.6, 0.3, 0.6, GOLD, 0, 5.2, 0);
  for (const [color, geos] of byColor) {
    const mesh = new THREE.Mesh(mergeGeometries(geos), new THREE.MeshLambertMaterial({ color, flatShading: true }));
    geos.forEach((q) => q.dispose());
    mesh.castShadow = true;
    g.add(mesh);
  }
  // the name, on both sides, lit like a shop sign
  const map = nameTexture(FAIR_SIGN.name);
  const face = new THREE.MeshLambertMaterial({ map, emissive: "#ffffff", emissiveMap: map, emissiveIntensity: 0.75 });
  for (const side of [1, -1]) {
    const name = new THREE.Mesh(new THREE.PlaneGeometry(half * 2 - 1.6, 2.6), face);
    name.position.set(0, 3.6, side * 0.21);
    name.rotation.y = side > 0 ? 0 : Math.PI;
    g.add(name);
  }
  // bulbs along the garland: one mesh per colour
  const bulbs = BULBS.map(() => []);
  const n = 14;
  for (let k = 0; k <= n; k++) bulbs[k % BULBS.length].push(new THREE.BoxGeometry(0.28, 0.28, 0.28).translate(-half + 0.5 + (k * (half * 2 - 1)) / n, 1.45, 0.3));
  bulbs.forEach((geos, k) => g.add(new THREE.Mesh(mergeGeometries(geos), new THREE.MeshBasicMaterial({ color: BULBS[k] }))));
  g.position.set(FAIR_SIGN.x, 0, FAIR_SIGN.z);
  parent.add(g);
  return { root: g, posts: [-half, half].map((dx) => ({ x: FAIR_SIGN.x + dx, z: FAIR_SIGN.z })) };
}
