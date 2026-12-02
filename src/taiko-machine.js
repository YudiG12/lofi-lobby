// The taiko cabinet in the café, built in code like the rides. Its screen plays a demo driven by the
// room's clock, so every player sees the same notes without any message.
// Local to `root`, facing +z; it must fit TAIKO_CAB (src/cafe-layout.js): x within ±1.5, z from -0.9
// to 2.1, under 6 high.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _c = new THREE.Color();
const _v = new THREE.Vector3();
const _one = new THREE.Vector3(1, 1, 1);
function part(geo, color, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0 } = {}) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  g.applyMatrix4(_m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _one));
  const col = new Float32Array(g.attributes.position.count * 3);
  _c.set(color);
  for (let v = 0; v < g.attributes.position.count; v++) _c.toArray(col, v * 3);
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return g;
}
const box = (w, h, d, color, at) => part(new THREE.BoxGeometry(w, h, d), color, at);
// a board of width w (along x) and thickness t, from (z1, y1) to (z2, y2) in side view
function strip(z1, y1, z2, y2, w, t, color, x = 0) {
  const dz = z2 - z1,
    dy = y2 - y1;
  return box(w, Math.hypot(dz, dy), t, color, { x, y: (y1 + y2) / 2, z: (z1 + z2) / 2, rx: Math.atan2(dz, dy) });
}
// a side-view outline [[z, y], ...] made solid across `width` (centered on x)
function prism(points, width, color, x = 0) {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y))), { depth: width, bevelEnabled: false });
  g.rotateY(-Math.PI / 2); // the outline's x becomes z, the depth runs along -x
  g.translate(x + width / 2, 0, 0);
  return part(g, color);
}
// a flat disc of radius r facing `face` ("z" toward the camera, "x+"/"x-" out of a side)
function disc(r, color, at, face = "z", seg = 14) {
  const rot = face === "z" ? { rx: Math.PI / 2 } : { rz: Math.PI / 2 };
  return part(new THREE.CylinderGeometry(r, r, 0.02, seg), color, { ...at, ...rot });
}
function tomoe(r, at, face = "z") {
  const out = [disc(r, CREAM, at, face, 16)];
  const s = face === "x-" ? -1 : 1;
  const off = face === "z" ? { z: 0.012 } : { x: 0.012 * s };
  for (let i = 0; i < 3; i++) {
    for (const [k, rr, aa] of [[0.4, 0.34, 0], [0.62, 0.17, 0.9]]) {
      const a = (i / 3) * Math.PI * 2 + aa;
      const u = Math.cos(a) * r * k,
        v = Math.sin(a) * r * k;
      const p = face === "z" ? { x: at.x + u, y: at.y + v, z: at.z + off.z } : { x: at.x + off.x, y: at.y + v, z: at.z + u };
      out.push(disc(r * rr, RED, p, face, 10));
    }
  }
  return out;
}

const LACQUER = "#a8322a",
  DARK = "#4a1612",
  GOLD = "#d9a92e",
  WOOD = "#7a4a2a",
  BARREL = "#8a4a26",
  INK = "#1b1b24",
  BEZEL = "#26222e",
  TILE = "#545266",
  TILE_LINE = "#3d3b4c",
  SKIN = "#efe2c6",
  CREAM = "#f4ead2",
  RED = "#b8312a",
  ROPE = "#e9d9a8",
  STICK = "#e8d6a8",
  TATAMI = "#cdb97c",
  TATAMI_LINE = "#b9a568",
  HERI = "#2f4a3a";
const DON = "#ff8a5a",
  KA = "#5ab4ff";

const SW = 128,
  SH = 80;
const DEMO_BEAT = 60000 / 88 / 2; // an eighth note at 88 bpm
const CYCLE = 22000; // title, then demo
const TITLE_FOR = 9000;
// deterministic, so every player sees the same demo
const demoNote = (n) => {
  const h = Math.imul(n ^ 0x5bd1e995, 0x27d4eb2d) >>> 0;
  return h % 3 === 0 ? null : h % 5 < 3 ? "don" : "ka";
};
const STARS = Array.from({ length: 22 }, (_, i) => {
  const h = Math.imul(i + 7, 0x9e3779b1) >>> 0;
  return [h % SW, 12 + ((h >>> 8) % 30), (h >>> 16) % 6283];
});
function dot(c, x, y, r, color) {
  c.fillStyle = color;
  for (let dy = -r; dy <= r; dy++) {
    const h = Math.floor(Math.sqrt((r + 0.5) ** 2 - dy * dy));
    c.fillRect(x - h, y + dy, 2 * h + 1, 1);
  }
}
function ring(c, x, y, r, color) {
  c.fillStyle = color;
  const n = Math.max(12, Math.round(r * 7));
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    c.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r), 1, 1);
  }
}
function text(c, s, x, y, size, color, font = "Silkscreen", align = "center", shadow = INK) {
  c.font = `${size}px ${font === "Silkscreen" ? "Silkscreen" : `'${font}', Silkscreen`}, monospace`;
  c.textAlign = align;
  c.textBaseline = "top";
  if (shadow) {
    c.fillStyle = shadow;
    c.fillText(s, x, y + 1);
  }
  c.fillStyle = color;
  c.fillText(s, x, y);
}
function mascot(c, x, y, bob, kind = "don") {
  y -= bob;
  dot(c, x, y, 7, INK);
  dot(c, x, y, 6, kind === "don" ? "#d8483a" : "#3d86c6");
  dot(c, x, y, 4, SKIN);
  c.fillStyle = INK;
  c.fillRect(x - 2, y - 1, 1, 2);
  c.fillRect(x + 2, y - 1, 1, 2);
  c.fillRect(x - 1, y + 2, 3, 1);
  c.fillStyle = "#f2a0a0";
  c.fillRect(x - 4, y + 1, 1, 1);
  c.fillRect(x + 4, y + 1, 1, 1);
}
function sky(c, t) {
  const bands = ["#1b1534", "#221a3e", "#2b1f47", "#35234d", "#3f2850"];
  bands.forEach((col, i) => {
    c.fillStyle = col;
    c.fillRect(0, i * 16, SW, 16);
  });
  for (const [x, y, ph] of STARS) {
    const a = 0.35 + 0.35 * Math.sin(t / 1400 + ph);
    c.fillStyle = `rgba(242,235,210,${a.toFixed(2)})`;
    c.fillRect(x, y, 1, 1);
  }
  c.fillStyle = "#5a4a5a";
  for (let x = 0; x < SW; x++) c.fillRect(x, 3 + Math.round(Math.sin((x / SW) * Math.PI * 3) ** 2 * 3), 1, 1);
  for (let i = 0; i < 9; i++) {
    const x = 7 + i * 14.5;
    const y = 4 + Math.round(Math.sin((x / SW) * Math.PI * 3) ** 2 * 3);
    c.fillStyle = i % 2 ? "#f2b04a" : "#e0533d";
    c.fillRect(Math.round(x) - 1, y, 3, 4);
    c.fillStyle = "#ffe2a0";
    c.fillRect(Math.round(x), y + 1, 1, 2);
  }
}
function lane(c, y, t, big) {
  const TX = big ? 30 : 20,
    R = big ? 6 : 4,
    GAP = big ? 13 : 9,
    H = big ? 22 : 14;
  c.fillStyle = "#0f0b1e";
  c.fillRect(0, y - H / 2, SW, H);
  c.fillStyle = "#c99a3e";
  c.fillRect(0, y - H / 2 - 1, SW, 1);
  c.fillRect(0, y + H / 2, SW, 1);
  if (big) {
    c.fillStyle = "#3a1414";
    c.fillRect(0, y - H / 2, 15, H);
    c.fillStyle = "#c99a3e";
    c.fillRect(15, y - H / 2, 1, H);
  }
  const step = t / DEMO_BEAT;
  const first = Math.floor(step);
  const k = step - first;
  const arrived = demoNote(first);
  if (big) mascot(c, 8, y, arrived && k < 0.25 ? 1 : 0, arrived || "don");
  ring(c, TX, y, R + 1, "#8a7f9e");
  ring(c, TX, y, R - 2, "#5a5070");
  if (arrived && k < 0.4) {
    c.globalAlpha = 1 - k / 0.4;
    ring(c, TX, y, R + 2 + Math.round(k * 10), "#ffc95a");
    dot(c, TX, y, R - 1, arrived === "don" ? "#ff8a5a55" : "#5ab4ff55");
    c.globalAlpha = 1;
  }
  const last = first + Math.ceil((SW - TX) / GAP) + 1;
  for (let n = last; n > first; n--) {
    const kind = demoNote(n);
    if (!kind) continue;
    const x = Math.round(TX + (n - step) * GAP);
    const r = kind === "don" ? R : R - 1;
    dot(c, x, y, r + 1, INK);
    dot(c, x, y, r, "#F2F2F5");
    dot(c, x, y, r - 1, kind === "don" ? DON : KA);
    if (big) {
      c.fillStyle = INK;
      c.fillRect(x - 2, y - 1, 1, 1);
      c.fillRect(x + 2, y - 1, 1, 1);
    }
  }
  return { first, k, arrived };
}
function drawScreen(c, t) {
  sky(c, t);
  const p = ((t % CYCLE) + CYCLE) % CYCLE;
  const beat = Math.floor(t / (DEMO_BEAT * 2)) % 2;
  if (p < TITLE_FOR) {
    text(c, "TAIKO", SW / 2, 13, 22, "#ffc95a", "Pixelify Sans", "center", "#7a2a12");
    text(c, "lofi matsuri", SW / 2, 37, 8, "#f0c9b8");
    mascot(c, 17, 25, beat, "don");
    mascot(c, SW - 18, 25, 1 - beat, "ka");
    lane(c, 56, t, false);
  } else {
    const { first } = lane(c, 38, t, true);
    const start = Math.floor((t - (p - TITLE_FOR)) / DEMO_BEAT);
    let combo = 0;
    for (let n = start + 1; n <= first; n++) if (demoNote(n)) combo++;
    text(c, "DEMO", 4, 12, 8, "#f0c9b8", "Silkscreen", "left");
    text(c, String(combo), SW - 4, 11, 8, "#ffc95a", "Silkscreen", "right");
    const gx = 34,
      gw = SW - 34 - 24;
    c.fillStyle = INK;
    c.fillRect(gx - 1, 14, gw + 2, 5);
    c.fillStyle = "#3a2a3a";
    c.fillRect(gx, 15, gw, 3);
    const fill = Math.min(gw, Math.round((combo / 60) * gw));
    c.fillStyle = fill > gw * 0.7 ? "#ffc95a" : "#e0533d";
    c.fillRect(gx, 15, fill, 3);
    c.fillStyle = "#c99a3e";
    c.fillRect(gx + Math.round(gw * 0.7), 14, 1, 5);
    const prog = (p - TITLE_FOR) / (CYCLE - TITLE_FOR);
    c.fillStyle = "#3a2a4a";
    c.fillRect(8, 55, SW - 16, 1);
    c.fillStyle = "#c99a3e";
    c.fillRect(8, 55, Math.round((SW - 16) * prog), 1);
  }
  c.globalAlpha = 0.6 + 0.4 * Math.sin(t / 450);
  text(c, "PRESS E", SW / 2, SH - 13, 8, "#F2F2F5");
  c.globalAlpha = 1;
}
const GW = 80,
  GH = 28;
function drawSign(c) {
  c.fillStyle = "#fbefd2";
  c.fillRect(0, 0, GW, GH);
  c.fillStyle = "#f1dcae";
  for (let y = 4; y < GH; y += 6) c.fillRect(0, y, GW, 1);
  c.fillStyle = RED;
  c.fillRect(0, 0, GW, 2);
  c.fillRect(0, GH - 2, GW, 2);
  text(c, "taiko", GW / 2, 5, 16, RED, "Pixelify Sans", "center", "#e6c98f");
  for (const x of [9, GW - 10]) {
    dot(c, x, GH / 2, 5, RED);
    dot(c, x, GH / 2, 3, "#fbefd2");
    dot(c, x, GH / 2, 1, RED);
  }
}
function canvasTexture(w, h) {
  const cv = Object.assign(document.createElement("canvas"), { width: w, height: h });
  const tex = new THREE.CanvasTexture(cv);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  return { cv, c: cv.getContext("2d"), tex };
}

function drumBarrel() {
  const pts = [];
  for (let i = 0; i <= 8; i++) {
    const v = i / 8;
    pts.push(new THREE.Vector2(0.5 + Math.sin(v * Math.PI) * 0.1, (v - 0.5) * 0.72));
  }
  return part(new THREE.LatheGeometry(pts, 16), BARREL, { rx: Math.PI / 2 });
}

const PROFILE = [[-0.85, 0], [0.74, 0], [0.74, 2.45], [0.86, 2.57], [0.86, 2.75], [0.68, 2.87], [0.16, 4.62], [-0.85, 4.62]];
const SCR = { z1: 0.68, y1: 2.87, z2: 0.16, y2: 4.62 };
const TILT = Math.atan2(SCR.z2 - SCR.z1, SCR.y2 - SCR.y1); // negative: leaning back
const DRUM = { y: 1.5, z: 1.4, tilt: -0.3 };
const ROOF = { rz: -0.3, ry: 5.8, fz: 0.62, fy: 5.46 };
const SIGN_Y = 5.0;

/**
 * `root` goes in the scene at floor height.
 * @returns {{root: THREE.Group, update: (t: number, day: number) => void, hit: (kind: string) => void, dispose: () => void}}
 */
export function createTaikoMachine() {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const root = new THREE.Group();
  root.name = "TaikoCabinet";

  const W = 2.12;
  const parts = [
    box(2.9, 0.03, 2.8, TATAMI, { y: 0.015, z: 2.05 }),
    box(2.9, 0.01, 0.04, TATAMI_LINE, { y: 0.035, z: 2.05 }),
    box(0.14, 0.04, 2.8, HERI, { x: -1.38, y: 0.02, z: 2.05 }),
    box(0.14, 0.04, 2.8, HERI, { x: 1.38, y: 0.02, z: 2.05 }),
    box(2.5, 0.12, 1.66, INK, { y: 0.06, z: -0.04 }),
    box(W, 2.35, 1.56, LACQUER, { y: 1.295, z: -0.04 }),
    box(W, 0.05, 0.03, GOLD, { y: 2.35, z: 0.75 }),
    box(W, 0.05, 0.03, GOLD, { y: 0.3, z: 0.75 }),
    prism([[0.0, 2.43], [0.74, 2.43], [0.86, 2.57], [0.86, 2.75], [0.0, 2.81]], W, DARK),
    box(W, 0.05, 0.05, GOLD, { y: 2.75, z: 0.86 }),
    box(W, 1.86, 1.0, DARK, { y: 3.71, z: -0.36 }),
    strip(SCR.z1 - 0.06, SCR.y1 + 0.01, SCR.z2 - 0.06, SCR.y2 - 0.01, W, 0.12, BEZEL),
    box(2.44, 0.76, 1.3, LACQUER, { y: SIGN_Y, z: -0.23 }),
    box(2.46, 0.05, 0.05, GOLD, { y: SIGN_Y - 0.37, z: 0.43 }),
    box(2.46, 0.05, 0.05, GOLD, { y: SIGN_Y + 0.37, z: 0.43 }),
    box(1.62, 0.62, 0.02, INK, { y: SIGN_Y, z: 0.425 }),
    // set back over the sign, so the camera above still reads it
    prism([[-0.88, 5.38], [0.42, 5.38], [0.42, 5.44], [-0.3, 5.74], [-0.88, 5.5]], 2.44, DARK),
    strip(ROOF.rz, ROOF.ry, ROOF.fz, ROOF.fy, 2.84, 0.07, TILE),
    strip(ROOF.rz, ROOF.ry, -0.98, 5.5, 2.84, 0.07, TILE),
    box(2.96, 0.1, 0.16, TILE_LINE, { y: ROOF.ry + 0.05, z: ROOF.rz }),
    box(0.14, 0.2, 0.2, GOLD, { x: -1.42, y: ROOF.ry + 0.08, z: ROOF.rz }),
    box(0.14, 0.2, 0.2, GOLD, { x: 1.42, y: ROOF.ry + 0.08, z: ROOF.rz }),
    box(2.88, 0.05, 0.05, GOLD, { y: ROOF.fy - 0.04, z: ROOF.fz + 0.02 }),
  ];
  {
    const dz = ROOF.fz - ROOF.rz,
      dy = ROOF.fy - ROOF.ry,
      len = Math.hypot(dz, dy);
    const nz = (-dy / len) * 0.045,
      ny = (dz / len) * 0.045;
    for (let i = 0; i < 9; i++) parts.push(strip(ROOF.rz + nz, ROOF.ry + ny, ROOF.fz + nz, ROOF.fy + ny, 0.05, 0.03, TILE_LINE, -1.3 + i * 0.325));
  }
  for (const s of [-1, 1]) {
    const x = s * 1.13;
    parts.push(prism(PROFILE, 0.14, DARK, x));
    for (let i = 1; i < PROFILE.length - 2; i++) {
      const [z1, y1] = PROFILE[i],
        [z2, y2] = PROFILE[i + 1];
      parts.push(strip(z1 + 0.015, y1, z2 + 0.015, y2, 0.16, 0.04, GOLD, x));
    }
    parts.push(...tomoe(0.34, { x: s * 1.205, y: 1.15, z: -0.05 }, s > 0 ? "x+" : "x-"));
    parts.push(disc(0.19, INK, { x: s * 0.98, y: SIGN_Y, z: 0.43 }, "z", 12));
    parts.push(part(new THREE.TorusGeometry(0.19, 0.025, 4, 12), GOLD, { x: s * 0.98, y: SIGN_Y, z: 0.44 }));
    for (const dy of [-0.08, 0, 0.08]) parts.push(box(0.26 - Math.abs(dy) * 1.2, 0.025, 0.01, TILE_LINE, { x: s * 0.98, y: SIGN_Y + dy, z: 0.445 }));
    parts.push(box(0.24, 0.42, 0.03, DARK, { x: s * 0.86, y: 1.3, z: 0.755 }));
    parts.push(box(0.1, 0.07, 0.02, INK, { x: s * 0.86, y: 1.16, z: 0.775 }));
  }
  parts.push(
    box(1.56, 0.1, 0.94, INK, { y: 0.05, z: 1.4 }),
    box(1.44, 0.88, 0.84, LACQUER, { y: 0.54, z: 1.4 }),
    box(1.56, 0.08, 0.94, DARK, { y: 1.02, z: 1.4 }),
    box(1.46, 0.04, 0.03, GOLD, { y: 0.92, z: 1.83 }),
    ...tomoe(0.24, { x: 0, y: 0.52, z: 1.83 }),
    box(0.12, 0.42, 0.5, WOOD, { x: -0.66, y: 1.25, z: 1.4 }),
    box(0.12, 0.42, 0.5, WOOD, { x: 0.66, y: 1.25, z: 1.4 }),
  );
  for (const s of [-1, 1]) {
    parts.push(part(new THREE.CylinderGeometry(0.07, 0.06, 0.26, 8), DARK, { x: s * 0.8, y: 0.62, z: 1.55 }));
    parts.push(part(new THREE.CylinderGeometry(0.07, 0.07, 0.03, 8), GOLD, { x: s * 0.8, y: 0.76, z: 1.55 }));
    parts.push(part(new THREE.CylinderGeometry(0.035, 0.045, 0.86, 6), STICK, { x: s * 0.84, y: 0.98, z: 1.55, rz: -s * 0.1 }));
  }
  const still = new THREE.Mesh(mergeGeometries(parts), material);
  still.castShadow = still.receiveShadow = true;
  root.add(still);

  // its own mesh, so it can bounce when hit
  const drumPivot = new THREE.Group();
  drumPivot.position.set(0, DRUM.y, DRUM.z);
  drumPivot.rotation.x = DRUM.tilt;
  root.add(drumPivot);
  const drum = new THREE.Group();
  drumPivot.add(drum);
  const drumParts = [drumBarrel()];
  for (const z of [-0.37, 0.37]) {
    drumParts.push(part(new THREE.CylinderGeometry(0.5, 0.5, 0.03, 20), SKIN, { z, rx: Math.PI / 2 }));
    drumParts.push(part(new THREE.TorusGeometry(0.5, 0.035, 4, 20), INK, { z }));
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      drumParts.push(box(0.05, 0.05, 0.05, GOLD, { x: Math.cos(a) * 0.51, y: Math.sin(a) * 0.51, z: z * 0.86 }));
    }
  }
  drumParts.push(part(new THREE.TorusGeometry(0.6, 0.035, 4, 20), ROPE, {}));
  const drumMesh = new THREE.Mesh(mergeGeometries(drumParts), material);
  drumMesh.castShadow = true;
  drum.add(drumMesh);
  const flashMat = new THREE.MeshBasicMaterial({ color: DON, transparent: true, opacity: 0, depthWrite: false });
  const flashDon = new THREE.Mesh(new THREE.CircleGeometry(0.32, 20), flashMat);
  const flashKa = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.49, 20), flashMat);
  for (const f of [flashDon, flashKa]) {
    f.position.z = 0.39;
    f.visible = false;
    drum.add(f);
  }

  const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true });
  const glow = new THREE.Mesh(
    mergeGeometries([-1, 1].map((s) => box(0.04, 0.14, 0.01, "#ffb347", { x: s * 0.86, y: 1.38, z: 0.775 }))),
    glowMat,
  );
  root.add(glow);

  // self-lit: not affected by the room's light
  const screen = canvasTexture(SW, SH);
  const screenMat = new THREE.MeshBasicMaterial({ map: screen.tex });
  const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.94, 1.21), screenMat);
  screenMesh.position.set(0, (SCR.y1 + SCR.y2) / 2 - Math.sin(TILT) * 0.005, (SCR.z1 + SCR.z2) / 2 + Math.cos(TILT) * 0.005);
  screenMesh.rotation.x = TILT;
  root.add(screenMesh);
  const sign = canvasTexture(GW, GH);
  const signMat = new THREE.MeshBasicMaterial({ map: sign.tex });
  const signMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.54, 1.54 * (GH / GW)), signMat);
  signMesh.position.set(0, SIGN_Y, 0.438);
  root.add(signMesh);
  const paintSign = () => {
    drawSign(sign.c);
    sign.tex.needsUpdate = true;
  };
  paintSign();
  document.fonts?.ready.then(paintSign); // repaint once the pixel fonts load

  const lanternMat = new THREE.MeshBasicMaterial({ color: "#ffffff", vertexColors: true });
  const lanterns = [-1.3, 1.3].map((x, i) => {
    const g = new THREE.Mesh(
      mergeGeometries([
        part(new THREE.SphereGeometry(0.2, 8, 6), i ? "#f2b04a" : "#e0533d", { y: -0.42 }),
        part(new THREE.CylinderGeometry(0.2, 0.2, 0.012, 8), i ? "#c98a2e" : "#b03a2a", { y: -0.42 }),
        part(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 8), INK, { y: -0.23 }),
        part(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 8), INK, { y: -0.61 }),
        part(new THREE.CylinderGeometry(0.012, 0.012, 0.2, 4), INK, { y: -0.1 }),
        part(new THREE.CylinderGeometry(0.03, 0.01, 0.12, 4), RED, { y: -0.7 }),
      ]),
      lanternMat,
    );
    g.scale.set(1, 1.15, 1);
    g.position.set(x, ROOF.fy - 0.06, ROOF.fz - 0.05); // pivot at the top, so it swings from there
    root.add(g);
    return g;
  });

  let hitAt = -1e9,
    hitKind = "don",
    lastPaint = -1e9;
  return {
    root,
    /** @param {number} t room time in ms @param {number} day 0 night .. 1 day */
    update(t, day) {
      if (Math.abs(t - lastPaint) > 66) {
        // ~15 fps is enough for a pixel screen
        lastPaint = t;
        drawScreen(screen.c, t);
        screen.tex.needsUpdate = true;
      }
      const lit = 1 - 0.3 * day;
      screenMat.color.setScalar(lit);
      signMat.color.setScalar(lit * 0.95);
      lanternMat.color.setScalar(1 - 0.35 * day);
      glowMat.color.setScalar(lit * (0.8 + 0.2 * Math.sin(t / 900)));
      lanterns.forEach((l, i) => (l.rotation.z = Math.sin(t / 1100 + i * 2) * 0.06));
      const k = Math.max(0, 1 - (performance.now() - hitAt) / 180);
      drum.scale.setScalar(1 + 0.06 * k);
      drum.position.z = -0.04 * k;
      flashMat.opacity = 0.55 * k;
      flashDon.visible = k > 0 && hitKind !== "ka";
      flashKa.visible = k > 0 && hitKind === "ka";
    },
    /** @param {"don" | "ka"} kind */
    hit(kind) {
      hitAt = performance.now();
      hitKind = kind;
      flashMat.color.set(kind === "ka" ? KA : DON);
    },
    dispose() {
      root.traverse((o) => {
        if (!o.isMesh) return;
        o.geometry.dispose();
        o.material.map?.dispose();
        o.material.dispose();
      });
    },
  };
}
