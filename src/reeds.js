// The pond's reeds and grass tufts (where: src/pond-plants.js), pixel-art billboards like the frog and
// the duck. In December they dry to straw with snow on their tips, like the pond freezes.
import * as THREE from "three";

const PX = 5 / 32; // one pixel, in world units: the trainers' (and the duck's, the frog's)
const P = 2;
const ART = {
  reeds: { w: 16, h: 18 },
  tuft: { w: 12, h: 7 },
};
const SUMMER = { blade: ["#4b6128", "#5f7a33", "#7d9444"], head: "#6b4a2b", headLight: "#8a5f36", flower: ["#f3e7a1", "#e9b8c8"] };
const WINTER = { blade: ["#6e5a33", "#8f7745", "#b59a5e"], head: "#4e3826", headLight: "#6b4a2b", flower: ["#d9d2b8", "#d9d2b8"], snow: "#f4f9ff" };

// a small seeded random, so a variant always looks the same
const rng = (seed) => () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

function draw(kind, v, winter) {
  const { w, h } = ART[kind];
  const cv = Object.assign(document.createElement("canvas"), { width: w * P, height: h * P });
  const c = cv.getContext("2d");
  const col = winter ? WINTER : SUMMER;
  const top = []; // the highest pixel of each column, for the snow
  const dot = (x, y, color) => {
    if (x < 0 || x >= w || y < 0 || y >= h) return;
    c.fillStyle = color;
    c.fillRect(x * P, y * P, P, P);
    if (top[x] === undefined || y < top[x]) top[x] = y;
  };
  const rnd = rng(7 + v * 31 + (kind === "tuft" ? 101 : 0));
  // a blade: from the bottom up, leaning a little and more toward its tip
  const blade = (x0, len, lean, shade) => {
    for (let i = 0; i < len; i++) {
      const y = h - 1 - i;
      const x = Math.round(x0 + lean * (i / len) ** 2 * 3);
      dot(x, y, col.blade[i < 2 ? 0 : shade]);
    }
  };
  if (kind === "reeds") {
    const n = 5 + (v % 2);
    for (let b = 0; b < n; b++) {
      const x0 = 3 + Math.round((b / (n - 1)) * 9 + (rnd() - 0.5) * 2);
      blade(x0, 9 + Math.floor(rnd() * 8), (x0 - 7.5) / 5 + (rnd() - 0.5), 1 + (b % 2));
    }
    // cattails: a brown head on a stalk, its thin tip above
    const heads = v === 2 ? [6] : [5, 10];
    heads.forEach((x, n) => {
      const ht = 4 + n * 2; // the head's top row
      for (let y = ht + 4; y < h; y++) dot(x, y, col.blade[1]);
      for (let y = ht; y < ht + 4; y++) dot(x, y, col.head), dot(x + 1, y, y === ht ? col.headLight : col.head);
      dot(x, ht - 1, col.blade[2]), dot(x, ht - 2, col.blade[2]);
    });
  } else {
    // a tuft: short blades fanning out, and on one of them a tiny flower
    for (let b = 0; b < 7; b++) {
      const x0 = 2 + b + Math.round(rnd() - 0.5);
      blade(x0, 3 + Math.floor(rnd() * 4), (x0 - 5.5) / 3, 1 + ((b + v) % 2));
    }
    if (v !== 0) dot(v === 1 ? 3 : 8, 1, col.flower[v - 1]), dot(v === 1 ? 3 : 8, 2, col.blade[1]);
  }
  if (winter) top.forEach((y, x) => y !== undefined && rnd() < 0.6 && dot(x, y, WINTER.snow)); // snow on some tips
  const tex = new THREE.CanvasTexture(cv);
  tex.magFilter = tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * @param {{ x: number, y: number, z: number, kind: "reeds" | "tuft", v: number }[]} spots y: the water's or the ground's height there
 * @returns {{ group: THREE.Group, update(winter: boolean, cameraTilt: number): void }}
 */
export function createReeds(spots) {
  const group = new THREE.Group();
  const looks = new Map(); // one material per picture, its map swapped with the season
  const look = (kind, v) => {
    const id = kind + v;
    if (!looks.has(id)) {
      const summer = draw(kind, v, false),
        winter = draw(kind, v, true);
      const material = new THREE.MeshLambertMaterial({ map: summer, emissive: 0xffffff, emissiveMap: summer, emissiveIntensity: 0.4, alphaTest: 0.5, side: THREE.DoubleSide });
      looks.set(id, { summer, winter, material });
    }
    return looks.get(id).material;
  };
  const geos = {};
  for (const [kind, { w, h }] of Object.entries(ART)) geos[kind] = new THREE.PlaneGeometry(w * PX, h * PX).translate(0, (h * PX) / 2, 0);
  const meshes = spots.map((s) => {
    const m = new THREE.Mesh(geos[s.kind], look(s.kind, s.v));
    m.position.set(s.x, s.y - (s.kind === "reeds" ? 0.06 : 0), s.z); // the reeds' feet a little in the water
    group.add(m);
    return m;
  });
  let wasWinter = null;
  return {
    group,
    update(winter, cameraTilt) {
      if (winter !== wasWinter) {
        wasWinter = winter;
        for (const l of looks.values()) {
          l.material.map = l.material.emissiveMap = winter ? l.winter : l.summer;
          l.material.needsUpdate = true;
        }
      }
      for (const m of meshes) m.rotation.set(cameraTilt * 0.5, 0, 0); // faces the camera like the trainers
    },
  };
}
