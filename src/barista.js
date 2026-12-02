// The café's barista: the town's own female trainer (her sprite sheet, public/assets/personagens) in a
// café uniform, recoloured as the sheet loads: the beanie a cap in the apron's green, the red coat a green
// apron over her white scarf, the boots brown. Behind the counter she goes through a little routine
// on a loop: makes a coffee at the espresso machine (with steam), carries the cup along the counter,
// sets it down for whoever ordered it, and goes back. Only for looks: she is not a player, so nothing
// goes through the server; each screen runs the same routine from its own clock. If the sheet can't
// load, a barista drawn in code (below) stands in, as the trainers have theirs.
import * as THREE from "three";

// ---- the sheet: the female trainer's 4 x 4 walk frames (as main.js's GRID: 32 px, 2 px apart) ----
const SHEET = "/assets/personagens/female-character.png";
const GRID = { frame: 32, gap: 2, origin: 2, size: 136, rows: { down: 0, up: 1, left: 2, right: 3 } };
const BACKGROUND = ["136,184,176", "0,128,128"];
// her tones ("r,g,b") and the uniform's
const WHITE = { "232,232,248": [104, 184, 120], "200,200,216": [66, 140, 90], "168,160,200": [40, 94, 62] }; // beanie -> a cap in the apron's green
const UNIFORM = {
  "240,104,72": [92, 170, 108], "192,56,56": [58, 128, 82], "120,64,64": [36, 84, 56], // coat -> apron
  "232,144,192": [132, 90, 64], "192,104,152": [90, 60, 44], // boots -> shoes
};
// The white tones are the beanie on top and the scarf lower down: the beanie ends at the row, between
// these two, with the fewest of them (as main.js's recolorCap). The eye whites are that tone too:
// a lone one with skin or black beside it stays white.
const HEAD_ROWS = [17, 23];
const EYES_FROM_ROW = 14;
const BESIDE_EYE = ["216,160,120", "248,208,184", "0,0,0"];

const framePos = (dir, step) => ({ x: GRID.origin + step * (GRID.frame + GRID.gap), y: GRID.origin + GRID.rows[dir] * (GRID.frame + GRID.gap) });

function uniformSheet(img) {
  const cv = Object.assign(document.createElement("canvas"), { width: GRID.size, height: GRID.size });
  const g = cv.getContext("2d");
  g.drawImage(img, 0, 0, GRID.size, GRID.size, 0, 0, GRID.size, GRID.size);
  const d = g.getImageData(0, 0, GRID.size, GRID.size).data;
  const key = (x, y) => {
    const i = (y * GRID.size + x) * 4;
    return `${d[i]},${d[i + 1]},${d[i + 2]}`;
  };
  const out = new Uint8ClampedArray(d.length); // transparent everywhere but the frames
  for (const dir of Object.keys(GRID.rows))
    for (let step = 0; step < 4; step++) {
      const { x, y } = framePos(dir, step);
      let cut = HEAD_ROWS[0],
        fewest = Infinity;
      for (let r = HEAD_ROWS[0]; r <= HEAD_ROWS[1]; r++) {
        let n = 0;
        for (let xx = x; xx < x + GRID.frame; xx++) if (WHITE[key(xx, y + r)]) n++;
        if (n < fewest) (fewest = n), (cut = r);
      }
      for (let yy = y; yy < y + GRID.frame; yy++)
        for (let xx = x; xx < x + GRID.frame; xx++) {
          const k = key(xx, yy),
            i = (yy * GRID.size + xx) * 4;
          if (BACKGROUND.includes(k)) continue;
          let rgb = UNIFORM[k];
          if (!rgb && WHITE[k] && yy - y < cut) {
            const l = key(xx - 1, yy),
              r = key(xx + 1, yy);
            const eye = yy - y >= EYES_FROM_ROW && !WHITE[l] && !WHITE[r] && (BESIDE_EYE.includes(l) || BESIDE_EYE.includes(r));
            if (!eye) rgb = WHITE[k];
          }
          out.set(rgb ? [...rgb, 255] : [d[i], d[i + 1], d[i + 2], 255], i);
        }
    }
  g.putImageData(new ImageData(out, GRID.size, GRID.size), 0, 0);
  return cv;
}

// What the routine's moments look like on the sheet: which way she faces and a step of her walk.
// At the machine (on her left) she faces it; the rest of the time, the room.
function sheetFrame(frame, t) {
  const walking = Math.floor(t * 8) % 4;
  if (frame.startsWith("work")) return { dir: "left", step: 0 };
  if (frame.startsWith("walkCup")) return { dir: "right", step: walking };
  if (frame.startsWith("walk")) return { dir: "left", step: walking };
  return { dir: "down", step: 0 };
}

// ---- the stand-in, drawn in code: one frame is 16 x 24 pixels; the frames sit side by side in one strip
const FW = 16,
  FH = 24;
const FRAMES = ["idle", "workA", "workB", "cup", "walkA", "walkB", "walkCupA", "walkCupB", "wave"];
const C = {
  hair: "#3a2418", skin: "#f0c8a0", eye: "#2a1a10", mouth: "#c0705a", cheek: "#f0a890",
  shirt: "#f4ead2", shirtDark: "#d8c8a8", apron: "#3f7a4a", apronDark: "#2f5a38",
  pants: "#2a2e38", shoe: "#1a1410", cup: "#f4ead2", coffee: "#6b3a1e", line: "#1a1410",
};

function drawFrame(g, ox, name) {
  const px = (x, y, w, h, c) => {
    g.fillStyle = c;
    g.fillRect(ox + x, y, w, h);
  };
  const side = name.startsWith("walk");
  if (!side) {
    // ---- facing the room ----
    px(6, 0, 4, 2, C.hair); // the bun
    px(4, 2, 8, 3, C.hair);
    px(4, 4, 8, 5, C.skin);
    px(4, 4, 1, 3, C.hair);
    px(11, 4, 1, 3, C.hair);
    px(4, 4, 8, 1, C.hair); // fringe
    px(6, 6, 1, 1, C.eye);
    px(9, 6, 1, 1, C.eye);
    px(5, 7, 1, 1, C.cheek);
    px(10, 7, 1, 1, C.cheek);
    px(7, 8, 2, 1, C.mouth);
    px(7, 9, 2, 1, C.skin); // neck
    px(4, 10, 8, 8, C.shirt);
    px(5, 11, 6, 9, C.apron);
    px(5, 10, 1, 1, C.apronDark);
    px(10, 10, 1, 1, C.apronDark);
    px(7, 14, 2, 1, C.apronDark); // its pocket
    px(5, 20, 2, 2, C.pants);
    px(9, 20, 2, 2, C.pants);
    px(5, 22, 2, 1, C.shoe);
    px(9, 22, 2, 1, C.shoe);
    // the arms
    if (name === "idle") {
      px(3, 11, 1, 6, C.shirt);
      px(12, 11, 1, 6, C.shirt);
      px(3, 17, 1, 1, C.skin);
      px(12, 17, 1, 1, C.skin);
    } else if (name === "workA" || name === "workB") {
      // both hands out to the machine on the left, working the handle
      const y = name === "workA" ? 12 : 13;
      px(1, y, 3, 1, C.shirt);
      px(0, y, 1, 1, C.skin);
      px(3, 11, 1, 2, C.shirt);
      px(12, 11, 1, 3, C.shirt);
      px(9, 14, 4, 1, C.shirt);
      px(8, 14, 1, 1, C.skin);
    } else if (name === "cup") {
      px(3, 11, 1, 3, C.shirt);
      px(12, 11, 1, 3, C.shirt);
      px(4, 14, 2, 1, C.shirt);
      px(10, 14, 2, 1, C.shirt);
      px(6, 14, 1, 1, C.skin);
      px(9, 14, 1, 1, C.skin);
      px(7, 12, 2, 3, C.cup);
      px(7, 12, 2, 1, C.coffee);
    } else if (name === "wave") {
      px(3, 11, 1, 6, C.shirt);
      px(3, 17, 1, 1, C.skin);
      px(12, 6, 1, 5, C.shirt);
      px(12, 5, 1, 1, C.skin);
    }
  } else {
    // ---- walking to the right (turned around for the left) ----
    const b = name.endsWith("B") ? 1 : 0;
    const cup = name.startsWith("walkCup");
    px(4, 1, 2, 2, C.hair); // the bun, at the back of the head
    px(5, 2, 6, 3, C.hair);
    px(6, 4, 5, 5, C.skin);
    px(5, 4, 2, 4, C.hair);
    px(6, 4, 5, 1, C.hair);
    px(9, 6, 1, 1, C.eye);
    px(10, 7, 1, 1, C.cheek);
    px(7, 9, 2, 1, C.skin);
    px(6, 10, 5, 8, C.shirt);
    px(9, 11, 2, 9, C.apron);
    px(6, 18, 3, 2, C.shirtDark);
    if (cup) {
      px(8, 12, 3, 1, C.shirt);
      px(11, 12, 1, 1, C.skin);
      px(11, 10, 2, 2, C.cup);
      px(11, 10, 2, 1, C.coffee);
    } else {
      px(b ? 6 : 8, 11, 1, 5, C.shirtDark);
      px(b ? 6 : 8, 16, 1, 1, C.skin);
    }
    if (b) {
      px(7, 20, 2, 2, C.pants);
      px(7, 22, 3, 1, C.shoe);
    } else {
      px(5, 20, 2, 2, C.pants);
      px(9, 20, 2, 2, C.pants);
      px(4, 22, 3, 1, C.shoe);
      px(9, 22, 3, 1, C.shoe);
    }
  }
}

// draws every frame, then a dark outline around each one, like the trainers'
function barStrip() {
  const cv = document.createElement("canvas");
  cv.width = FW * FRAMES.length;
  cv.height = FH;
  const g = cv.getContext("2d");
  FRAMES.forEach((f, i) => drawFrame(g, i * FW, f));
  const img = g.getImageData(0, 0, cv.width, cv.height);
  const d = img.data;
  const solid = (x, y) => x >= 0 && y >= 0 && x < cv.width && y < cv.height && d[(y * cv.width + x) * 4 + 3] > 0;
  const edge = [];
  for (let y = 0; y < cv.height; y++)
    for (let x = 0; x < cv.width; x++) {
      const inFrame = (nx) => Math.floor(nx / FW) === Math.floor(x / FW);
      if (!solid(x, y) && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => inFrame(x + dx) && solid(x + dx, y + dy))) edge.push([x, y]);
    }
  g.fillStyle = C.line;
  for (const [x, y] of edge) g.fillRect(x, y, 1, 1);
  const tex = new THREE.CanvasTexture(cv);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.repeat.set(1 / FRAMES.length, 1);
  return tex;
}

// The routine, in seconds of one 16 s loop: where they stand (x) and what they do.
const LOOP = 16;
// they stand on the step behind the counter, so the counter hides only their legs and the room
// sees them work
const LIFT = 1.3;
const HAND_Y = 1.1; // where her hands are, above her feet (the sheet's look)
/**
 * @param {{machineX: number, handX: number}} at where the machine's side and the hand-over spot are
 * @param {number} t seconds
 * @returns {{x: number, frame: string, flip: boolean, steam: boolean, cupOut: boolean, bob: number}}
 */
export function baristaAt(at, t) {
  const s = ((t % LOOP) + LOOP) % LOOP;
  const lerp = (a, b, k) => a + (b - a) * Math.min(1, Math.max(0, k));
  const step = (k) => (Math.floor(k * 4) % 2 ? "B" : "A"); // feet, four steps a second
  if (s < 1.5) return { x: at.machineX, frame: "idle", flip: false, steam: false, cupOut: false, bob: 0 };
  if (s < 5.5) return { x: at.machineX, frame: Math.floor(s / 0.35) % 2 ? "workB" : "workA", flip: false, steam: s > 2.5, cupOut: false, bob: 0 };
  if (s < 6.3) return { x: at.machineX, frame: "cup", flip: false, steam: false, cupOut: false, bob: 0 };
  if (s < 9) {
    const k = (s - 6.3) / 2.7;
    return { x: lerp(at.machineX, at.handX, k), frame: "walkCup" + step(s), flip: false, steam: false, cupOut: false, bob: Math.abs(Math.sin(s * Math.PI * 4)) * 0.08 };
  }
  if (s < 9.8) return { x: at.handX, frame: "cup", flip: false, steam: false, cupOut: false, bob: 0 };
  if (s < 12) return { x: at.handX, frame: Math.floor(s / 0.4) % 2 ? "wave" : "idle", flip: false, steam: false, cupOut: true, bob: 0 };
  if (s < 14.7) {
    const k = (s - 12) / 2.7;
    return { x: lerp(at.handX, at.machineX, k), frame: "walk" + step(s), flip: true, steam: false, cupOut: true, bob: Math.abs(Math.sin(s * Math.PI * 4)) * 0.08 };
  }
  return { x: at.machineX, frame: "idle", flip: false, steam: false, cupOut: s < 15.2, bob: 0 };
}

/**
 * The barista, their steam and the cup they serve.
 * @param {{machineX: number, handX: number, z: number, top: number, cupZ: number, steamX: number}} at
 * @returns {{group: THREE.Group, mesh: THREE.Mesh, update: (t: number, tilt: number) => {steam: boolean}, dispose: () => void}}
 *   mesh: her body (main.js puts what she says over it); update tells whether the machine is steaming
 */
export function createBarista(at) {
  const own = [];
  const keep = (x) => (own.push(x), x);
  const group = new THREE.Group();
  group.name = "Barista";
  const geo = keep(new THREE.PlaneGeometry(1, 1));
  geo.translate(0, 0.5, 0); // feet at the origin
  const material = keep(new THREE.MeshLambertMaterial({ alphaTest: 0.5, side: THREE.DoubleSide }));
  const body = new THREE.Mesh(geo, material);
  body.position.set(at.machineX, 0, at.z);
  body.visible = false; // until her look is ready
  group.add(body);
  // Her look: the trainer's sheet in uniform, the size of the trainers (a 32 px frame is 5 units, its
  // feet a little above its bottom), or the barista drawn in code if the sheet doesn't load.
  let tex = null,
    fromSheet = false,
    footY = 0,
    gone = false;
  const wear = (t, sheet) => {
    if (gone) return;
    tex = keep(t);
    fromSheet = sheet;
    if (sheet) {
      tex.repeat.set(GRID.frame / GRID.size, GRID.frame / GRID.size);
      body.scale.set(5, 5, 1);
      footY = 0.75; // her feet are 0.25 above the frame's bottom, and she is shorter than the drawn one: a higher step
    } else body.scale.set((4.3 * FW) / FH, 4.3, 1);
    material.map = tex;
    material.needsUpdate = true;
    body.visible = true;
  };
  const img = new Image();
  img.onload = () => {
    const t = new THREE.CanvasTexture(uniformSheet(img));
    t.magFilter = t.minFilter = THREE.NearestFilter;
    t.generateMipmaps = false;
    t.colorSpace = THREE.SRGBColorSpace;
    wear(t, true);
  };
  img.onerror = () => wear(barStrip(), false);
  img.src = SHEET;

  // the steam: little puffs rising from the machine's spouts while it brews
  const steamMat = keep(new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0, depthWrite: false }));
  const puffGeo = keep(new THREE.BoxGeometry(0.22, 0.22, 0.22));
  const puffs = [0, 1, 2, 3].map((i) => {
    const p = new THREE.Mesh(puffGeo, steamMat.clone());
    keep(p.material);
    p.userData.phase = i / 4;
    group.add(p);
    return p;
  });

  // the cup set down on the counter for whoever ordered it, on its saucer
  const cup = new THREE.Group();
  const saucer = new THREE.Mesh(keep(new THREE.BoxGeometry(0.6, 0.06, 0.6)), keep(new THREE.MeshLambertMaterial({ color: "#e8dcc0" })));
  const mug = new THREE.Mesh(keep(new THREE.BoxGeometry(0.36, 0.34, 0.36)), keep(new THREE.MeshLambertMaterial({ color: C.cup })));
  mug.position.y = 0.23;
  const top = new THREE.Mesh(keep(new THREE.BoxGeometry(0.3, 0.02, 0.3)), keep(new THREE.MeshBasicMaterial({ color: C.coffee })));
  top.position.y = 0.41;
  cup.add(saucer, mug, top);
  cup.position.set(at.handX, at.top + 0.03, at.cupZ);
  cup.visible = false;
  group.add(cup);

  // the cup in her hands, while she carries it
  const held = new THREE.Mesh(mug.geometry, mug.material);
  const heldTop = new THREE.Mesh(top.geometry, top.material);
  heldTop.position.y = 0.18;
  held.add(heldTop);
  held.visible = false;
  group.add(held);

  return {
    group,
    mesh: body,
    update(t, tilt) {
      const now = baristaAt(at, t);
      let bob = now.bob,
        facing = "down";
      if (fromSheet) {
        const f = sheetFrame(now.frame, t);
        const { x, y } = framePos(f.dir, f.step);
        tex.offset.set(x / GRID.size, 1 - (y + GRID.frame) / GRID.size);
        facing = f.dir;
        if (now.frame === "workB") bob += 0.06; // working the handle
        if (now.frame === "wave") bob += 0.14; // a little hop: here's your coffee
      } else if (tex) {
        tex.offset.x = FRAMES.indexOf(now.frame) / FRAMES.length;
        body.scale.x = Math.abs(body.scale.x) * (now.flip ? -1 : 1);
      }
      body.position.x = now.x;
      body.position.y = LIFT + footY + bob;
      held.visible = fromSheet && (now.frame === "cup" || now.frame.startsWith("walkCup"));
      held.position.set(now.x + (facing === "right" ? 0.55 : 0), body.position.y + 0.25 + HAND_Y, at.z + 0.35);
      // Turned to the camera like the trainers, but only part way: standing right against the back
      // wall, a full lean would put their head through it.
      body.rotation.x = tilt * 0.35;
      cup.visible = now.cupOut;
      for (const p of puffs) {
        const k = (t * 0.8 + p.userData.phase) % 1;
        p.position.set(at.steamX + Math.sin((k + p.userData.phase) * 9) * 0.15, at.top + 1.0 + k * 1.6, at.cupZ - 0.3);
        p.scale.setScalar(0.6 + k);
        p.material.opacity = now.steam ? 0.55 * (1 - k) : 0;
      }
      return { steam: now.steam };
    },
    dispose() {
      gone = true;
      group.removeFromParent();
      own.forEach((x) => x.dispose?.());
    },
  };
}
