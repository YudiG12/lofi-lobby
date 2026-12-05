// The farm's rules: plant a bed, water it, wait, harvest. Pure (no three.js, no storage): the room
// decides with them (worker/farm.js) and every browser draws with them, so nothing has to tick on the
// server. A plot only keeps when things happened; what it looks like now comes from the clock.

const MIN = 60_000;
export const CROPS = {
  carrot: { name: "carrot", emoji: "🥕", growMs: 5 * MIN },
  strawberry: { name: "strawberry", emoji: "🍓", growMs: 15 * MIN },
  sunflower: { name: "sunflower", emoji: "🌻", growMs: 25 * MIN }, // a focus session
};
export const CROP_IDS = Object.keys(CROPS);

export const DRY_MS = 10 * MIN; // seeds nobody watered dry out, and the bed is free again
export const KEEP_MS = 6 * 60 * MIN; // a ripe crop nobody picked withers after this long
export const PER_OWNER = 1; // beds one character holds at a time
export const PER_IP = 3; // and one address (a browser can make itself a new key; a house can share an IP)

export const isCrop = (c) => typeof c === "string" && Object.hasOwn(CROPS, c); // hasOwn alone would take ["carrot"]

/**
 * What a bed is now. A plot is { crop, at, watered } (watered: 0 until someone waters it).
 * @returns {"empty" | "dry" | "sprout" | "growing" | "ripe"}
 */
export function stageOf(plot, now) {
  if (!plot || !isCrop(plot.crop)) return "empty";
  if (!plot.watered) return now - plot.at < DRY_MS ? "dry" : "empty";
  const age = now - plot.watered,
    { growMs } = CROPS[plot.crop];
  if (age >= growMs + KEEP_MS) return "empty";
  if (age >= growMs) return "ripe";
  return age < growMs / 3 ? "sprout" : "growing";
}

// time until it is ripe (0 once it is, or before it is watered)
export const msLeft = (plot, now) => (plot?.watered && isCrop(plot.crop) ? Math.max(0, plot.watered + CROPS[plot.crop].growMs - now) : 0);

// "2 min", "40 s"
export const timeText = (ms) => (ms > 60_000 ? `${Math.ceil(ms / 60_000)} min` : `${Math.max(1, Math.ceil(ms / 1000))} s`);

/**
 * One step on the beds. `who` is { owner, ip, name }. Returns { plots } (a new list) or { error }.
 * Planting needs an empty bed and a free hand; anyone may water (helping a neighbour is welcome);
 * only the one who planted harvests.
 */
export function act(plots, { action, plot, crop }, who, now) {
  if (!Number.isInteger(plot) || plot < 0 || plot >= plots.length) return { error: "no such bed" };
  const bed = plots[plot],
    stage = stageOf(bed, now);
  const put = (value) => ({ plots: plots.map((p, i) => (i === plot ? value : p)) });
  if (action === "plant") {
    if (!isCrop(crop)) return { error: "no such seed" };
    if (stage !== "empty") return { error: "someone planted here first" };
    const held = plots.filter((p) => stageOf(p, now) !== "empty");
    if (held.filter((p) => p.owner === who.owner).length >= PER_OWNER) return { error: "you already have a bed: harvest it first" };
    if (held.filter((p) => p.ip === who.ip).length >= PER_IP) return { error: "too many beds from your connection" };
    return put({ crop, at: now, watered: 0, owner: who.owner, ip: who.ip, name: who.name });
  }
  if (action === "water") {
    if (stage !== "dry") return { error: "it doesn't need water" };
    return put({ ...bed, watered: now });
  }
  if (action === "harvest") {
    if (stage !== "ripe") return { error: "it isn't ripe yet" };
    if (bed.owner !== who.owner) return { error: `that one is ${bed.name}'s` };
    return put(null);
  }
  return { error: "unknown action" };
}

// a bed as one browser sees it: never the owner or the address, only whether it is theirs
export const publicPlot = (plot, owner, now) =>
  stageOf(plot, now) === "empty" ? null : { crop: plot.crop, at: plot.at, watered: plot.watered, name: plot.name, mine: !!owner && plot.owner === owner };
