// How far a player can really have walked: the room checks every position against this, so a tab
// can't put its trainer anywhere (a "pos" from far away, or a saved spot edited in localStorage).
// No three.js here: the worker and the tests import it.
import { SCENES } from "./scenes.js";
import { CABIN_INTERIOR } from "./lake-cabin-layout.js";
import { lakeLayout } from "./lake-layout.js";

// Walking is 9 units/s and running 1.5x that, 13.5 (SPEED in src/main.js). The room allows a bit
// more, for the browser's frames and the network's timing.
export const MAX_SPEED = 16;
// A distance budget that refills at MAX_SPEED and that each move spends: positions held back by a slow
// network and arriving together still fit (~1.8s of running), and standing still saves up no more than this.
export const MOVE_BUDGET = 24;
// One position never goes far from the last: the tab sends one every 66 ms at most and a frame counts
// 0.1 s at most (src/main.js), so a step is ~1.8 units at most. Positions a slow network held back still
// come one small step each; a jump in one message (made by hand) never fits, whatever the budget.
export const MAX_STEP = 3;
// Sitting down or getting off a bench, a chair or a sofa moves you a few units at once (SIT_RANGE,
// the stand-up search in src/main.js): the next position after a seat change may go this far
export const SEAT_STEP = 8;
// after a move refused, the tab's positions already on the way are dropped quietly for this long (no "goto" storm)
export const GOTO_QUIET_MS = 1500;
// Getting off a ride puts you on free ground beside it, up to ~25 units from where you got on (the roller
// coaster's exit, the far side of the carousel): standing up allows one step and tops the budget up to
// this, at most once every STAND_EVERY_MS so sitting and standing over and over doesn't carry you anywhere.
export const STAND_REACH = 30;
export const STAND_EVERY_MS = 10_000;
// a scene's spawn (the respawn button) and the spots where its portals and doors put you are always fine
export const NEAR_SPAWN = 1.5;
export const NEAR_ARRIVAL = 3; // the tab nudges a saved spot onto free ground (checkSavedPosition)
// Coming back (a reload, a dropped connection): near where the room last saw this browser in that scene.
// The tab saves its spot every second, and may have walked on a little while the connection was down.
export const RETURN_SLACK = 20;
export const RETURN_MAX_MS = 3000;
// how often the room writes down where a moving player is (and on leaving): a deploy drops every
// socket without a close, and the next hello is checked against this
export const PLACE_SAVE_MS = 3000;
export const PLACE_KEEP_MS = 30 * 24 * 3600_000; // a spot older than this is forgotten (the daily archive)

const near = (a, x, z, r) => Math.hypot(a.x - x, a.z - z) <= r;

// The spots a hello may start from in each scene: its spawn, the arrivals of the portals that lead
// there, and the lake cabin's door (E in src/main.js: "enter-cabin" / "exit-cabin")
const CABIN_DOOR = lakeLayout().cabin.door;
const DOOR_ARRIVALS = { cabana: [CABIN_INTERIOR.entry], lago: [{ x: CABIN_DOOR.x, z: CABIN_DOOR.z + 0.6 }] };
export const ARRIVALS = Object.fromEntries(
  Object.keys(SCENES).map((id) => [
    id,
    [
      ...Object.values(SCENES).flatMap((s) => s.portals.filter((p) => p.to === id).map((p) => p.arrive)),
      ...(DOOR_ARRIVALS[id] || []),
    ],
  ]),
);

// the budget a player has at `now`: what was left at their last position, refilled since, capped
// (a top-up past the cap, for getting off a ride, stays until it is spent)
export function budgetAt(p, now) {
  const since = Math.max(0, now - (p.posAt ?? 0));
  const left = Math.max(0, p.budget ?? 0);
  return left >= MOVE_BUDGET ? left : Math.min(MOVE_BUDGET, left + (MAX_SPEED * since) / 1000);
}

// A "pos" to (x, z) from the player's last accepted position: { ok, budget } (the budget left either way).
// One step at most MAX_STEP (or p.stepRoom, the one step a seat change allows), and within the budget.
// The scene's spawn is always fine: the respawn button takes you there from anywhere.
export function checkMove(p, scene, x, z, now) {
  const budget = budgetAt(p, now);
  if (SCENES[scene] && near(SCENES[scene].spawn, x, z, NEAR_SPAWN)) return { ok: true, budget };
  const d = Math.hypot(x - p.x, z - p.z);
  return d <= budget && d <= Math.max(MAX_STEP, p.stepRoom ?? 0) ? { ok: true, budget: budget - d } : { ok: false, budget };
}

// Whether a hello may put the player at (x, z) in that scene: the spawn, a portal's or door's
// arrival, or near `last` ({ room, x, z, at }: where the room last saw this browser), by the time since.
export function arrivalOk(scene, x, z, last, now) {
  if (!SCENES[scene]) return false;
  if (near(SCENES[scene].spawn, x, z, NEAR_SPAWN)) return true;
  if (ARRIVALS[scene].some((a) => near(a, x, z, NEAR_ARRIVAL))) return true;
  if (!last || last.room !== scene || !Number.isFinite(last.x) || !Number.isFinite(last.z)) return false;
  const since = now - (last.at ?? 0);
  if (!(since >= 0) || since > PLACE_KEEP_MS) return false;
  return near(last, x, z, RETURN_SLACK + (MAX_SPEED * Math.min(since, RETURN_MAX_MS)) / 1000);
}
