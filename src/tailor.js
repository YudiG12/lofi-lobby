// The traveling tailor (ADR 024): once a day, at a time the room draws, a tailor comes to the town's
// pond for an hour and trades hats nobody else sells for fish. What is here is shared by the room
// (worker/fishing.js: when, what, who may) and the browser (src/tailor-npc.js: the stall and the panel).
import { SPECIES } from "./fish-species.js";

// Hats only the tailor has: each its own shape, not only a colour. In the game's list of caps they come
// after the 5 everyone can wear (src/main.js CAPS), so cap number FREE_CAPS + i is EXCLUSIVE_CAPS[i].
// tones: light, shade, dark;
// accent: a band, gems or stars. shape: the hat in pixel art at the trainers' size, one letter per pixel
// (l light, s shade, d dark, a accent, k outline, "." nothing), 18 wide (wider than any cap); its last
// row sits on the cap's lowest row, centred on the cap, in every frame, and the cap is gone wherever the
// hat isn't (src/main.js, drawHat).
export const FREE_CAPS = 5;
export const EXCLUSIVE_CAPS = [
  {
    id: "hat-crown", name: "gold crown", swatch: "#f8c848",
    tones: [[248, 200, 72], [208, 152, 40], [136, 96, 32]], accent: [224, 64, 88],
    shape: [
      "..k.....kk.....k..",
      ".kak...kaak...kak.",
      ".klk..kllllk..klk.",
      ".kllkkllllllkkllk.",
      ".kllllllllllllllk.",
      ".klllallaallalllk.",
      ".kllllllllllllllk.",
      "kddddddddddddddddk",
      ".kkkkkkkkkkkkkkkk.",
    ],
  },
  {
    id: "hat-bucket", name: "fisher's bucket hat", swatch: "#48c8c0",
    tones: [[72, 200, 192], [40, 144, 144], [32, 88, 96]], accent: [242, 209, 74],
    shape: [
      "....kkkkkkkkkk....",
      "...kllllllllllk...",
      "...kllllllllssk...",
      "..kllllllllllssk..",
      "..kllllllllllssk..",
      "..kaaaaaaaaaaaak..",
      "..kllllllllllssk..",
      ".kllllllllllllssk.",
      "kllllllllllllllssk",
      "kddddddddddddddddk",
      ".kkkkkkkkkkkkkkkk.",
    ],
  },
  {
    id: "hat-wizard", name: "wizard hat", swatch: "#a878e8",
    tones: [[168, 120, 232], [120, 80, 184], [72, 48, 120]], accent: [255, 230, 120],
    shape: [
      "........kk........",
      "........klk.......",
      ".......kllk.......",
      ".......kllsk......",
      "......klalsk......",
      "......kllllsk.....",
      ".....kllllllk.....",
      ".....kllallssk....",
      "....kllllllssk....",
      "....kllllllllsk...",
      "...kllllalllllsk..",
      "...kllllllllllsk..",
      ".kkllllllllllllkk.",
      "kddddddddddddddddk",
      ".kkkkkkkkkkkkkkkk.",
    ],
  },
  {
    id: "hat-top", name: "top hat", swatch: "#465080",
    tones: [[70, 80, 128], [44, 50, 92], [26, 28, 56]], accent: [200, 64, 72],
    shape: [
      "....kkkkkkkkkk....",
      "....kllllllssk....",
      "....kllllllssk....",
      "....kllllllssk....",
      "....kllllllssk....",
      "....kllllllssk....",
      "....kllllllssk....",
      "....kaaaaaaaak....",
      "....kaaaaaaaak....",
      "....kllllllssk....",
      "kkkkllllllllsskkkk",
      "kllllllllllllllssk",
      "kddddddddddddddddk",
      ".kkkkkkkkkkkkkkkk.",
    ],
  },
  {
    id: "hat-straw", name: "straw hat", swatch: "#f0cf78",
    tones: [[240, 207, 120], [208, 168, 80], [150, 112, 48]], accent: [208, 64, 48],
    shape: [
      "......kkkkkk......",
      ".....kllllllk.....",
      "....kllllllssk....",
      "....kllllllssk....",
      "....kaaaaaaaak....",
      "..kkkllllllssskk..",
      ".kllllllllllllllk.",
      "kllllllllllllllssk",
      "kddddddddddddddddk",
      ".kkkkkkkkkkkkkkkk.",
    ],
  },
];
/** @param {string} item @returns {number} its cap number, or -1 */
export const capOfItem = (item) => {
  const i = EXCLUSIVE_CAPS.findIndex((c) => c.id === item);
  return i < 0 ? -1 : FREE_CAPS + i;
};
/** @param {number} cap @returns {string | null} the item id of an exclusive cap number */
export const itemOfCap = (cap) => EXCLUSIVE_CAPS[cap - FREE_CAPS]?.id ?? null;
export const isExclusiveCap = (cap) => Number.isInteger(cap) && !!itemOfCap(cap);

export const TAILOR_NAME = "Marlin, the traveling tailor";
// where the stall stands in the town: on the grass at the pond's left shore, in front of the corner pine (the newsstand is at the right corner)
export const TAILOR_AT = [-16, 29.6];
export const TAILOR_NEAR = 3.2; // close enough to talk (the room allows a little more, for lag)
export const TAILOR_MS = 60 * 60_000; // how long the visit lasts
// Brasília time (UTC-3, no daylight saving): a "day" starts at its midnight, the visit starts between these hours
const BRT_MS = 3 * 3600_000;
const DAY_MS = 24 * 3600_000;
export const TAILOR_FROM_H = 9;
export const TAILOR_TO_H = 22;

/** @param {number} now ms @returns {number} the day number (Brasília) */
export const dayOf = (now) => Math.floor((now - BRT_MS) / DAY_MS);

const tierSpecies = (tier) => SPECIES.filter((s) => s.rarity === tier);
const pick = (list, rand) => list[Math.min(list.length - 1, Math.floor(Number(rand()) * list.length) || 0)];
// what each of the day's three offers asks for, easy to hard: [tier, how many] per fish
const RECIPES = [
  [["common", 3], ["uncommon", 2]],
  [["rare", 1], ["uncommon", 2]],
  [[null, 1], ["rare", 1]], // null: epic or, one day in four, legendary
];

/**
 * The day's visit: when it starts (a whole minute between TAILOR_FROM_H and TAILOR_TO_H) and three
 * offers, each an exclusive hat for some fish. Drawn once a day by the room and kept.
 * @param {number} day dayOf(now)
 * @param {() => number} [rand]
 * @returns {{day: number, at: number, until: number, offers: {item: string, wants: {s: string, n: number}[]}[]}}
 */
export function planVisit(day, rand = Math.random) {
  const span = (TAILOR_TO_H - TAILOR_FROM_H) * 60;
  const at = day * DAY_MS + BRT_MS + (TAILOR_FROM_H * 60 + Math.floor(Number(rand()) * span)) * 60_000;
  return { day, at, until: at + TAILOR_MS, offers: drawOffers(rand) };
}

/** Three different hats and what each costs. @param {() => number} [rand] */
export function drawOffers(rand = Math.random) {
  const caps = [...EXCLUSIVE_CAPS];
  for (let i = caps.length - 1; i > 0; i--) {
    const j = Math.floor(Number(rand()) * (i + 1)) || 0;
    [caps[i], caps[j]] = [caps[j], caps[i]];
  }
  return RECIPES.map((recipe, i) => {
    const wants = [];
    for (const [tier, n] of recipe) {
      const t = tier ?? (Number(rand()) < 0.25 ? "legendary" : "epic");
      let s = pick(tierSpecies(t), rand).id;
      // two of one species in an offer: one line of both
      const same = wants.find((w) => w.s === s);
      if (same) same.n += n;
      else wants.push({ s, n });
    }
    return { item: caps[i].id, wants };
  });
}

/** @param {{at: number, until: number} | null} visit @param {number} now @returns {boolean} the tailor is in the town now */
export const tailorHere = (visit, now) => !!visit && now >= visit.at && now < visit.until;
