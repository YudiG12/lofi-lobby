// The town's edge: where the town ends, around where anyone can walk (WALK, src/town-pond.js). It
// used to be a square of pines, two rows deep along most of it; now it is one line of what a
// village's edge has, by turns: stretches of wooden fence, rocks of all sizes, pines and round
// trees, a bush or a rock out on the grass past it, and the forest beyond (src/surroundings.js).
// What stops a trainer is WALK itself, not the things drawn on the line: they only show where it is.
// Pure data (no three.js): src/town-edge.js builds it, the tests check it.
import { WALK, NORTH_GATE, WEST_GATE } from "./town-pond.js";

export const EDGE = 1.2; // the line stands this far outside where anyone can walk
export const SEGMENT = 2.4; // a stretch of fence between two posts
const TREE_OUT = 1.6; // trees stand a little farther out than the line, so their crowns hardly reach in

// The line's runs: its sides, broken where a way goes through (openings: [{ side, from, to }], side
// "north" | "south" | "east" | "west", from..to along the side). The north and south runs reach the
// corners; the east and west ones stop short of them. `out` points away from the town.
export function edgeRuns(openings = []) {
  const x0 = WALK.x0 - EDGE, x1 = WALK.x1 + EDGE, z0 = WALK.z0 - EDGE, z1 = WALK.z1 + EDGE;
  const sides = [
    { side: "north", axis: "x", at: z0, from: x0, to: x1, out: [0, -1] },
    { side: "south", axis: "x", at: z1, from: x0, to: x1, out: [0, 1] },
    { side: "west", axis: "z", at: x0, from: z0 + 2.5, to: z1 - 2.5, out: [-1, 0] },
    { side: "east", axis: "z", at: x1, from: z0 + 2.5, to: z1 - 2.5, out: [1, 0] },
  ];
  const all = [
    { side: "north", from: NORTH_GATE.x0 - 0.6, to: NORTH_GATE.x1 + 0.6 }, // the path up to the Lago
    { side: "west", from: WEST_GATE.z0 - 0.6, to: WEST_GATE.z1 + 0.6 }, // the road to the farm
    ...openings,
  ];
  const runs = [];
  for (const s of sides) {
    const gaps = all.filter((o) => o.side === s.side).sort((a, b) => a.from - b.from);
    let from = s.from;
    for (const g of gaps) {
      if (g.from > from) runs.push({ ...s, from, to: g.from });
      from = Math.max(from, g.to);
    }
    if (s.to > from) runs.push({ ...s, from });
  }
  return runs;
}

// a seeded generator, so every player sees the same edge
function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Everything on the edge: fence posts { x, z } and rails { x0, z0, x1, z1 } between them, rocks,
// pines, round trees and bushes { x, z, s (size), rot }.
export function edgeLayout(openings = [], seed = 7) {
  const rnd = seeded(seed);
  const out = { posts: [], rails: [], rocks: [], pines: [], roundTrees: [], bushes: [] };
  const turn = () => rnd() * Math.PI * 2;
  for (const run of edgeRuns(openings)) {
    // a point on the line, at t along it, pushed `away` out of the town
    const at = (t, away = 0) =>
      run.axis === "x" ? { x: t + run.out[0] * away, z: run.at + run.out[1] * away } : { x: run.at + run.out[0] * away, z: t + run.out[1] * away };
    const rock = (t, s) => out.rocks.push({ ...at(t + (rnd() - 0.5) * 0.6, 0.2 + rnd() * 0.5), s, rot: turn() });
    // the south is the camera's side (it looks north): only low things there, a tree would hide
    // whoever walks along the bottom of the fair
    const low = run.side === "south";
    const tree = (t) => {
      const p = { ...at(t, TREE_OUT + rnd() * 0.8), rot: turn() };
      const kind = rnd();
      if (low) out.bushes.push({ ...at(t, 0.6), s: 0.9 + kind * 0.4, rot: p.rot });
      else if (kind < 0.55) out.pines.push({ ...p, s: 0.62 + rnd() * 0.3 });
      else out.roundTrees.push({ ...p, s: 0.85 + rnd() * 0.3 });
      // something at its foot, now and then
      if (rnd() < 0.5) rock(t + (rnd() < 0.5 ? -1.3 : 1.3), 0.55 + rnd() * 0.35);
    };
    // a run starts and ends on something solid: a corner, or a way through
    const ends = (t) => (rnd() < 0.5 ? tree(t) : (rock(t - 0.5, 1.1 + rnd() * 0.4), rock(t + 0.6, 0.7 + rnd() * 0.3)));
    ends(run.from + 0.8);
    let t = run.from + 2.6;
    while (run.to - t > 3.4) {
      const r = rnd();
      // a stretch of fence: 1..4 lengths, a post at each end (rocks where not even one fits)
      const n = Math.min(1 + Math.floor(rnd() * 4), Math.floor((run.to - 3.4 - t) / SEGMENT));
      if (r < 0.42 && n >= 1) {
        for (let k = 0; k <= n; k++) out.posts.push(at(t + k * SEGMENT));
        for (let k = 0; k < n; k++) {
          const a = at(t + k * SEGMENT), b = at(t + (k + 1) * SEGMENT);
          out.rails.push({ x0: a.x, z0: a.z, x1: b.x, z1: b.z });
        }
        t += n * SEGMENT + 0.5;
      } else if (r < 0.64 || n < 1) {
        // rocks: a big one and one or two smaller beside it
        rock(t + 0.8, 1.05 + rnd() * 0.5);
        rock(t + 2.1, 0.6 + rnd() * 0.4);
        if (rnd() < 0.5) rock(t + 2.9, 0.5 + rnd() * 0.3);
        t += 3.4;
      } else {
        tree(t + 1.6);
        t += 3.4;
      }
    }
    ends(run.to - 0.8);
    // out on the grass past the line, toward the forest: a bush, a rock or a round tree now and then
    for (let s = run.from + 2; s < run.to - 2; s += 4.5) {
      const r = rnd(), away = 2.6 + rnd() * 3.6, along = s + (rnd() - 0.5) * 2.5;
      if (r < 0.28) out.bushes.push({ ...at(along, away), s: 0.7 + rnd() * 0.5, rot: turn() });
      else if (r < 0.44) out.rocks.push({ ...at(along, away), s: 0.5 + rnd() * 0.6, rot: turn() });
      else if (r < 0.58 && !low) out.roundTrees.push({ ...at(along, away + 1.5), s: 0.8 + rnd() * 0.4, rot: turn() });
    }
  }
  return out;
}

// how many triangles it all draws, given what each piece costs
export function edgeTriangles(layout, cost) {
  return (
    layout.posts.length * cost.post + layout.rails.length * cost.rail * 2 + layout.rocks.length * cost.rock +
    layout.pines.length * cost.pine + layout.roundTrees.length * cost.roundTree + layout.bushes.length * cost.bush
  );
}
