export const FISH_W = 24;
export const FISH_H = 12;
export const OUTLINE = "#1b1b24";

// How rare a fish is. A tier can only bite once the line has been out `from` minutes; the longer it
// was out, the more the odds lean toward the rare tiers (TIER_ODDS).
export const RARITIES = [
  { id: "common", name: "common", color: "#c9ccd6", from: 0 },
  { id: "uncommon", name: "uncommon", color: "#7fd47a", from: 10 },
  { id: "rare", name: "rare", color: "#6aa8ff", from: 25 },
  { id: "epic", name: "epic", color: "#c58bff", from: 50 },
  { id: "legendary", name: "legendary", color: "#ffc95a", from: 90 },
];
export const rarityOf = (id) => RARITIES.find((r) => r.id === id) || RARITIES[0];
// share of each tier by minutes out (the first row whose `min` is reached, from the bottom)
const TIER_ODDS = [
  { min: 0, odds: { common: 1 } },
  { min: 10, odds: { common: 0.65, uncommon: 0.35 } },
  { min: 25, odds: { common: 0.4, uncommon: 0.35, rare: 0.25 } },
  { min: 50, odds: { common: 0.25, uncommon: 0.3, rare: 0.3, epic: 0.15 } },
  { min: 90, odds: { common: 0.15, uncommon: 0.25, rare: 0.3, epic: 0.2, legendary: 0.1 } },
];
/** The fewest minutes a line must be out for anything to bite. */
export const CATCH_MIN = 1;

// code: the start of each fish's key (KOI-4F7Q-9XKD); size: length in cm (the boot: its shoe size)
export const SPECIES = [
  { id: "perch", name: "pond perch", label: "a pond perch", hint: "", rarity: "common", code: "PRC", size: [12, 30] },
  { id: "minnow", name: "silver minnow", label: "a silver minnow", hint: "", rarity: "common", code: "MNW", size: [4, 9] },
  { id: "sunfish", name: "sunfish", label: "a sunfish", hint: "by day", rarity: "common", code: "SUN", size: [10, 22] },
  { id: "boot", name: "old boot", label: "an old boot", hint: "", rarity: "common", code: "BOT", size: [36, 46], unit: "size" },
  { id: "bass", name: "striped bass", label: "a striped bass", hint: "", rarity: "uncommon", code: "BAS", size: [20, 50] },
  { id: "moonfish", name: "moonfish", label: "a moonfish", hint: "at night", rarity: "uncommon", code: "MON", size: [15, 35] },
  { id: "raincat", name: "rain catfish", label: "a rain catfish", hint: "in the rain", rarity: "uncommon", code: "RCT", size: [25, 60] },
  { id: "trout", name: "lake trout", label: "a lake trout", hint: "at the Lago", rarity: "uncommon", code: "TRT", size: [25, 55] },
  { id: "koi", name: "golden koi", label: "a golden koi", hint: "", rarity: "rare", code: "KOI", size: [30, 70] },
  { id: "pike", name: "river pike", label: "a river pike", hint: "", rarity: "rare", code: "PIK", size: [45, 110] },
  { id: "ghostfish", name: "ghost carp", label: "a ghost carp", hint: "at night", rarity: "epic", code: "GST", size: [40, 80] },
  { id: "sturgeon", name: "old sturgeon", label: "an old sturgeon", hint: "", rarity: "epic", code: "STG", size: [90, 200] },
  { id: "aurora", name: "aurora koi", label: "an aurora koi", hint: "", rarity: "legendary", code: "AUR", size: [60, 120] },
];

const BY_ID = new Map(SPECIES.map((s) => [s.id, s]));

/** @param {string} id @returns {typeof SPECIES[number]} */
export const speciesById = (id) => BY_ID.get(id) || SPECIES[0];
/** @param {string} id @returns {boolean} */
export const isSpecies = (id) => BY_ID.has(id);

// how often a species bites inside its tier (0: not here, not now)
function weightFor(id, { night, raining, scene }) {
  switch (id) {
    case "sunfish":
      return night ? 0 : 4;
    case "moonfish":
    case "ghostfish":
      return night ? 4 : 0;
    case "raincat":
      return raining ? 5 : 0;
    case "trout":
      return scene === "lago" ? 5 : 0;
    case "boot":
      return 1;
    case "minnow":
      return 4;
    default:
      return 5;
  }
}

/** @param {number} minutes @returns {Record<string, number>} each tier's share at that many minutes out */
export function tierOdds(minutes) {
  const m = Number(minutes) || 0;
  let row = TIER_ODDS[0];
  for (const r of TIER_ODDS) if (m >= r.min) row = r;
  return row.odds;
}

/**
 * Species that can bite in the given context, with their relative weights: each tier's share
 * (tierOdds) split among its species that bite here and now. A tier with none of its species here
 * gives its share to the tier below it.
 * @param {{minutes?: number, night?: boolean, raining?: boolean, scene?: string}} [ctx]
 * @returns {{species: typeof SPECIES[number], weight: number}[]}
 */
export function eligibleSpecies(ctx = {}) {
  const norm = { minutes: Number(ctx.minutes) || 0, night: ctx.night ?? true, raining: !!ctx.raining, scene: ctx.scene || "lobby" };
  if (norm.minutes < CATCH_MIN) return [];
  const odds = tierOdds(norm.minutes);
  const pool = [];
  let carried = 0;
  for (let i = RARITIES.length - 1; i >= 0; i--) {
    const tier = RARITIES[i].id;
    const share = (odds[tier] || 0) + carried;
    const here = SPECIES.filter((s) => s.rarity === tier).map((species) => ({ species, w: weightFor(species.id, norm) })).filter((e) => e.w > 0);
    const total = here.reduce((sum, e) => sum + e.w, 0);
    if (!share) continue;
    if (!total) {
      carried = share;
      continue;
    }
    carried = 0;
    for (const e of here) pool.push({ species: e.species, weight: (share * e.w) / total });
  }
  const order = (e) => SPECIES.indexOf(e.species);
  return pool.sort((a, b) => order(a) - order(b));
}

/**
 * Picks a catch weighted by how long the line was out, time of day, weather and scene.
 * @param {{minutes?: number, night?: boolean, raining?: boolean, scene?: string}} [ctx]
 * @param {() => number} [rand]
 * @returns {typeof SPECIES[number]}
 */
export function pickCatch(ctx = {}, rand = Math.random) {
  const pool = eligibleSpecies({ minutes: CATCH_MIN, ...ctx });
  if (!pool.length) return SPECIES[0];
  const total = pool.reduce((sum, e) => sum + e.weight, 0);
  const raw = Number(rand());
  const r = Number.isFinite(raw) ? Math.min(Math.max(raw, 0), 1 - 1e-12) : 0;
  let roll = r * total;
  for (const entry of pool) {
    roll -= entry.weight;
    if (roll < 0) return entry.species;
  }
  return pool[pool.length - 1].species;
}

/** @param {typeof SPECIES[number]} species @param {() => number} [rand] @returns {number} a length (cm) or shoe size in its range */
export function rollSize(species, rand = Math.random) {
  const [lo, hi] = species.size;
  return Math.round(lo + (hi - lo) * Math.min(Math.max(Number(rand()) || 0, 0), 1));
}
/** @param {{species: string, size: number}} fish @returns {string} "32 cm", "size 42" */
export function sizeText(fish) {
  const s = speciesById(fish.species);
  return s.unit === "size" ? `size ${fish.size}` : `${fish.size} cm`;
}

// a fish's key: its species' code and 8 characters (Crockford's base 32: no I, L, O or U to misread)
const KEY_CHARS = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
export const FISH_KEY = /^[A-Z]{3}-[0-9A-HJKMNP-TV-Z]{4}-[0-9A-HJKMNP-TV-Z]{4}$/;
/** @param {typeof SPECIES[number]} species @param {Uint8Array} bytes 8 random bytes @returns {string} */
export function fishKey(species, bytes) {
  const c = [...bytes].slice(0, 8).map((b) => KEY_CHARS[b & 31]).join("");
  return `${species.code}-${c.slice(0, 4)}-${c.slice(4, 8)}`;
}

function blankGrid() {
  return Array.from({ length: FISH_H }, () => Array(FISH_W).fill(null));
}

function addOutline(g) {
  const out = blankGrid();
  for (let y = 0; y < FISH_H; y++) {
    for (let x = 0; x < FISH_W; x++) {
      if (g[y][x]) out[y][x] = g[y][x];
      else if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => g[y + b]?.[x + a])) out[y][x] = OUTLINE;
    }
  }
  return out;
}

function paintRows(rows, palette) {
  const g = blankGrid();
  const top = Math.floor((FISH_H - rows.length) / 2);
  const left = Math.floor((FISH_W - rows[0].length) / 2);
  rows.forEach((row, y) => {
    [...row].forEach((ch, x) => {
      if (palette[ch]) g[top + y][left + x] = palette[ch];
    });
  });
  return g;
}

function drawPerch() {
  const C = { back: "#55666f", side: "#8496a2", belly: "#c9d2d8", bars: "#46525c", fin: "#9a5a5a" };
  const g = blankGrid();
  const set = (x, y, col) => x >= 0 && x < FISH_W && y >= 0 && y < FISH_H && (g[y][x] = col);
  const x0 = 2,
    len = 15,
    h = 8,
    cy = (FISH_H - 1) / 2;
  const half = (x) => (h / 2) * Math.sqrt(Math.max(0, 1 - (((x - x0) / (len - 1) - 0.42) / 0.6) ** 2));
  for (let x = x0; x < x0 + len; x++) {
    for (let y = 0; y < FISH_H; y++) {
      const d = (y - cy) / Math.max(half(x), 0.5);
      if (Math.abs(y - cy) > half(x)) continue;
      const bar = d < 0.45 && x - x0 > 3 && x - x0 < 13 && (x - x0) % 4 === 2;
      set(x, y, bar ? C.bars : d < -0.35 ? C.back : d > 0.4 ? C.belly : C.side);
    }
  }
  const xt = x0 + len - 1;
  for (let i = 1; i <= 5; i++) {
    const spread = 1 + i * 0.85;
    for (let y = 0; y < FISH_H; y++) {
      const d = Math.abs(y - cy);
      if (d <= spread && !(i > 3 && d < spread - 2)) set(xt + i, y, C.fin);
    }
  }
  for (let x = x0 + 5; x <= x0 + 9; x++) set(x, Math.ceil(cy - half(x)) - 1, C.fin);
  set(x0 + 2, Math.round(cy - 1), OUTLINE);
  set(x0, Math.round(cy + 1), OUTLINE);
  return g;
}

const ART = {
  // Striped bass: olive-gold with one dark stripe from the eye to the tail
  bass: () =>
    paintRows(
      [
        ".........fff..........",
        ".....ddddgggdd........",
        "...ddgggggggggdd...tt.",
        ".ddkgggggggggggd..ttt.",
        "kgggxxxxxxxxxxxxdtttt.",
        ".llggggggggggggd..ttt.",
        "...llllllfffdd.....tt.",
        "........ff............",
      ],
      {
        d: "#3d5a2a",
        g: "#8aa83f",
        x: "#2e3b22",
        l: "#e3e6b0",
        f: "#6b8a34",
        t: "#7f9a45",
        k: OUTLINE,
      },
    ),

  // Silver minnow: a small slim fish with a shiny stripe down its side
  minnow: () =>
    paintRows(
      [
        "......ff......",
        "...dddddddd.tt",
        ".ddksssssssdtt",
        "dsssbbbbbbssst",
        ".lllllllllldtt",
        "...llllll...tt",
      ],
      {
        d: "#6f7f8c",
        s: "#b8c4cc",
        b: "#eef4f8",
        l: "#dfe6ea",
        f: "#8fa0ab",
        t: "#9aabb6",
        k: OUTLINE,
      },
    ),

  // River pike: long and green with pale spots, a pointed snout and its fins far back
  pike: () =>
    paintRows(
      [
        "............ff........",
        "......dddddddddd....tt",
        "..ddddgggpgggpggdd.ttt",
        "kdgkgggggggpgggggdtttt",
        "..llllggpggggggggd.ttt",
        "......llllllllfff...tt",
        "...............f......",
      ],
      {
        d: "#2f5a35",
        g: "#5f8f4e",
        p: "#c9d98a",
        l: "#d8e2b0",
        f: "#6f8a3e",
        t: "#7a9a4a",
        k: OUTLINE,
      },
    ),

  // Ghost carp: a pale, almost see-through carp with lilac edges
  ghostfish: () =>
    paintRows(
      [
        "........fff...........",
        "....ppphhhhpp.........",
        "..pphhhhhhhhhhp....tt.",
        ".phkhhhhhhhhhhhp..ttt.",
        ".phhhhhhhhhhhhhhptttt.",
        ".llhhhhhhhhhhhhp..ttt.",
        "..lllhhhhhhhhfp....tt.",
        "....llllffff..........",
      ],
      {
        h: "#eef0ff",
        p: "#b9b6e6",
        l: "#ffffff",
        f: "#cfc9f2",
        t: "#dcd6ff",
        k: "#6b5fb5",
      },
    ),

  // Old sturgeon: long and armoured, with a row of bony plates and whiskers under its snout
  sturgeon: () =>
    paintRows(
      [
        "...........ff.........",
        ".....dddxdddxdddd...tt",
        "..ddssssssssssssdd.ttt",
        "kdsksxsssxsssxssssdttt",
        "w.lllsssssssssssssdttt",
        "....llllllllllff...ttt",
        "w...........f......tt.",
      ],
      {
        d: "#4a4640",
        s: "#7d766b",
        x: "#d8cfb8",
        l: "#c7bfae",
        f: "#5f584e",
        t: "#6b6459",
        w: "#a89f8c",
        k: OUTLINE,
      },
    ),

  // Aurora koi: a koi in every colour of the northern lights, gold at the fins
  aurora: () =>
    paintRows(
      [
        ".......fff............",
        "....aabbccddee........",
        "..aabbccddeeaab.....tt",
        ".akbbccddeeaabbcc..ttt",
        ".abbccddeeaabbccdtttt.",
        ".llccddeeaabbccdd..ttt",
        "..llddeeaabbccdd....tt",
        "....lllaabbfff........",
        "........fff...........",
      ],
      {
        a: "#8b6cf0",
        b: "#5fc6e8",
        c: "#6fe0b0",
        d: "#f2e86b",
        e: "#f59ac8",
        l: "#fff4d6",
        f: "#ffc95a",
        t: "#ffd98a",
        k: OUTLINE,
      },
    ),

  // Golden koi: plump orange-gold body with white & red patches and a flowing forked tail
  koi: () =>
    paintRows(
      [
        ".......fff............",
        "....ooowwwrroo........",
        "..ooorrwwwooooor....tt",
        ".ookooooooooooooor.ttt",
        ".koooooooooowwwoootttt",
        ".bboooooowwwwwwooo.ttt",
        "..bboowwwwwwwoooor..tt",
        "....bbboooofff........",
        "........fff...........",
      ],
      {
        o: "#f3a833",
        b: "#f7e4b4",
        r: "#e24a33",
        w: "#faf6ee",
        f: "#d97c1c",
        t: "#f5c26b",
        k: OUTLINE,
      },
    ),

  // Moonfish: tall disc-like silver-blue silhouette with sweeping crescent fins
  moonfish: () =>
    paintRows(
      [
        ".........ffff.........",
        ".......ddmmmfff.......",
        ".....ddmmhmmmmdd......",
        "...ddmmhmmmmmmmmd..tt.",
        "..dmkmhhmmmmmmmmd.ttt.",
        "..dmmmmmmmmmmmmmdtttt.",
        "..dmmmmmmmmmmmmmd.ttt.",
        "...llmmmmmmmmmmll..tt.",
        ".....llmmffffll.......",
        ".......ffffff.........",
      ],
      {
        d: "#5a7cb8",
        m: "#a9c8f5",
        h: "#ffffff",
        l: "#dcebff",
        f: "#7fa7e0",
        t: "#b9d7ff",
        k: OUTLINE,
      },
    ),

  // Sunfish: round warm honey-gold body with coral fins and a blue gill spot
  sunfish: () =>
    paintRows(
      [
        "......fffff...........",
        "....ddgggggdd.........",
        "..ddgggggggggdd....tt.",
        ".dggkggggbgggggd..ttt.",
        ".kgggggggbgggggd.tttt.",
        ".llggggggggggggd..ttt.",
        "..llggggggggffdd...tt.",
        "....llllffff..........",
        ".......ffff...........",
      ],
      {
        d: "#d88a22",
        g: "#f7c948",
        l: "#ffeaa0",
        f: "#e86f48",
        t: "#f28c5c",
        b: "#3d85c6",
        k: OUTLINE,
      },
    ),

  // Rain catfish: long slate-green body with front whiskers and pale speckles
  raincat: () =>
    paintRows(
      [
        ".......dddd...........",
        "...ddddsspsssddd......",
        ".wddsksspsssssssdd.tt.",
        "w.ddsssssssspssssdttt.",
        ".kssssssssssssssstttt.",
        "w.llsssssssssssd..ttt.",
        "...llllffffffd.....tt.",
        "........fff...........",
      ],
      {
        d: "#364a4d",
        s: "#526b6d",
        l: "#9ab0ad",
        p: "#7a9696",
        f: "#45585a",
        t: "#607c7e",
        w: "#b8c7c4",
        k: OUTLINE,
      },
    ),

  // Lake trout: sleek olive body with a rose lateral stripe and dark speckles
  trout: () =>
    paintRows(
      [
        "........fff...........",
        "....ddppdddppd........",
        "..ddsspsssspsssd...tt.",
        ".dskrrrrrrrrrrrrd.ttt.",
        ".kssrrrrrrrrrrrrdtttt.",
        "..llsssssssssssd..ttt.",
        "....llllllffff.....tt.",
        "..........ff..........",
      ],
      {
        d: "#5a6d49",
        s: "#98ab8a",
        r: "#d97b82",
        l: "#dce2d5",
        p: "#3a4632",
        f: "#6e7f5a",
        t: "#85966f",
        k: OUTLINE,
      },
    ),

  // Old boot: leather boot facing left with cuff and thick treaded sole
  boot: () =>
    paintRows(
      [
        ".........cccccc.......",
        ".........bllllb.......",
        "........dbbbbbd.......",
        "........dbbhbbd.......",
        "......ddbbbbbbd.......",
        "..ddhhbbbbbbbbd.......",
        ".dhhbbbbbbbbbbd.......",
        ".dbbbbbbbbbbbbd.......",
        ".ssssssssssssss.......",
        ".s.ss.ss.ss.ss........",
      ],
      {
        c: "#9a6a42",
        l: "#b58458",
        b: "#7d4e2d",
        h: "#a86e44",
        d: "#59351c",
        s: "#332825",
      },
    ),
};

/**
 * Generates a 24x12 pixel-art grid for a species (with 4-neighbor dark outline).
 * @param {string} id
 * @returns {(string | null)[][]}
 */
export function fishGrid(id) {
  const raw = id && ART[id] ? ART[id]() : drawPerch();
  return addOutline(raw);
}
