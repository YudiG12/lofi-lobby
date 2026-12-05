// The lake whale, on the room's side: whether a catch may call it, and the one event a scene can have at a time.
import { cellAt } from "../src/lake-layout.js";
import { HOME } from "../src/scenes.js";
import { TOWN_GRID, pondPlan } from "../src/town-pond.js";

export const LAKE_WHALE_CHANCE = 0.2;
export const LAKE_WHALE_LINE_MS = 55_000; // how long a line has to be out: the shortest focus is a minute
export const LAKE_WHALE_PRE_JUMP_MS = 3000;
export const LAKE_WHALE_LIFETIME_MS = 10000;
// The town pond's tiles (src/town-pond.js), and how far a bobber can be from who cast it: a cast reaches
// 5.9, and the line comes in on its own past that.
const POND = pondPlan(TOWN_GRID);
const REACH = 9;

/** Whether a bobber at `spot` ([x, z]) is on the scene's water and near its player. */
export function whaleCanHear(room, spot, player) {
  if (!Array.isArray(spot) || spot.length !== 2 || !spot.every(Number.isFinite)) return false;
  const [x, z] = spot;
  if (!(Math.hypot(x - player.x, z - player.z) <= REACH)) return false;
  if (room === HOME) return POND.wet(x, z);
  return room === "lago" && cellAt(x, z) === "~";
}

/** Call from the Room's serialized work queue, so that only one event is on in a scene. */
export async function tryStartLakeWhale({ storage, playerId, catchSpot, room, now = Date.now(), random = Math.random, broadcast }) {
  if (random() >= LAKE_WHALE_CHANCE) return null;
  const key = "whale:" + room;
  const active = await storage.get(key);
  if (active?.until > now) return null;
  const event = {
    playerId,
    a: { x: catchSpot[0], z: catchSpot[1] },
    at: now,
    jumpAt: now + LAKE_WHALE_PRE_JUMP_MS,
    until: now + LAKE_WHALE_LIFETIME_MS,
  };
  await storage.put(key, event);
  broadcast({ t: "whale", ...event });
  return event;
}

/** Forgets the events that are over. */
export async function sweepLakeWhales(storage, rooms, now = Date.now()) {
  for (const room of rooms) {
    const whale = await storage.get("whale:" + room);
    if (whale && !(whale.until > now)) await storage.delete("whale:" + room);
  }
}
