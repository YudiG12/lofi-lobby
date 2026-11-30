// The hint on the cork board outside when there is a feature you have not seen: one more paper, with a star
// and a gold pin. A puff of wind lifts its corner for a moment every few seconds; the rest of the time it is
// still, and with ambient animations off (or reduced motion asked for) it never moves. One geometry, one
// material and one texture for every board (the town's and the Lago's), and nothing is drawn without a hint.
import * as THREE from "three";

const W = 1.25, H = 1.5;
const PUFF_EVERY = 6; // seconds
const PUFF = 1.6; // how long a puff lasts
const TILT = -0.05;
const STAR = ["....#....", "....#....", "...###...", "#########", ".#######.", "..#####..", "..#####..", ".###.###.", ".#.....#."];

function paperTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 20;
  canvas.height = 24;
  const c = canvas.getContext("2d");
  const rect = (color, x, y, w, h) => ((c.fillStyle = color), c.fillRect(x, y, w, h));
  rect("#fff6dc", 0, 2, 20, 22);
  rect("#e9d8ab", 0, 22, 20, 2); // worn edges
  rect("#e9d8ab", 18, 2, 2, 22);
  STAR.forEach((row, y) => [...row].forEach((ch, x) => ch === "#" && rect(x > 5 || y > 6 ? "#c9832a" : "#e8a53a", 5 + x, 5 + y, 1, 1)));
  rect("rgba(60,40,30,.5)", 4, 16, 11, 1);
  rect("rgba(60,40,30,.5)", 4, 19, 8, 1);
  rect("#b9852a", 8, 0, 4, 4); // the pin
  rect("#ffc95a", 8, 0, 3, 3);
  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 0 almost always; up and down once in the first PUFF seconds of every PUFF_EVERY
export function puffAt(t) {
  const p = t % PUFF_EVERY;
  return p >= PUFF ? 0 : Math.sin((p / PUFF) * Math.PI) ** 2 * (0.8 + 0.2 * Math.sin(p * 11));
}

const geometry = new THREE.PlaneGeometry(W, H, 6, 8).translate(0, -H / 2, 0); // it hangs from its pin
const flat = geometry.attributes.position.array.slice();
// how free each vertex is: the bottom right corner is, the top and the left are held
const free = Float32Array.from({ length: flat.length / 3 }, (_, i) => Math.max(0, (-flat[i * 3 + 1] / H + (flat[i * 3] + W / 2) / W - 0.95) / 1.05));
const map = paperTexture();
// the board's face is in the shade by day: a little light of the paper's own keeps it readable
const material = new THREE.MeshLambertMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide, emissive: "#ffffff", emissiveMap: map, emissiveIntensity: 0.14 });
const papers = [];
let shape = 0; // the puff the geometry has now

/** Puts the (hidden) paper on a board. No shadow: the lamps only redraw theirs when something moves near them. */
export function addHint(board) {
  const paper = new THREE.Mesh(geometry, material);
  paper.position.set(-0.05, 4.4, 0.27);
  paper.rotation.z = TILT;
  paper.visible = false;
  board.add(paper);
  papers.push(paper);
}

/**
 * @param {boolean} on there is something new
 * @param {number} t seconds
 * @param {boolean} moving false: the paper shows, still
 */
export function updateHint(on, t, moving) {
  for (const p of papers) p.visible = on;
  const puff = on && moving ? puffAt(t) : 0;
  if (puff === shape) return;
  shape = puff;
  const a = geometry.attributes.position.array;
  // the camera looks from above, so what reads is the corner going up, not forward
  for (let i = 0, v = 0; v < free.length; i += 3, v++) {
    const lift = puff * free[v];
    a[i] = flat[i] - lift * 0.3;
    a[i + 1] = flat[i + 1] + lift * 0.6;
    a[i + 2] = flat[i + 2] + lift * 0.3;
  }
  geometry.attributes.position.needsUpdate = true;
  geometry.computeVertexNormals();
  for (const p of papers) p.rotation.z = TILT + puff * 0.1; // it swings on the pin
}
