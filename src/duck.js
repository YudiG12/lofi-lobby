// A duck fishing at the end of a small pier on the pond's island. In December, when the pond freezes,
// it fishes through a hole in the ice with a beanie and a scarf on. What it is doing comes from the
// room's clock (src/duck-plan.js), so everyone sees the same bite and the same fish.
import * as THREE from "three";
import { FRAMES, duckFrame } from "./duck-plan.js";
import { pixelTexture, BOBBER, BOBBER_COLORS, HOLE_ROWS, HOLE_COLORS, RING_ROWS } from "./fishing.js";

// The sprite: the duck sitting at the pier's end (left), its rod, the line and the bobber (right).
// Its bottom row touches the water; the deck is DECK pixels above it.
const W = 40,
  H = 28,
  P = 2,
  N = FRAMES.length;
export const DUCK_PX = 0.14; // one pixel of the duck, in world units (the trainers' is 5/32)
const DECK = 3;
const PIER_END = 13.5; // the deck ends under this column: the feet hang over the water past it
const BOB_X = 31; // the bobber's left column
const C = {
  white: "#f6f4ee", shade: "#dfe1ea", wing: "#cfd3df", wingEdge: "#aeb4c6", bill: "#f0a030", billShade: "#c97a1e",
  eye: "#1b1b24", cheek: "#f4a3a8", outline: "#1b1b24", line: "#e9e6dc",
  rod: "#9a6a3a", grip: "#2b2b33", tip: "#e8d9a8", reel: "#c8ccd4",
  fish: "#7fa9c9", fishDark: "#4f7898", fishBelly: "#d6e6f0",
  hat: "#c8323c", hatDark: "#9c2530", wool: "#f2efe6", scarf: "#3f8a5a", scarfDark: "#2c6a43", drop: "#8fd0ff",
};

const FISH = ["..d..", ".def.", ".dfb.", ".ffb.", ".dfb.", "..d..", ".d.d.", "d...d"];
const FISH_COLORS = { d: C.fishDark, f: C.fish, b: C.fishBelly, e: C.eye };

function drawFrame(c, f, winter) {
  const frame = FRAMES[f];
  const body = Array.from({ length: H }, () => Array(W).fill(null));
  const fill = (x, y, col) => x >= 0 && x < W && y >= 0 && y < H && (body[y][x] = col);
  const B = H - 1 - DECK; // the bottom row of the duck, sitting on the deck
  // the body: a round egg, lighter on top, the belly in shade
  for (let y = B - 8; y <= B; y++)
    for (let x = 1; x < 16; x++) {
      const dx = (x - 8) / 6.6,
        dy = (y - (B - 4)) / 4.4;
      if (dx * dx + dy * dy <= 1) fill(x, y, y >= B - 1 ? C.shade : C.white);
    }
  fill(0, B - 7, C.white), fill(1, B - 7, C.white), fill(0, B - 8, C.white), fill(1, B - 6, C.white); // the tail, up and back
  // the neck and the head
  for (let y = B - 10; y <= B - 7; y++) for (let x = 10; x <= 13; x++) fill(x, y, C.white);
  for (let y = B - 17; y <= B - 9; y++)
    for (let x = 8; x <= 16; x++) if (Math.hypot(x - 12, (y - (B - 13)) * 1.05) <= 3.4) fill(x, y, C.white);
  const eyeY = B - 14;
  // the bill, flat and orange
  fill(16, eyeY + 1, C.bill), fill(17, eyeY + 1, C.bill), fill(16, eyeY + 2, C.billShade), fill(17, eyeY + 2, C.billShade), fill(18, eyeY + 2, C.billShade);
  fill(13, eyeY + 2, C.cheek);
  // the eye: open, closed, or happy with a fish
  if (frame === "blink") fill(13, eyeY, C.shade), fill(14, eyeY, C.wingEdge);
  else if (frame === "catch") fill(13, eyeY, C.eye), fill(14, eyeY - 1, C.eye), fill(15, eyeY, C.eye);
  else fill(14, eyeY, C.eye);
  // the wing, folded, its tip reaching forward to the rod
  for (let y = B - 6; y <= B - 2; y++)
    for (let x = 3; x <= 12; x++) {
      const dx = (x - 7.5) / 4.6,
        dy = (y - (B - 4)) / 2.2;
      if (dx * dx + dy * dy <= 1) fill(x, y, y === B - 6 || dx * dx + dy * dy > 0.7 ? C.wingEdge : C.wing);
    }
  // the feet hanging over the pier's end
  fill(14, B + 1, C.bill), fill(15, B + 1, C.bill), fill(15, B + 2, C.billShade), fill(16, B + 2, C.billShade);
  if (winter) {
    // a red beanie with a white band and pompom, and a green scarf with its end blowing back
    for (let y = B - 18; y <= B - 16; y++)
      for (let x = 8; x <= 16; x++) if (Math.hypot(x - 12, (y - (B - 15)) * 1.3) <= 4.2) fill(x, y, y === B - 16 ? C.wool : C.hat);
    fill(12, B - 19, C.hatDark), fill(11, B - 20, C.wool), fill(12, B - 20, C.wool), fill(12, B - 21, C.wool), fill(13, B - 20, C.wool);
    for (let x = 9; x <= 14; x++) fill(x, B - 9, x % 2 ? C.scarf : C.scarfDark), fill(x, B - 8, C.scarf);
    fill(9, B - 7, C.scarfDark), fill(8, B - 7, C.scarf), fill(8, B - 6, C.scarfDark), fill(7, B - 6, C.scarf);
  }
  // the outline: every empty pixel touching the duck
  const px = body.map((row) => row.slice());
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      if (!body[y][x] && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => body[y + b]?.[x + a])) px[y][x] = C.outline;
  const dot = (x, y, col) => x >= 0 && x < W && y >= 0 && y < H && (px[y][x] = col);
  const seg = (ax, ay, bx, by, col, each) => {
    const n = Math.max(Math.abs(bx - ax), Math.abs(by - ay), 1);
    for (let i = 0; i <= n; i++) {
      const x = Math.round(ax + ((bx - ax) * i) / n),
        y = Math.round(ay + ((by - ay) * i) / n);
      dot(x, y, each ? each(i, n) : col);
    }
  };
  // the rod, from the wing's tip: lower and bent while a fish pulls, held up after
  const grip = [12, B - 3];
  const up = frame === "catch" || frame === "miss";
  const bite = frame === "biteDown" || frame === "biteUp";
  const tip = up ? [27, B - 19] : bite ? [27, B - 12] : [28, B - 17];
  seg(grip[0], grip[1], tip[0], tip[1], null, (i, n) => (i < 3 ? C.grip : i > n - 3 ? C.tip : C.rod));
  dot(grip[0] + 4, grip[1] - 1, C.reel);
  // the line and what hangs from it
  const bob = BOB_X + 1;
  if (up) {
    // out of the water: the fish (or the bobber alone) swings under the tip
    seg(tip[0], tip[1] + 1, tip[0] + 1, B - 13, C.line);
    const hx = tip[0] + 1,
      hy = B - 12;
    if (frame === "catch") {
      // a little fish hanging by its mouth, its tail at the bottom
      FISH.forEach((row, y) => [...row].forEach((k, x) => k !== "." && dot(hx - 2 + x, hy + y, FISH_COLORS[k])));
    } else {
      BOBBER.forEach((row, y) => [...row].forEach((k, x) => k !== "." && dot(hx - 1 + x, hy + y, BOBBER_COLORS[k])));
      dot(17, B - 17, C.drop), dot(17, B - 16, C.drop); // a drop of sweat: it got away
    }
  } else {
    // the bobber on the water, rocking; under it for a moment when a fish bites
    const sink = frame === "waitLow" ? 1 : frame === "biteDown" ? 3 : frame === "biteUp" ? 2 : 0;
    const top = H - 4 + sink;
    seg(tip[0], tip[1] + 1, bob, top - 1, C.line);
    BOBBER.slice(0, 4).forEach((row, y) => [...row].forEach((k, x) => k !== "." && dot(BOB_X + x, top + y, BOBBER_COLORS[k])));
  }
  const x0 = f * W * P,
    y0 = winter ? H * P : 0;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      if (px[y][x]) {
        c.fillStyle = px[y][x];
        c.fillRect(x0 + x * P, y0 + y * P, P, P);
      }
}

// ---- The pier: planks across two beams, on posts in the water ----
const PIER_W = 1.1;
const plankMats = ["#8a5a32", "#7b4e2b"].map((color) => new THREE.MeshLambertMaterial({ color }));
const postMat = new THREE.MeshLambertMaterial({ color: "#5e3b20" });
const plank = new THREE.BoxGeometry(0.24, 0.08, PIER_W);
const post = new THREE.BoxGeometry(0.16, 1.4, 0.16);
/** A straight stretch of pier, `len` long, running west from its origin (its end, on the water). */
function pierStretch(len) {
  const g = new THREE.Group();
  const deckY = DECK * DUCK_PX;
  for (let i = 0, x = -0.13; x > -len; i++, x -= 0.27) {
    const m = new THREE.Mesh(plank, plankMats[i % 2]);
    m.position.set(x, deckY - 0.04, (i % 3) * 0.02 - 0.02); // not all in a perfect row
    g.add(m);
  }
  const beam = new THREE.BoxGeometry(len, 0.12, 0.12);
  for (const z of [-0.4, 0.4]) {
    const m = new THREE.Mesh(beam, postMat);
    m.position.set(-len / 2, deckY - 0.14, z);
    g.add(m);
  }
  for (let x = -0.12; x > -len; x -= 1.5)
    for (const z of [-0.5, 0.5]) {
      const m = new THREE.Mesh(post, postMat);
      m.position.set(x, deckY + 0.08 - 0.7, z); // their tops a little over the deck, their feet in the pond's bed
      g.add(m);
    }
  return g;
}
const PIER_OUT = 4.2, // the stretch the duck sits at the end of, running west from it…
  PIER_BACK = 3.4; // …then the stretch that turns north, back to the island
/** The pier: an L, so the stretch in front of the camera shows beside the duck. Its origin is its end. */
function createPier() {
  const g = new THREE.Group();
  const back = pierStretch(PIER_BACK);
  back.position.set(-PIER_OUT + PIER_W / 2, 0, -PIER_W / 2);
  back.rotation.y = -Math.PI / 2; // running north
  g.add(pierStretch(PIER_OUT), back);
  g.traverse((o) => o.isMesh && ((o.castShadow = true), (o.receiveShadow = true)));
  return g;
}

/**
 * @param {(a: number, b: number) => number} hash the room's shared hash (catHash)
 * @returns {{ group: THREE.Group, bobber: THREE.Vector3, head: THREE.Vector3, update(t: number, frozen: boolean, cameraTilt: number): void }}
 *   group: put its origin at the pier's end on the water (the pier runs PIER_OUT west, then north back to land); bobber: where the
 *   bobber floats, and head: the top of its head, in the group
 */
export function createDuck(hash) {
  const cv = Object.assign(document.createElement("canvas"), { width: W * P * N, height: H * P * 2 });
  const c = cv.getContext("2d");
  for (let f = 0; f < N; f++) drawFrame(c, f, false), drawFrame(c, f, true);
  const tex = new THREE.CanvasTexture(cv);
  tex.magFilter = tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.repeat.set(1 / N, 1 / 2);
  const geo = new THREE.PlaneGeometry(1, H / W).translate(0, H / W / 2, 0); // its bottom on the water
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshLambertMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.45, alphaTest: 0.5, side: THREE.DoubleSide }),
  );
  mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ map: tex, alphaTest: 0.5, depthPacking: THREE.RGBADepthPacking });
  mesh.castShadow = true;
  mesh.scale.set(W * DUCK_PX, W * DUCK_PX, 1);
  mesh.position.x = (W / 2 - PIER_END) * DUCK_PX; // the pier's end under its column
  const group = new THREE.Group();
  group.add(createPier(), mesh);
  const bobber = new THREE.Vector3(mesh.position.x + (BOB_X + 1.5 - W / 2) * DUCK_PX, 0, 0);

  // on the water: rings around the bobber; on the ice: the hole it fishes through
  const ripple = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: pixelTexture(RING_ROWS, { o: "#cfe6ff" }), transparent: true, opacity: 0, depthWrite: false }),
  );
  ripple.position.copy(bobber).y = 0.02;
  const hole = new THREE.Mesh(
    new THREE.PlaneGeometry(1.8, 1.8).rotateX(-Math.PI / 2),
    new THREE.MeshLambertMaterial({ map: pixelTexture(HOLE_ROWS, HOLE_COLORS), transparent: true, alphaTest: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }),
  );
  hole.renderOrder = 9; // over the ice, under the rings
  hole.position.copy(bobber).y = 0.03;
  group.add(ripple, hole);

  return {
    group,
    bobber,
    head: new THREE.Vector3(mesh.position.x + (12.5 - W / 2) * DUCK_PX, (H - 6) * DUCK_PX, 0), // the top of its head, in the group
    update(t, frozen, cameraTilt) {
      const f = duckFrame(t, hash);
      tex.offset.set(f / N, frozen ? 0 : 1 / 2); // the texture's v runs up: the winter row is the lower one
      mesh.rotation.set(cameraTilt * 0.5, 0, 0); // faces the camera like the trainers
      hole.visible = frozen;
      const biting = FRAMES[f].startsWith("bite"),
        out = FRAMES[f] === "catch" || FRAMES[f] === "miss";
      ripple.visible = !out;
      const period = biting ? 700 : 2600,
        k = (t % period) / period;
      ripple.scale.setScalar(frozen ? 0.5 + k * (biting ? 0.9 : 0.6) : 1 + k * (biting ? 4 : 2.5)); // in the hole the rings stay inside it
      ripple.material.opacity = (1 - k) * (biting ? 0.6 : 0.3);
    },
  };
}
