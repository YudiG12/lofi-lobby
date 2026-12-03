// Dog: a dachshund drawn in code (long body, short legs, floppy ears, a red collar with a gold
// tag). It roams the town with the cats' walk (same nav grid, same room clock, so everyone sees it
// in the same place) and sits down wagging when someone pets it. Unlike the cats it keeps its
// paws on the ground: no riding on heads. Same sprite API as createCat (mesh, setPose, setDir,
// update, dispose), so main.js treats it like one more animal.
import * as THREE from "three";

// Configured like the cats: one entry per dog (main.js walks them with the cats; the worker
// syncs the petting by id).
export const DOGS = [{ id: "dachshund", palette: "dachshund", seed: 613, speed: 2.3, kind: "dog" }];

export const DOG_PALETTES = {
  dachshund: {
    light: "#e09553",
    base: "#bf6a2e",
    dark: "#94491d",
    darker: "#66300f",
    outline: "#1d120b",
    ear: "#7e3c15",
    muzzle: "#d9884a",
    nose: "#1d120b",
    eye: "#24150b",
    shine: "#ffffff",
    tongue: "#ef7d93",
    collar: "#d33a3a",
    tag: "#ffd34d",
    heart: "#ff5d7a",
  },
};

// Said when someone pets it.
export const PHRASES = [
  "Au! Carinho aprovado sem revisão. Pode dar merge.",
  "Mais um pouco atrás da orelha e eu fecho todas as suas issues.",
  "Sou salsicha, mas meu amor é longo igual meu corpo.",
  "Au au. Isso conta como pair programming?",
  "Não conta pros gatos. Eles acham que mandam na vila.",
  "Rabinho a 200 rpm. Desempenho melhor que o build.",
  "Se tiver petisco, eu viro mascote oficial do repositório.",
  "Fiz deploy de lambida em produção. Sem rollback.",
  "Pernas curtas, coração gigante, zero bugs.",
  "Au! Agora vou farejar a capivara. Ela tem cheiro de grama.",
];

// Sprite sheet: 4 columns x 6 rows, 24x24 logical pixels drawn at 2x:
//   row 0: walk down (front)   row 1: walk up (back)   row 2: walk left   row 3: walk right (mirrored)
//   row 4: sit (tail wag; 2-3 blink)   row 5: petted (happy eyes, tongue out, fast wag, a heart)
const W = 24;
const H = 24;
const P = 2;
const COLS = 4;
const ROWS = 6;
const DIR_ROW = { down: 0, up: 1, left: 2, right: 3 };

function buildFrameGrid(row, col, C) {
  const grid = Array.from({ length: H }, () => Array(W).fill(null));
  const put = (x, y, c) => {
    if (x >= 0 && x < W && y >= 0 && y < H) grid[y][x] = c;
  };
  const rect = (x0, y0, w, h, c) => {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) put(x, y, c);
  };
  const bob = row <= 3 && col % 2 ? -1 : 0;

  // the head seen from the front: skull, long muzzle toward the camera, floppy ears
  const frontHead = (hx, hy, { eyes = "open", tongue = false } = {}) => {
    rect(hx, hy, 8, 6, C.base); // skull
    rect(hx + 1, hy, 6, 1, C.light);
    rect(hx + 2, hy + 4, 4, 3, C.muzzle); // muzzle
    put(hx + 3, hy + 4, C.nose);
    put(hx + 4, hy + 4, C.nose);
    rect(hx - 2, hy + 1, 2, 6, C.ear); // ears hanging down both sides
    rect(hx + 8, hy + 1, 2, 6, C.ear);
    put(hx - 2, hy + 1, C.dark);
    put(hx + 9, hy + 1, C.dark);
    if (eyes === "closed") {
      // happy ^ ^
      put(hx + 1, hy + 2, C.eye);
      put(hx + 2, hy + 1, C.eye);
      put(hx + 3, hy + 2, C.eye);
      put(hx + 4, hy + 2, C.eye);
      put(hx + 5, hy + 1, C.eye);
      put(hx + 6, hy + 2, C.eye);
    } else if (eyes === "blink") {
      rect(hx + 1, hy + 2, 2, 1, C.darker);
      rect(hx + 5, hy + 2, 2, 1, C.darker);
    } else {
      rect(hx + 1, hy + 2, 2, 2, C.eye);
      put(hx + 1, hy + 2, C.shine);
      rect(hx + 5, hy + 2, 2, 2, C.eye);
      put(hx + 5, hy + 2, C.shine);
    }
    if (tongue) {
      rect(hx + 3, hy + 7, 2, 2, C.tongue);
      put(hx + 3, hy + 6, C.darker); // open mouth
      put(hx + 4, hy + 6, C.darker);
    }
  };
  const collarFront = (x, y, w) => {
    rect(x, y, w, 1, C.collar);
    put(x + (w >> 1), y + 1, C.tag);
  };
  // a short tail that wags: one of four positions
  const tail = (pts) => pts.forEach(([x, y], i) => put(x, y, i === pts.length - 1 ? C.darker : C.dark));

  if (row === 0) {
    // walking toward the camera: the long body runs away behind the chest
    const back = [
      [[16, 11], [17, 10], [18, 9]],
      [[16, 11], [17, 11], [18, 10]],
      [[7, 11], [6, 10], [5, 9]],
      [[7, 11], [6, 11], [5, 10]],
    ][col];
    tail(back);
    rect(8, 12 + bob, 8, 4, C.dark); // the rest of the body, foreshortened
    rect(9, 12 + bob, 6, 1, C.base);
    rect(9, 14 + bob, 6, 4, C.base); // chest
    rect(10, 14 + bob, 4, 3, C.light);
    const l = col === 1 ? -1 : 0,
      r = col === 3 ? -1 : 0;
    rect(9, 18 + l, 2, 3, C.dark); // short front legs
    rect(13, 18 + r, 2, 3, C.dark);
    rect(9, 20 + l, 2, 1, C.darker);
    rect(13, 20 + r, 2, 1, C.darker);
    frontHead(8, 5 + bob);
    collarFront(9, 12 + bob, 6);
  } else if (row === 1) {
    // walking away: rump, hind legs, tail up and wagging, the back of the head with the ears
    rect(8, 12 + bob, 8, 6, C.base);
    rect(9, 12 + bob, 6, 1, C.light);
    rect(8, 17 + bob, 8, 1, C.dark);
    const l = col === 1 ? -1 : 0,
      r = col === 3 ? -1 : 0;
    rect(9, 18 + l, 2, 3, C.dark);
    rect(13, 18 + r, 2, 3, C.dark);
    rect(9, 20 + l, 2, 1, C.darker);
    rect(13, 20 + r, 2, 1, C.darker);
    rect(9, 5 + bob, 6, 6, C.base); // back of the head
    rect(10, 5 + bob, 4, 1, C.light);
    rect(7, 6 + bob, 2, 6, C.ear);
    rect(15, 6 + bob, 2, 6, C.ear);
    rect(9, 11 + bob, 6, 1, C.collar);
    const up = [
      [[12, 12], [11, 11], [10, 10], [10, 9]],
      [[12, 12], [12, 11], [12, 10], [12, 9]],
      [[12, 12], [13, 11], [14, 10], [14, 9]],
      [[12, 12], [12, 11], [12, 10], [12, 9]],
    ][col];
    tail(up.map(([x, y]) => [x, y + bob]));
  } else if (row === 2 || row === 3) {
    // walking left (row 3 is the same, mirrored): the long sausage body on short legs
    const wag = [
      [[21, 12], [22, 11], [23, 10]],
      [[21, 12], [22, 12], [23, 11]],
      [[21, 12], [22, 11], [22, 10]],
      [[21, 12], [22, 12], [23, 12]],
    ][col];
    tail(wag.map(([x, y]) => [x, y + bob]));
    rect(7, 12 + bob, 14, 5, C.base); // body
    rect(8, 12 + bob, 12, 1, C.light);
    rect(8, 16 + bob, 12, 1, C.dark);
    rect(9, 15 + bob, 4, 1, C.light); // chest
    // legs: front pair and back pair, a short trot
    const strides = [
      [[8, 0], [11, -1], [16, -1], [19, 0]],
      [[9, -1], [11, 0], [17, 0], [19, -1]],
      [[8, -1], [10, 0], [16, 0], [18, -1]],
      [[9, 0], [11, -1], [17, -1], [19, 0]],
    ][col];
    strides.forEach(([x, lift], i) => {
      rect(x, 17 + bob, 2, 3 + lift, i % 2 ? C.darker : C.dark);
      rect(x, 19 + bob + lift, 2, 1, C.darker);
    });
    // head: skull, long muzzle to the left (a pixel in from the edge, for the outline), floppy ear,
    // eye, nose
    rect(4, 8 + bob, 6, 5, C.base);
    rect(5, 8 + bob, 4, 1, C.light);
    rect(1, 10 + bob, 4, 3, C.muzzle);
    put(1, 10 + bob, C.nose);
    put(1, 11 + bob, C.nose);
    put(2, 12 + bob, C.darker); // mouth line
    put(3, 12 + bob, C.darker);
    rect(7, 9 + bob, 2, 5, C.ear);
    put(7, 13 + bob, C.darker);
    put(5, 9 + bob, C.eye);
    put(5, 10 + bob, C.eye);
    put(6, 9 + bob, C.shine);
    rect(8, 12 + bob, 2, 2, C.base); // neck
    rect(9, 12 + bob, 1, 3, C.collar);
    put(9, 15 + bob, C.tag);
  } else {
    // row 4: sitting, facing the camera | row 5: petted (eyes shut happy, tongue out, fast wag, heart)
    const happy = row === 5;
    const wags = happy
      ? [
          [[16, 19], [17, 18], [18, 17]],
          [[16, 20], [17, 20], [18, 20]],
          [[16, 19], [17, 18], [18, 17]],
          [[16, 20], [17, 20], [18, 20]],
        ]
      : [
          [[16, 20], [17, 20], [18, 19]],
          [[16, 20], [17, 19], [18, 18]],
          [[16, 20], [17, 20], [18, 19]],
          [[16, 20], [17, 19], [18, 18]],
        ];
    tail(wags[col]);
    rect(7, 16, 10, 5, C.base); // haunches
    rect(7, 20, 10, 1, C.dark);
    rect(9, 12, 6, 8, C.base); // chest, upright
    rect(10, 13, 4, 6, C.light);
    rect(9, 18, 2, 3, C.dark); // front legs
    rect(13, 18, 2, 3, C.dark);
    rect(9, 20, 2, 1, C.darker);
    rect(13, 20, 2, 1, C.darker);
    const lift = happy && col % 2 ? -1 : 0;
    frontHead(8, 5 + lift, { eyes: happy ? "closed" : col >= 2 ? "blink" : "open", tongue: happy });
    collarFront(9, 12, 6);
    if (happy && col < 2) {
      // a little heart floating up by the head
      const hy = col ? 1 : 2;
      put(17, hy, C.heart);
      put(19, hy, C.heart);
      rect(17, hy + 1, 3, 1, C.heart);
      put(18, hy + 2, C.heart);
    }
  }

  if (row === 3) for (let y = 0; y < H; y++) grid[y].reverse();

  // crisp 1px outline around everything (not the heart, which floats free)
  const out = grid.map((r) => r.slice());
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      if (!grid[y][x] && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([ax, ay]) => grid[y + ay]?.[x + ax] && grid[y + ay][x + ax] !== C.heart))
        out[y][x] = C.outline;
  return out;
}

export function createDog(paletteName = "dachshund") {
  const pal = DOG_PALETTES[paletteName] || DOG_PALETTES.dachshund;
  const cv = Object.assign(document.createElement("canvas"), { width: W * P * COLS, height: H * P * ROWS });
  const ctx = cv.getContext("2d");
  for (let row = 0; row < ROWS; row++)
    for (let col = 0; col < COLS; col++) {
      const out = buildFrameGrid(row, col, pal);
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++)
          if (out[y][x]) {
            ctx.fillStyle = out[y][x];
            ctx.fillRect(col * W * P + x * P, row * H * P + y * P, P, P);
          }
    }
  const tex = new THREE.CanvasTexture(cv);
  tex.magFilter = tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.repeat.set(1 / COLS, 1 / ROWS);

  const geo = new THREE.PlaneGeometry(1, 1);
  geo.translate(0, 0.45, 0); // feet near the origin, like the trainers, the capybara and the cats
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide }));
  mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ map: tex, alphaTest: 0.5, depthPacking: THREE.RGBADepthPacking });
  mesh.customDistanceMaterial = new THREE.MeshDistanceMaterial({ map: tex, alphaTest: 0.5 });
  mesh.castShadow = true;
  mesh.scale.set(3.5, 3.5, 1);

  let pose = "sit"; // "walk" | "sit" | "eat" (petted); a "perch" never comes, but would just sit
  let dir = "down";
  const setCell = (col, row) => tex.offset.set(col / COLS, (ROWS - 1 - row) / ROWS);
  setCell(0, 4);

  return {
    mesh,
    setPose(p) {
      pose = p;
    },
    setDir(d) {
      if (d in DIR_ROW) dir = d;
    },
    update(t) {
      if (pose === "walk") setCell(Math.floor(t / 140) % 4, DIR_ROW[dir]); // short legs, quick steps
      else if (pose === "eat") setCell(Math.floor(t / 110) % 4, 5);
      else setCell(Math.floor(t / 300) % 2 + (t % 4600 < 160 ? 2 : 0), 4);
    },
    dispose() {
      geo.dispose();
      mesh.material.dispose();
      mesh.customDepthMaterial.dispose();
      mesh.customDistanceMaterial.dispose();
      tex.dispose();
    },
  };
}
