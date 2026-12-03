// Tigre-d'água (Trachemys dorbigni, the slider turtle of southern Brazil's lakes and rivers): only at
// the Lago. It swims along the shore with just its shell and head above the water, climbs the bank,
// walks up onto the grass to sunbathe for a while, and goes back in. Like the tuiuiú (src/tuiuiu.js)
// it follows the room's clock (turtleAt), so everyone at the Lago sees it in the same place.
import { createPixelSprite, paintWithOutline } from "./pixel-sprite.js";

export const TURTLE_RADIUS = 0.7; // on land nobody walks through it (in the water nobody gets there)

// ---- Where it is: one round every CYCLE ms ----
// route: { start, legs: [{ to, ms, mode }] }, mode "swim" (in the water), "climb" (up or down the
// bank, the water at one end), "walk" (on land) or "rest" (sunbathing, `to` where it already is)
export function turtleRound(route) {
  return route.legs.reduce((sum, l) => sum + l.ms, 0);
}
// wet: 1 in the water, 0 on land, between on the bank; facing: -1 left, 1 right
export function turtleAt(ms, route) {
  const cycle = turtleRound(route);
  let t = ((ms % cycle) + cycle) % cycle;
  let from = route.start,
    facing = -1,
    wet = 1;
  for (const leg of route.legs) {
    const dx = leg.to.x - from.x;
    if (dx) facing = dx < 0 ? -1 : 1;
    const u = Math.min(1, t / leg.ms);
    const wetFrom = wet;
    const wetTo = leg.mode === "swim" ? 1 : leg.mode === "climb" ? 1 - wetFrom : 0;
    if (t < leg.ms) {
      const moving = leg.mode !== "rest";
      return {
        x: from.x + dx * u,
        z: from.z + (leg.to.z - from.z) * u,
        wet: wetFrom + (wetTo - wetFrom) * u,
        mode: leg.mode,
        hop: leg.mode === "climb" ? Math.sin(Math.PI * u) : 0, // up over the shore's stone rim and down
        facing,
        frame: leg.mode === "rest" ? 2 : leg.mode === "swim" ? 3 : moving ? Math.floor(ms / 260) % 2 : 0,
      };
    }
    t -= leg.ms;
    from = leg.to;
    wet = wetTo;
  }
  return { x: from.x, z: from.z, wet, mode: "rest", hop: 0, facing, frame: 2 }; // (never: t < cycle)
}

// How high its feet are: shell and head over the water while it swims (waterY: the water's level), on
// the grass on land, and on the bank a hop over the stone rim (src/lake.js, RIM_TOP 0.55 over the
// grass), so it never goes through it
export const SWIM_DEPTH = 0.55;
const HOP = 1.4;
export function turtleY(s, waterY) {
  return (waterY - SWIM_DEPTH) * s.wet + HOP * s.hop;
}

// ---- The drawing: 4 frames, 20x12 logical pixels, facing left ----
// 0-1 walking (legs swap), 2 resting (head and legs pulled in), 3 swimming (head out, legs back)
const W = 20,
  H = 12,
  FRAMES = 4;
const C = {
  shell: "#4f7a3a",
  shellLight: "#6e9a4a",
  stripe: "#e0c04a",
  rim: "#d8a83a",
  skin: "#4a6b3a",
  skinDark: "#36502b",
  ear: "#e2572e", // the red-orange stripe behind the eye
  eye: "#111114",
  outline: "#1b1b24",
};
function drawFrame(put, f) {
  const grid = Array.from({ length: H }, () => Array(W).fill(null));
  const fill = (x, y, col) => x >= 0 && x < W && y >= 0 && y < H && (grid[y][x] = col);
  // legs, under the shell
  const legs = f === 0 ? [5, 14] : f === 1 ? [7, 12] : f === 3 ? [15, 16] : [];
  for (const x of legs) for (let y = 8; y < 11; y++) fill(x, y, C.skinDark), fill(x + 1, y, C.skin);
  // the shell: a low dome, yellow lines across it, the rim yellow underneath
  for (let y = 2; y <= 8; y++)
    for (let x = 3; x <= 16; x++) {
      const u = (x - 9.5) / 6.8,
        v = (y - 8) / 6;
      if (u * u + v * v <= 1) fill(x, y, y < 4 ? C.shellLight : C.shell);
    }
  for (const x of [7, 10, 13]) for (let y = 3; y <= 7; y++) if (grid[y][x]) fill(x, y, C.stripe);
  for (let x = 3; x <= 16; x++) fill(x, 8, C.rim);
  fill(17, 7, C.shell), fill(18, 7, C.skinDark); // the tail
  // the head: out in front, or pulled in to rest
  const hx = f === 2 ? 2 : f === 3 ? 0 : 1,
    hy = f === 3 ? 4 : 5;
  for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) fill(hx + x, hy + y, C.skin);
  if (f !== 2) for (let x = hx + 3; x < 4; x++) fill(x, hy + 1, C.skin), fill(x, hy + 2, C.skinDark); // the neck
  fill(hx + 1, hy, C.eye);
  fill(hx + 2, hy + 1, C.ear), fill(hx + 3, hy + 1, C.ear);
  paintWithOutline(grid, put, (col) => !!col, C.outline);
}

export function createTurtle() {
  // a little bigger than life, so its stripes read on screen
  const sprite = createPixelSprite({ w: W, h: H, frames: FRAMES, draw: drawFrame, width: 2.4, height: 1.44, name: "Tigre-d'agua" });
  return {
    mesh: sprite.mesh,
    // s: turtleAt's answer
    show(s) {
      sprite.setFrame(s.frame, s.facing);
    },
    dispose: sprite.dispose,
  };
}
