// Tuiuiú (the jabiru stork, the Pantanal's bird): only at the Lago. A pixel-art billboard that wades in
// the shallows south of the pier, back and forth along the shore, and stops at each end to fish: it
// dips its long black bill, and now and then comes up with a fish. Where it is and what it does depend
// only on the room's clock (storkAt), so every player at the Lago sees the same bird; nothing is sent.
// Walk up to it and it says something, only to you.
import { createPixelSprite, paintWithOutline } from "./pixel-sprite.js";

export const STORK_NEAR = 5; // how close you come before it talks to you
export const STORK_QUIET = 30_000; // and then not again for this long

export const PHRASES = [
  "Tuiuiú. Ave-símbolo do Pantanal. Pode tirar foto, mas sem flash.",
  "Esse lago é bonito, mas cadê o resto do Pantanal?",
  "Pescando aqui desde antes do seu primeiro commit.",
  "Pescoço preto, colar vermelho e bico de 30 cm. Estilo é isso.",
  "Vim de Corumbá só pra ouvir lo-fi. Tá valendo.",
  "Shh. Os peixes estão quase acreditando que eu sou um poste.",
  "Lá no Pantanal eu tenho um ninho de dois metros. Aqui, um píer emprestado.",
  "A capivara mandou um oi. Mentira, ela nem sabe que eu existo.",
  "Quer dica de pesca? Paciência. E um bico gigante ajuda.",
  "Peixe no bico, pé na água, música boa. Melhor reunião do dia.",
  "Sou a ave mais alta do Pantanal. E a mais humilde também.",
  "Cuidado com o jacaré. Brincadeira, aqui só tem eu mesmo.",
];

// ---- Where it is: one round of the shore every CYCLE ms, by the room's clock ----
// a: one end of its stretch of shallows, b: the other; water: which way the open water is on screen
// (-1 left, 1 right), so it faces the water while it fishes.
const WALK = 14_000;
const FISH = 10_000;
export const CYCLE = 2 * (WALK + FISH);
// while it fishes (ms into the stop): stand, dip, stand, dip, catch, stand
const FISHING = [
  [2000, "stand"],
  [4000, "fish"],
  [5000, "stand"],
  [7500, "fish"],
  [9000, "catch"],
  [FISH, "stand"],
];
export function storkAt(ms, a, b, water = -1) {
  const t = ((ms % CYCLE) + CYCLE) % CYCLE;
  const between = (u) => ({ x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u });
  const side = (dx) => (dx < 0 ? -1 : dx > 0 ? 1 : water);
  const fishing = (f) => FISHING.find(([until]) => f < until)[1];
  const walkFrame = 1 + (Math.floor(t / 300) % 2);
  if (t < WALK) return { ...between(t / WALK), pose: "walk", frame: walkFrame, facing: side(b.x - a.x) };
  if (t < WALK + FISH) return { ...between(1), pose: fishing(t - WALK), facing: water };
  if (t < 2 * WALK + FISH) return { ...between(1 - (t - WALK - FISH) / WALK), pose: "walk", frame: walkFrame, facing: side(a.x - b.x) };
  return { ...between(0), pose: fishing(t - 2 * WALK - FISH), facing: water };
}

// ---- The drawing: 5 frames side by side, 24x32 logical pixels each, at 2x like the trainers ----
// 0 standing, 1-2 walking, 3 fishing (neck down, bill in the water), 4 a fish in the bill.
// Drawn facing left; the texture is mirrored to face right.
const W = 24,
  H = 32,
  FRAMES = 5;
const FRAME = { stand: 0, fish: 3, catch: 4 };
const C = {
  white: "#f4f4f0",
  shade: "#cfd3d6",
  black: "#17171c",
  neck: "#26262e",
  red: "#d8303a",
  redDark: "#9e1f2a",
  eye: "#f4f4f0",
  leg: "#2b2b33",
  fish: "#b8c8d4",
  fishDark: "#6f8494",
  outline: "#1b1b24",
};

function drawFrame(put, f) {
  const grid = Array.from({ length: H }, () => Array(W).fill(null));
  const fill = (x, y, col) => x >= 0 && x < W && y >= 0 && y < H && (grid[y][x] = col);
  const line = (x0, y0, x1, y1, col, thick = 1) => {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) {
      const x = Math.round(x0 + ((x1 - x0) * i) / n),
        y = Math.round(y0 + ((y1 - y0) * i) / n);
      for (let k = 0; k < thick; k++) fill(x + k, y, col);
    }
  };
  // long dark legs, apart when walking
  const legs = f === 1 ? [[11, 9], [15, 17]] : f === 2 ? [[13, 12], [14, 15]] : [[12, 12], [15, 15]];
  for (const [top, foot] of legs) line(top, 20, foot, 30, C.leg), fill(foot - 1, 31, C.leg), fill(foot, 31, C.leg), fill(foot + 1, 31, C.leg);
  // the white body, a little grey underneath, the wing's edge drawn over it
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const u = (x - 15) / 7.5,
        v = (y - 16) / 4.6;
      if (u * u + v * v <= 1) fill(x, y, v > 0.45 ? C.shade : C.white);
    }
  line(10, 15, 21, 17, C.shade);
  // neck (black, with the red band where it meets the body), head and the long bill
  const bent = f === 3;
  const head = bent ? [4, 21] : f === 4 ? [6, 3] : [7, 3];
  line(10, 13, head[0] + 1, head[1] + (bent ? -1 : 2), C.neck, 2);
  for (let y = 11; y <= 14; y++) fill(9, y, C.red), fill(10, y, C.red), fill(11, y, y > 12 ? C.redDark : C.red);
  for (let y = 0; y < 3; y++) for (let x = 0; x < 4; x++) fill(head[0] + x, head[1] + y, C.black);
  fill(head[0] + 2, head[1], C.eye);
  if (bent) {
    // straight down into the water
    line(head[0], head[1] + 3, head[0] - 1, 30, C.black, 2);
  } else {
    // forward, thick at the base and a little upturned at the tip
    line(head[0] - 1, head[1] + 1, head[0] - 6, head[1] + 2, C.black, 1);
    line(head[0] - 1, head[1] + 2, head[0] - 5, head[1] + 3, C.black, 1);
    fill(head[0] - 7, head[1] + 1, C.black);
  }
  if (f === 4) {
    // a fish across the tip of the bill
    for (const [x, y, col] of [[-6, 4, C.fish], [-5, 4, C.fish], [-4, 4, C.fishDark], [-7, 5, C.fish], [-6, 5, C.fishDark], [-3, 3, C.fishDark], [-3, 5, C.fishDark], [-8, 4, C.fish]])
      fill(head[0] + x, head[1] + y, col);
  }
  // outline around the white (the black parts are their own edge)
  paintWithOutline(grid, put, (col) => col === C.white || col === C.shade, C.outline);
}

export function createTuiuiu() {
  // same pixel size as a trainer (5 units per 32px): a bird about as tall as one
  const sprite = createPixelSprite({ w: W, h: H, frames: FRAMES, draw: drawFrame, width: (5 * W) / 32, height: 5, name: "Tuiuiu" });
  return {
    mesh: sprite.mesh,
    // s: storkAt's answer
    show(s) {
      sprite.setFrame(s.pose === "walk" ? s.frame : FRAME[s.pose], s.facing);
    },
    dispose: sprite.dispose,
  };
}
