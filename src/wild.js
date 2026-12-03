// Wild Pokémon: leaves fall from a tree, one hops out from behind it, stays a little and walks back;
// Magikarp splashes in the town's pond. When, where and which come from src/wild-schedule.js (the
// room's clock); this file only draws it. The sprites are the buddies' (src/buddy-sprite.js).
import * as THREE from "three";
import { WORLD_PER_PIXEL } from "./buddy-sprite.js";
import { SPECIES, SPOTS, WATER_SPOTS, WINDOW_MS, phaseAt, phasesOf, sightingOf } from "./wild-schedule.js";

const BEHIND = 1.4; // how far north of the trunk it hides
const CROWN = 1.6; // the trees' crown, from the trunk: beside it, the tree no longer covers it
const FRONT = 0.8; // how far south of the trunk it stands when out
const HOP = 1.2; // how high it hops
const FLY = 2.6; // how high Pidgey and Celebi fly
const SPLASH_EVERY = 700; // ms between Magikarp's splashes
const SUNK = 0.9; // how far under the surface Magikarp waits

const sheet = (file, columns, frameWidth, frameHeight, durations) => ({ file, columns, rows: 8, frameWidth, frameHeight, durations });
const HOP_DURATIONS = [2, 1, 2, 3, 4, 4, 3, 2, 1, 2];
// frame sizes and timing from each one's AnimData.xml (PMDCollab SpriteCollab)
const LOOKS = {
  eevee: { idle: sheet("Idle-Anim.png", 2, 24, 32, [16, 16]), walk: sheet("Walk-Anim.png", 7, 40, 48, [4, 4, 4, 4, 6, 2, 2]), hop: sheet("Hop-Anim.png", 10, 32, 80, HOP_DURATIONS), tailWhip: sheet("TailWhip-Anim.png", 12, 24, 32, Array(12).fill(6)) },
  pidgey: { idle: sheet("Idle-Anim.png", 5, 24, 40, [30, 4, 4, 4, 4]), flap: sheet("FlapAround-Anim.png", 18, 24, 40, Array(18).fill(2)) },
  zigzagoon: { idle: sheet("Idle-Anim.png", 6, 32, 40, [40, 2, 4, 4, 4, 2]), walk: sheet("Walk-Anim.png", 7, 40, 40, [6, 4, 4, 2, 4, 4, 4]), hop: sheet("Hop-Anim.png", 10, 32, 80, HOP_DURATIONS), rearUp: sheet("RearUp-Anim.png", 12, 40, 40, [40, 2, 2, 3, 1, 3, 1, 3, 1, 3, 1, 2]) },
  yamper: { idle: sheet("Idle-Anim.png", 2, 24, 32, [60, 16]), walk: sheet("Walk-Anim.png", 7, 32, 48, [6, 4, 6, 6, 4, 6, 4]), hop: sheet("Hop-Anim.png", 10, 24, 88, HOP_DURATIONS), nod: sheet("Nod-Anim.png", 3, 32, 32, [40, 8, 6]) },
  celebi: { idle: sheet("Idle-Anim.png", 6, 24, 56, [8, 7, 6, 6, 6, 7]), flap: sheet("Walk-Anim.png", 8, 24, 48, Array(8).fill(4)), twirl: sheet("Twirl-Anim.png", 16, 24, 56, [40, 1, 1, 1, 1, 1, 1, 6, 2, 2, 2, 2, 2, 2, 2, 2]) }, // floats: its walk is flying
  magikarp: { idle: sheet("Idle-Anim.png", 4, 32, 32, [8, 10, 10, 12]), hop: sheet("Hop-Anim.png", 10, 32, 72, HOP_DURATIONS) },
  snorlax: {
    idle: sheet("Idle-Anim.png", 6, 32, 64, [40, 1, 3, 4, 3, 1]),
    walk: sheet("Walk-Anim.png", 4, 32, 48, [8, 10, 8, 10]),
    sleep: { ...sheet("Sleep-Anim.png", 2, 40, 24, [30, 35]), rows: 1 },
  },
};
// what one does instead of standing (idle), by phase: each one's own thing while it is out
const POSES = {
  eevee: { out: "tailWhip" },
  yamper: { out: "nod" }, // his Sit is drawn from behind; the nod waits on its first frame, to stay calm
  zigzagoon: { out: "rearUp" }, // stands on his hind legs, looking around; waits on the first frame
  celebi: { out: "twirl" }, // spins in the air; waits on the first frame, to stay calm
  snorlax: { out: "sleep" }, // his idle is a little jump
};
const FLIES = new Set(["pidgey", "celebi"]); // flies out and back instead of hopping
const SCALE = { snorlax: 2, celebi: 0.6 }; // Snorlax bigger on purpose: he doesn't fit behind the pine
const HOVER = { celebi: 1.2 }; // floats this high: glides up from behind the tree, hovers, glides back

// Leaves that fall from the tree while something moves behind it (the rustle), drawn in code: a few
// pixels each, in two light greens (darker ones disappear against the crown). Where each one starts comes from its number, so it is the same for all.
const LEAVES = 16;
const LEAF_PIXELS = [".xx.", "xxxx", "xxx.", ".x.."];
const leafMaterials = ["#8fd16a", "#c9e27a"].map((color) => {
  const cv = Object.assign(document.createElement("canvas"), { width: 4, height: 4 });
  const c = cv.getContext("2d");
  c.fillStyle = color;
  LEAF_PIXELS.forEach((row, y) => [...row].forEach((p, x) => p === "x" && c.fillRect(x, y, 1, 1)));
  const map = new THREE.CanvasTexture(cv);
  map.magFilter = map.minFilter = THREE.NearestFilter;
  map.colorSpace = THREE.SRGBColorSpace;
  // glows a little, like the jumping fish, to stay readable at night
  return new THREE.MeshLambertMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.3, alphaTest: 0.5, side: THREE.DoubleSide });
});
const leafGeometry = new THREE.PlaneGeometry(0.6, 0.6);
const noise = (i, n) => {
  const v = Math.sin(i * 127.1 + n * 311.7) * 43758.5453;
  return v - Math.floor(v); // 0..1, the same for the same (i, n)
};

function createLeaves(scene) {
  const leaves = Array.from({ length: LEAVES }, (_, i) => {
    const m = new THREE.Mesh(leafGeometry, leafMaterials[i % 2]);
    m.visible = false;
    scene.add(m);
    return m;
  });
  return {
    /** u: how far into the rustle (0..1); the tree's trunk at (x, z), the ground at y */
    show(x, y, z, u) {
      leaves.forEach((m, i) => {
        const delay = noise(i, 1) * 0.5;
        const v = (u - delay) / 0.5; // each falls for half the rustle
        m.visible = v > 0 && v < 1;
        if (!m.visible) return;
        const top = y + 2 + noise(i, 2) * 2.6; // from somewhere in the crown
        m.position.set(
          x + (noise(i, 3) - 0.5) * 3.6 + Math.sin(v * Math.PI * 3 + noise(i, 4) * 6) * 0.35, // sways as it falls, out past the crown
          top + (y + 0.05 - top) * v,
          z + 0.6 + noise(i, 5) * 1.8, // on the camera's side of the crown: behind it they would not show
        );
        m.rotation.set(-0.75, 0, v * 6 + noise(i, 6) * 6); // lies back toward the camera, and spins
      });
    },
    hide() {
      for (const m of leaves) m.visible = false;
    },
  };
}

/**
 * @param {object} deps
 * @param {(meta: object) => object} deps.makeSprite createBuddySprite with main.js's helpers
 * @param {import("three").Scene} deps.scene
 * @param {(x: number, z: number) => number} deps.ground the height of the ground in the scene shown
 * @param {(x: number, z: number) => number | null} deps.waterY the town pond's surface
 * @param {(x: number, y: number, z: number, big: boolean) => void} deps.splash
 * @param {() => boolean} deps.frozen the pond is under ice (Christmas): no Magikarp
 */
export function createWildPokemon({ makeSprite, scene, ground, waterY, splash, frozen }) {
  const sprites = new Map(); // made the first time each one shows up
  const leaves = createLeaves(scene);
  let shown = null;
  let planned = { k: null, sighting: null };
  let lastSplash = -1;
  let pinned = null; // development only (src/wild-debug.js): one held in place, whatever the clock says

  const spriteOf = (id) => {
    if (!sprites.has(id)) {
      // feet on the ground in every frame: the hops are this file's arcs, not the ones drawn in the sheets
      const s = makeSprite({ id, base: `/assets/wild/${id}`, anims: LOOKS[id], perFrameFeet: true });
      s.mesh.scale.setScalar(SCALE[id] ?? 1);
      s.setVisible(false);
      scene.add(s.mesh, s.shadow);
      sprites.set(id, s);
    }
    return sprites.get(id);
  };
  const hide = () => {
    shown?.setVisible(false);
    shown = null;
    leaves.hide();
  };
  const place = (s, x, y, z, shadowY = y) => {
    s.mesh.position.set(x, y, z);
    s.feet.set(x, shadowY, z); // depth of the feet (ADR 003): the tree in front of it hides it
    s.shadow.position.set(x, shadowY + 0.05, z);
  };

  return {
    hide,
    /** @param {number} t room time @param {string} sceneId the scene shown @param {number} dt seconds */
    update(t, sceneId, dt) {
      const k = Math.floor(t / WINDOW_MS);
      if (planned.k !== k) planned = { k, sighting: sightingOf(k) };
      const sighting = pinned ? pinnedAt(pinned, t) : planned.sighting;
      const phase = phaseAt(sighting, t);
      if (!phase || sighting.spot.scene !== sceneId || (sighting.species === "magikarp" && frozen())) return void hide();
      const s = spriteOf(sighting.species);
      if (shown !== s) hide(), (shown = s), s.setVisible(true);
      const { x, z } = sighting.spot;
      const { name, u } = phase;

      if (sighting.species === "magikarp") {
        const surface = waterY(x, z);
        if (surface == null) return void hide(); // no water here (the fallback town's pond is smaller)
        const depth = name === "rise" ? 1 - u : name === "sink" ? u : 0;
        s.setPose(name === "splash" ? "hop" : "idle");
        s.setDirection(Math.floor((t - sighting.start) / 2000) % 2 ? 1 : -1, 0); // turns now and then
        place(s, x, surface - depth * SUNK, z, surface);
        s.shadow.visible = false;
        const n = Math.floor((t - sighting.start) / SPLASH_EVERY);
        if (name === "splash" && n !== lastSplash) splash(x, surface, z, n % 3 === 0);
        lastSplash = n;
      } else {
        const side = x < 0 ? 1 : -1; // it comes out on the side of the middle of the scene
        // out beside the crown, not in front of it: the camera looks down, so the treetop is nearer
        // to it than the ground just south of the trunk, and would cover it there
        const width = LOOKS[sighting.species].idle.frameWidth * WORLD_PER_PIXEL * (SCALE[sighting.species] ?? 1);
        const hidden = [x, z - BEHIND],
          out = [x + side * (CROWN + width / 2), z + FRONT];
        if (name === "rustle") {
          // still behind the tree, not drawn at all (half covered, the pixels of both turn into a blur)
          s.setVisible(false);
          leaves.show(x, ground(x, z), z, u);
          return;
        }
        leaves.hide();
        s.setVisible(true);
        let from = hidden,
          to = hidden,
          w = 0,
          lift = 0;
        if (name === "come-out") (to = out), (w = u);
        else if (name === "out") (from = to = out);
        else (from = out), (to = hidden), (w = u);
        const moving = name === "come-out" || name === "go-back";
        const walks = SPECIES.find((sp) => sp.id === sighting.species).walks; // walks there instead of hopping
        const flies = FLIES.has(sighting.species);
        // it hops out (the surprise) and walks back; Snorlax walks both ways, Pidgey flies both ways
        const gait = flies ? "flap" : walks || name === "go-back" ? "walk" : "hop";
        const hover = HOVER[sighting.species];
        if (hover) lift = hover * (name === "come-out" ? u : name === "go-back" ? 1 - u : 1) + Math.sin(t / 500) * 0.15;
        else if (moving && gait !== "walk") lift = 4 * (flies ? FLY : HOP) * u * (1 - u);
        const px = from[0] + (to[0] - from[0]) * w,
          pz = from[1] + (to[1] - from[1]) * w;
        const y = ground(px, pz);
        s.setPose(moving ? gait : (POSES[sighting.species]?.[name] ?? "idle"));
        if (moving && gait !== "hop") s.setDirection(to[0] - from[0], to[1] - from[1]); // faces the way it goes
        else s.setDirection(0, 1); // hops out, and stays, toward the camera
        place(s, px, y + lift, pz, y);
        s.shadow.visible = true;
      }
      s.update(dt);
    },
    /** development only: hold { species, spot, phase } in place ("all" plays the whole scene), or null */
    pin(p, t) {
      pinned = p && { ...p, since: t };
    },
  };
}

// a pinned one as a sighting that starts over and over: the whole scene, or one phase on a loop
function pinnedAt({ species, spot, phase, since }, t) {
  const water = species === "magikarp";
  const all = phasesOf(species);
  const phases = phase === "all" ? all : all.filter(([name]) => name === phase);
  const length = phases.reduce((n, [, ms]) => n + ms, 0) || 1;
  const start = since + Math.floor((t - since) / length) * length;
  return { species, spot: (water ? WATER_SPOTS : SPOTS)[spot] ?? SPOTS[0], phases, start, end: start + length };
}
