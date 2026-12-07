// Pure celestial catalog, sector math, constellation geometry, and discovery persistence
// for the Stargazing Telescope. Zero DOM / three.js imports so Node unit tests verify it directly.

export const SKY_W = 3600;
export const SKY_H = 1600;
export const SECTOR_COLS = 6; // A..F (600px each)
export const SECTOR_ROWS = 4; // 1..4 (400px each)

export const VIEW_SIZE = 360; // crisp internal pixel-art eyepiece buffer
export const ZOOM_LEVELS = [0.5, 1, 1.8, 2.8];
export const ZOOM_LABELS = ["0.5x PANO", "1x WIDE", "2x DEEP", "3x ULTRA"];

export const INITIAL_SKY_POS = { x: 495, y: 595 };

export const STORAGE_KEY = "lofi-telescope-v1";

/**
 * Planets, moons, and deep-sky landmarks rendered in hand-crafted pixel art.
 */
export const SKY_PLANETS = [
  {
    id: "moon",
    category: "planet",
    name: "Luna",
    subtitle: "Earth's Silver Companion",
    x: 410,
    y: 540,
    radius: 26,
    hitRadius: 34,
    lore: "Ancient basalt seas and crisp pixel craters glowing softly above Lofi Town.",
    hint: "Right near where the telescope starts — look slightly upper-left.",
  },
  {
    id: "saturn",
    category: "planet",
    name: "Saturn",
    subtitle: "The Ringed Jewel",
    x: 1080,
    y: 290,
    radius: 20,
    hitRadius: 40,
    lore: "Golden cloud bands wrapped in razor-sharp icy pixel rings.",
    hint: "High in the north-west indigo sky.",
  },
  {
    id: "jupiter",
    category: "planet",
    name: "Jupiter",
    subtitle: "King of the Gas Giants",
    x: 2110,
    y: 580,
    radius: 25,
    hitRadius: 36,
    lore: "Ochre storm belts, the Great Red Spot, and three tiny Galilean moons in slow orbit.",
    hint: "Central-east mid-sky, anchored along the Milky Way dust lane.",
  },
  {
    id: "mars",
    category: "planet",
    name: "Mars",
    subtitle: "The Rusty Wanderer",
    x: 1560,
    y: 950,
    radius: 16,
    hitRadius: 28,
    lore: "Iron-oxide plains crowned by a frosty polar ice cap.",
    hint: "Central-south sky, glowing warm crimson below Orion.",
  },
  {
    id: "neptune",
    category: "planet",
    name: "Neptune",
    subtitle: "Azure Ice Giant",
    x: 2640,
    y: 270,
    radius: 17,
    hitRadius: 28,
    lore: "Supersonic winds across a deep sapphire atmosphere at the edge of the system.",
    hint: "High in the north-east quadrant, shining cool cobalt.",
  },
  {
    id: "emerald-galaxy",
    category: "planet",
    name: "NGC-64 Emerald Spiral",
    subtitle: "Distant Barred Spiral Galaxy",
    x: 2160,
    y: 980,
    radius: 25,
    hitRadius: 36,
    lore: "Billions of stars swirling in emerald and mint stardust millions of light-years away.",
    hint: "A tilted emerald spiral glowing south of Jupiter.",
  },
];

/**
 * Interactive constellations: click/connect their stars to illuminate the full shape.
 */
export const CONSTELLATIONS = [
  {
    id: "crux",
    category: "constellation",
    name: "Cruzeiro do Sul",
    subtitle: "Southern Cross · 5 Stars",
    lore: "A beloved compass of the southern night sky, guiding late-night coders home.",
    hint: "Right beside Luna in your starting view!",
    stars: [
      { x: 585, y: 560, size: 3, color: "#9ee7ff" },
      { x: 580, y: 690, size: 4, color: "#ffffff" },
      { x: 528, y: 614, size: 3, color: "#c9e8ff" },
      { x: 634, y: 620, size: 3, color: "#ffdca8" },
      { x: 604, y: 650, size: 2, color: "#fff1c7" },
    ],
    edges: [[0, 1], [2, 3], [1, 4]],
  },
  {
    id: "orion",
    category: "constellation",
    name: "Orion",
    subtitle: "The Cosmic Hunter · 7 Stars",
    lore: "Amber Betelgeuse and sapphire Rigel flank the unmistakable three-star belt.",
    hint: "Central sky east of the Space Whale, above Mars.",
    stars: [
      { x: 1320, y: 535, size: 4, color: "#ff9b6a" },
      { x: 1435, y: 545, size: 3, color: "#b6e2ff" },
      { x: 1354, y: 616, size: 3, color: "#e8f6ff" },
      { x: 1380, y: 624, size: 3, color: "#ffffff" },
      { x: 1406, y: 632, size: 3, color: "#d6eeff" },
      { x: 1330, y: 718, size: 3, color: "#c2dcff" },
      { x: 1442, y: 710, size: 4, color: "#8fd4ff" },
    ],
    edges: [[0, 1], [0, 2], [1, 4], [2, 3], [3, 4], [2, 5], [4, 6], [5, 6]],
  },
  {
    id: "cassiopeia",
    category: "constellation",
    name: "Cassiopeia",
    subtitle: "The Starry Crown · 5 Stars",
    lore: "A crisp celestial W perched high inside the violet northern dust cloud.",
    hint: "High north above Orion.",
    stars: [
      { x: 1365, y: 205, size: 3, color: "#fff0c2" },
      { x: 1422, y: 275, size: 3, color: "#b8dcff" },
      { x: 1482, y: 232, size: 4, color: "#ffffff" },
      { x: 1538, y: 292, size: 3, color: "#ffd5a8" },
      { x: 1598, y: 215, size: 3, color: "#a8e6ff" },
    ],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4]],
  },
  {
    id: "ursa-minor",
    category: "constellation",
    name: "Ursa Minor",
    subtitle: "The Little Dipper · 7 Stars",
    lore: "Anchored by steadfast Polaris at the tip of its quiet celestial ladle.",
    hint: "High in the far north-eastern sky.",
    stars: [
      { x: 3130, y: 195, size: 4, color: "#fff7cc" },
      { x: 3185, y: 232, size: 2, color: "#cfe6ff" },
      { x: 3230, y: 278, size: 2, color: "#d8ebff" },
      { x: 3268, y: 322, size: 3, color: "#b8dcff" },
      { x: 3330, y: 308, size: 3, color: "#ffffff" },
      { x: 3344, y: 365, size: 3, color: "#ffd8a6" },
      { x: 3278, y: 378, size: 3, color: "#cfe6ff" },
    ],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 3]],
  },
  {
    id: "capybara",
    category: "constellation",
    name: "Capybara Major",
    subtitle: "The Chillest Constellation · 6 Stars",
    lore: "Legend says if you spot this peaceful snout in the stars, your next build passes on the first try.",
    hint: "Western mid-southern sky below Luna, drifting in rose stardust.",
    stars: [
      { x: 225, y: 970, size: 3, color: "#ffe2a8" },
      { x: 275, y: 935, size: 3, color: "#fff3cc" },
      { x: 350, y: 944, size: 4, color: "#ffd899" },
      { x: 400, y: 990, size: 3, color: "#ffcca0" },
      { x: 348, y: 1030, size: 3, color: "#c9e2ff" },
      { x: 264, y: 1024, size: 3, color: "#c9e2ff" },
    ],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0]],
  },
  {
    id: "triforce",
    category: "constellation",
    secret: true,
    name: "Golden Triforce",
    subtitle: "Secret Constellation · Power, Wisdom, Courage",
    lore: "Six faint golden stars linked in sacred geometry, hidden deep in the southern galaxy.",
    hint: "Secret! Six faint golden stars forming triangles in the deep south-central sky.",
    stars: [
      { x: 2140, y: 1295, size: 3, color: "#ffe46b" },
      { x: 2094, y: 1365, size: 3, color: "#ffd859" },
      { x: 2186, y: 1365, size: 3, color: "#ffd859" },
      { x: 2048, y: 1435, size: 3, color: "#ffca47" },
      { x: 2140, y: 1435, size: 3, color: "#ffe46b" },
      { x: 2232, y: 1435, size: 3, color: "#ffca47" },
    ],
    edges: [[0, 1], [0, 2], [1, 2], [1, 3], [1, 4], [3, 4], [2, 4], [2, 5], [4, 5]],
  },
];

/**
 * Hidden cosmic easter eggs, retro videogame nods, optical illusions, humor, and mythical creatures.
 */
export const EASTER_EGGS = [
  // ---- Pop Culture & Channel Tribute ----
  {
    id: "rayquaza",
    category: "easter-egg",
    group: "pop",
    name: "Rayquaza",
    subtitle: "Guardian of the Ozone Layer",
    x: 1670,
    y: 560,
    hitRadius: 34,
    lore: "An emerald sky dragon coiling silently through the high stratosphere, watching over every trainer below.",
    hint: "Emerald scales shimmer in the deep purple rift east of Orion.",
  },
  {
    id: "ganeko-beacon",
    category: "easter-egg",
    group: "pop",
    name: "GANEKO-01 Deep-Space Probe",
    subtitle: "Decoded Signal · @yudiganeko",
    x: 760,
    y: 1030,
    hitRadius: 34,
    lore: "TRANSMISSION DECODED — Yudi Ganeko (@yudiganeko): Ex iFood, Boticario, C6 Bank, Revolut EU · ganeko.dev",
    hint: "A blinking golden satellite beaming cyan radio waves in Sector B3, south-east of Cruzeiro do Sul.",
  },
  {
    id: "tardis",
    category: "easter-egg",
    group: "pop",
    name: "Blue Police Box",
    subtitle: "Bigger on the Inside",
    x: 820,
    y: 240,
    hitRadius: 24,
    lore: "A miniature cobalt telephone box tumbling gently through time and purple stardust.",
    hint: "A blinking cobalt box tumbling west of Saturn.",
  },
  {
    id: "death-star",
    category: "easter-egg",
    group: "pop",
    name: "That's No Moon...",
    subtitle: "Unusual Grey Satellite",
    x: 2580,
    y: 560,
    hitRadius: 24,
    lore: "Camouflaged as a quiet grey moonlet — until you zoom in on that concave superlaser dish.",
    hint: "A suspiciously geometric grey moon east of Jupiter.",
  },
  {
    id: "nyan-cat",
    category: "easter-egg",
    group: "pop",
    name: "Cosmic Pop-Tart Cat",
    subtitle: "Rainbow Anomaly",
    x: 3280,
    y: 990,
    hitRadius: 30,
    lore: "A tiny grey-and-pink pixel feline leaving a razor-thin rainbow trail across the outer rim.",
    hint: "Look in the far eastern stars for a subtle wavy streak of rainbow pixels.",
  },
  {
    id: "astronaut",
    category: "easter-egg",
    group: "pop",
    name: "Lost Astronaut",
    subtitle: "Adrift in Deep Space",
    x: 220,
    y: 260,
    hitRadius: 24,
    lore: "A tiny pixel explorer floating peacefully far from any planet, vibing to lo-fi beats on suit radio.",
    hint: "Far north-west of Luna, floating calmly all alone.",
  },
  {
    id: "ufo",
    category: "easter-egg",
    group: "pop",
    name: "Classic Saucer",
    subtitle: "Unidentified Cozy Object",
    x: 2060,
    y: 240,
    hitRadius: 26,
    lore: "A miniature metallic disc projecting a faint emerald tractor beam onto a bewildered pixel asteroid.",
    hint: "High above Jupiter, a faint emerald beam points at a tiny rock.",
  },
  {
    id: "wormhole",
    category: "easter-egg",
    group: "pop",
    name: "Inverted Wormhole",
    subtitle: "Spacetime Singularity",
    x: 940,
    y: 1340,
    hitRadius: 24,
    lore: "A tiny spinning vortex of inverted cyan and magenta pixels — probably best not to fly straight into it.",
    hint: "Deep southern void below the GANEKO-01 probe, spinning with inverted colors.",
  },

  // ---- Classic & Modern Videogames ----
  {
    id: "space-invader",
    category: "easter-egg",
    group: "games",
    name: "Space Invader",
    subtitle: "Classic 1978 Arcade Signal",
    x: 2310,
    y: 290,
    hitRadius: 24,
    lore: "An iconic 11×8 pixel alien marching silently inside a bright northern star cluster.",
    hint: "Hidden right in the middle of a bright twinkling star cluster north-east of Jupiter.",
  },
  {
    id: "asteroids-ship",
    category: "easter-egg",
    group: "games",
    name: "Asteroids Fighter",
    subtitle: "Vector Arcade Dogfight",
    x: 1120,
    y: 510,
    hitRadius: 26,
    lore: "A crisp white triangular starfighter firing a single bright pixel bolt straight at an incoming meteor.",
    hint: "Between Saturn and Orion, a tiny white triangle shoots at a drifting rock.",
  },
  {
    id: "luma-starbit",
    category: "easter-egg",
    group: "games",
    name: "Luma & Star Bits",
    subtitle: "Super Mario Galaxy",
    x: 1920,
    y: 720,
    hitRadius: 26,
    lore: "A cheerful little Luma peeking out from a glowing violet nebula surrounded by colorful Star Bits.",
    hint: "Look inside the bright nebula glow south-west of Jupiter.",
  },
  {
    id: "kirby-warp",
    category: "easter-egg",
    group: "games",
    name: "Kirby on Warp Star",
    subtitle: "Poyo Across the Cosmos",
    x: 1710,
    y: 250,
    hitRadius: 26,
    lore: "A tiny glowing golden star carrying an unmistakable pink passenger across the upper galaxy.",
    hint: "Zipping across the upper sky east of Cassiopeia.",
  },
  {
    id: "space-core",
    category: "easter-egg",
    group: "games",
    name: "Space Core",
    subtitle: "Aperture Science Personality Sphere",
    x: 2890,
    y: 210,
    hitRadius: 24,
    lore: "\"Spaaaace! Gotta go to space! Look at me, I'm in space!\" — drifting happily past Neptune.",
    hint: "A tiny metallic sphere with one bright yellow eye east of Neptune.",
  },
  {
    id: "outer-wilds",
    category: "easter-egg",
    group: "games",
    name: "Traveler's Campfire & Dark Bramble",
    subtitle: "Outer Wilds · 22 Minutes Left",
    x: 1930,
    y: 1080,
    hitRadius: 30,
    lore: "A lone traveler roasting a marshmallow by a warm campfire on a tiny rock beside tangled glowing Dark Bramble roots.",
    hint: "Warm orange flicker and eerie tangled vines south-west of the Emerald Spiral.",
  },

  // ---- Optical Illusions & Cosmic Camouflage (best seen zoomed out / Full Sky!) ----
  {
    id: "space-whale",
    category: "easter-egg",
    group: "illusions",
    name: "Baleia Espacial",
    subtitle: "Cosmic Stardust Illusion",
    x: 890,
    y: 620,
    hitRadius: 72,
    lore: "A colossal whale sculpted purely from subtle shifts in indigo and cyan stardust — unmistakable when you zoom out!",
    hint: "Zoom out (0.5x or Full Sky [M]) and look east of Cruzeiro do Sul for a giant whale silhouette in the dust.",
  },
  {
    id: "cosmic-hourglass",
    category: "easter-egg",
    group: "illusions",
    name: "Ampulheta Cósmica",
    subtitle: "Sands of Starlight",
    x: 2690,
    y: 1010,
    hitRadius: 60,
    lore: "Two vast triangular nebulas touching tip-to-tip while pixel stars trickle silently downward like cosmic sand.",
    hint: "Zoom out in the south-east sky to see two triangular nebulas pouring starlight sand.",
  },
  {
    id: "all-seeing-eye",
    category: "easter-egg",
    group: "illusions",
    name: "Olho que Tudo Vê",
    subtitle: "Black Hole & Dust Iris",
    x: 2860,
    y: 1340,
    hitRadius: 56,
    lore: "A pitch-black singularity ringed by glowing amber-violet accretion dust that looks just like a giant cosmic eye from afar.",
    hint: "Deep south-east void — step back or open Full Sky [M] to feel it staring back.",
  },
  {
    id: "yggdrasil",
    category: "easter-egg",
    group: "illusions",
    name: "Árvore da Vida (Yggdrasil)",
    subtitle: "Lightning of the Nine Realms",
    x: 2840,
    y: 610,
    hitRadius: 62,
    lore: "Luminous golden-cyan cosmic lightning branching into a sacred World Tree inside an emerald-violet gas cloud.",
    hint: "Look east of the Death Star for glowing tree branches woven from lightning inside a nebula.",
  },

  // ---- Humor & Out-of-Place Objects ----
  {
    id: "russells-teapot",
    category: "easter-egg",
    group: "humor",
    name: "Bule de Chá de Russell",
    subtitle: "Unfalsifiable Celestial Porcelain",
    x: 1835,
    y: 765,
    hitRadius: 24,
    lore: "Bertrand Russell claimed nobody could disprove a tiny teapot orbiting between planets. Turns out it's right here!",
    hint: "Look precisely halfway along the line between Mars and Jupiter.",
  },
  {
    id: "space-car",
    category: "easter-egg",
    group: "humor",
    name: "Carro no Espaço",
    subtitle: "Starman's Red Roadster",
    x: 3430,
    y: 510,
    hitRadius: 24,
    lore: "A tiny cherry-red sports car with a white helmeted driver cruising calmly past the eastern edge of the galaxy.",
    hint: "A tiny red pixel sports car with a white dot on top in the far eastern sky.",
  },
  {
    id: "red-balloon",
    category: "easter-egg",
    group: "humor",
    name: "Balão Perdido",
    subtitle: "Somebody Let Go in 2004",
    x: 3470,
    y: 210,
    hitRadius: 24,
    lore: "A glossy red party balloon with a wavy string that floated way, way past the atmosphere.",
    hint: "Far north-east corner, floating hilariously far from any habitable planet.",
  },
  {
    id: "stop-sign",
    category: "easter-egg",
    group: "humor",
    name: "Placa de \"PARE\"",
    subtitle: "End of the Known Universe",
    x: 240,
    y: 1390,
    hitRadius: 28,
    lore: "A crisp red octagonal STOP sign planted proudly on a lonely grey asteroid at the bottom-left edge of space.",
    hint: "Check the lonely asteroid tucked down in the bottom-left corner of the universe.",
  },
  {
    id: "dead-pixel",
    category: "easter-egg",
    group: "humor",
    name: "Pixel \"Queimado\"",
    subtitle: "Relax, Your Monitor Is Fine!",
    x: 115,
    y: 115,
    hitRadius: 22,
    lore: "One lone blazing neon-green pixel sitting in a pitch-black corner just to make you wipe your screen.",
    hint: "Check the darkest top-left corner of the universe for a suspicious glowing green dot.",
  },

  // ---- Mystical Cosmic Creatures ----
  {
    id: "star-jellyfish",
    category: "easter-egg",
    group: "creatures",
    name: "Água-viva Estelar",
    subtitle: "Bioluminescent Nebula Drifter",
    x: 1090,
    y: 1040,
    hitRadius: 32,
    lore: "A translucent violet-and-cyan cosmic jellyfish trailing delicate 1-pixel glowing tentacles through the stars.",
    hint: "Drifting gently east of the GANEKO-01 probe in cool violet starlight.",
  },
  {
    id: "cosmic-serpent",
    category: "easter-egg",
    group: "creatures",
    name: "Serpente Cósmica",
    subtitle: "River of Sapphire Stars",
    x: 3260,
    y: 640,
    hitRadius: 56,
    lore: "A sinuous line of bright sapphire and golden stars slithering gracefully across the eastern cosmos.",
    hint: "Look across the eastern mid-sky for a winding chain of luminous sapphire stars.",
  },
  {
    id: "great-atuin",
    category: "easter-egg",
    group: "creatures",
    name: "Tartaruga Gigante",
    subtitle: "The Great World-Carrier (Discworld)",
    x: 1490,
    y: 1360,
    hitRadius: 42,
    lore: "An ancient cosmic sea turtle swimming serenely through the void with tiny miniature worlds balanced on its shell.",
    hint: "Deep southern sky below Mars — a giant turtle carrying mini-planets on its back.",
  },
];

export const ALL_CATALOG = [...SKY_PLANETS, ...CONSTELLATIONS, ...EASTER_EGGS];

/** Compute sector label like "A1".."F4" for any sky coordinate. */
export function skySector(x, y) {
  const col = Math.max(0, Math.min(SECTOR_COLS - 1, Math.floor((x / SKY_W) * SECTOR_COLS)));
  const row = Math.max(0, Math.min(SECTOR_ROWS - 1, Math.floor((y / SKY_H) * SECTOR_ROWS)));
  return `${String.fromCharCode(65 + col)}${row + 1}`;
}

/** Clamp camera center smoothly inside the bounded universe so backdrop & hitboxes never desync. */
export function clampCam(x, y, zoom = 1) {
  const half = VIEW_SIZE / (2 * Math.max(0.25, zoom));
  const minX = Math.min(SKY_W / 2, half);
  const maxX = Math.max(SKY_W / 2, SKY_W - half);
  const minY = Math.min(SKY_H / 2, half);
  const maxY = Math.max(SKY_H / 2, SKY_H - half);
  return {
    x: Math.max(minX, Math.min(maxX, x)),
    y: Math.max(minY, Math.min(maxY, y)),
  };
}

/** Center coordinates of any catalog entry (for "Slew to" navigation & sector labeling). */
export function entryCenter(entry) {
  if (entry.stars?.length) {
    let sx = 0;
    let sy = 0;
    for (const s of entry.stars) {
      sx += s.x;
      sy += s.y;
    }
    return { x: sx / entry.stars.length, y: sy / entry.stars.length };
  }
  return { x: entry.x, y: entry.y };
}

/** Convert sky (x, y) into classic astronomical Right Ascension & Declination + Sector strings. */
export function skyToCoords(x, y) {
  const nx = Math.max(0, Math.min(0.9999, x / SKY_W));
  const totalMin = Math.floor(nx * 24 * 60);
  const h = String(Math.floor(totalMin / 60)).padStart(2, "0");
  const m = String(totalMin % 60).padStart(2, "0");
  const dec = Math.round(((SKY_H / 2 - y) / (SKY_H / 2)) * 75);
  const sign = dec >= 0 ? "+" : "-";
  return {
    ra: `${h}h ${m}m`,
    dec: `${sign}${String(Math.abs(dec)).padStart(2, "0")}°`,
    sector: skySector(x, y),
  };
}

/** Compute dynamic position of gently drifting objects at time `t` seconds. */
export function dynamicObjectPos(entry, t = 0) {
  if (entry.id === "nyan-cat") {
    return { x: entry.x + Math.sin(t * 0.16) * 55, y: entry.y + Math.sin(t * 0.8) * 8 };
  }
  if (entry.id === "rayquaza") {
    return { x: entry.x + Math.sin(t * 0.18) * 30, y: entry.y + Math.cos(t * 0.35) * 14 };
  }
  if (entry.id === "kirby-warp") {
    return { x: entry.x + Math.sin(t * 0.25) * 44, y: entry.y + Math.cos(t * 0.5) * 12 };
  }
  if (entry.id === "astronaut" || entry.id === "space-core") {
    return { x: entry.x + Math.sin(t * 0.22) * 10, y: entry.y + Math.cos(t * 0.28) * 8 };
  }
  if (entry.id === "red-balloon" || entry.id === "star-jellyfish") {
    return { x: entry.x + Math.sin(t * 0.45) * 6, y: entry.y + Math.cos(t * 0.6) * 10 };
  }
  if (entry.id === "tardis" || entry.id === "russells-teapot") {
    return { x: entry.x, y: entry.y + Math.sin(t * 0.6) * 5 };
  }
  if (entry.id === "space-car") {
    return { x: entry.x + Math.sin(t * 0.14) * 28, y: entry.y + Math.sin(t * 0.3) * 4 };
  }
  if (entry.id === "great-atuin") {
    return { x: entry.x + Math.sin(t * 0.08) * 18, y: entry.y + Math.cos(t * 0.15) * 5 };
  }
  return { x: entry.x, y: entry.y };
}

/**
 * Find the nearest clickable star of a constellation or planet/easter-egg at sky coordinates.
 */
export function findTargetAt(skyX, skyY, zoom = 1, t = 0) {
  const starTol = 18 / Math.sqrt(Math.max(0.5, zoom));
  for (const c of CONSTELLATIONS) {
    for (let i = 0; i < c.stars.length; i++) {
      const s = c.stars[i];
      const d = Math.hypot(skyX - s.x, skyY - s.y);
      if (d <= starTol) return { kind: "star", entry: c, starIndex: i, x: s.x, y: s.y, dist: d };
    }
  }
  let best = null;
  for (const obj of [...SKY_PLANETS, ...EASTER_EGGS]) {
    const p = dynamicObjectPos(obj, t);
    const d = Math.hypot(skyX - p.x, skyY - p.y);
    const tol = Math.max(18, (obj.hitRadius || 26) / Math.pow(Math.max(0.5, zoom), 0.32));
    if (d <= tol && (!best || d < best.dist)) {
      best = { kind: obj.category, entry: obj, x: p.x, y: p.y, dist: d };
    }
  }
  return best;
}

/** Normalize an undirected edge key between two star indices of a constellation. */
export function edgeKey(a, b) {
  return a < b ? `${a}-${b}` : `${b}-${a}`;
}

/** Persistent store for discovered catalog IDs and shooting-star wishes. */
export function createDiscoveryStore(storage = null) {
  const validIds = new Set(ALL_CATALOG.map((e) => e.id));
  const discovered = new Set();
  let wishes = 0;

  if (storage) {
    try {
      const raw = JSON.parse(storage.getItem(STORAGE_KEY) || "null");
      if (Array.isArray(raw?.discovered)) {
        for (const id of raw.discovered) if (validIds.has(id)) discovered.add(id);
      }
      if (Number.isFinite(raw?.wishes) && raw.wishes > 0) wishes = Math.floor(raw.wishes);
    } catch {
      // ignore corrupted storage
    }
  }

  const save = () => {
    if (!storage) return;
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify({ discovered: [...discovered], wishes }));
    } catch {
      // ignore quota / private-mode errors
    }
  };

  return {
    has: (id) => discovered.has(id),
    list: () => [...discovered],
    count: () => discovered.size,
    total: () => ALL_CATALOG.length,
    wishes: () => wishes,
    discover(id) {
      if (!validIds.has(id) || discovered.has(id)) return false;
      discovered.add(id);
      save();
      return true;
    },
    addWish() {
      wishes += 1;
      save();
      return wishes;
    },
    exportState: () => ({ discovered: [...discovered], wishes }),
    mergeState(remote) {
      let changed = false;
      if (Array.isArray(remote?.discovered)) {
        for (const id of remote.discovered) {
          if (validIds.has(id) && !discovered.has(id)) {
            discovered.add(id);
            changed = true;
          }
        }
      }
      if (Number.isInteger(remote?.wishes) && remote.wishes > wishes) {
        wishes = remote.wishes;
        changed = true;
      }
      if (changed) save();
      return changed;
    },
  };
}
