// How far a trainer can really go (src/movement.js): what the room checks every position against.
import test from "node:test";
import assert from "node:assert/strict";
import { ARRIVALS, MAX_SPEED, MAX_STEP, MOVE_BUDGET, RETURN_SLACK, PLACE_KEEP_MS, arrivalOk, budgetAt, checkMove } from "../src/movement.js";
import { SCENES } from "../src/scenes.js";

test("the room allows more than running speed (9 x 1.5), but not by much", () => {
  assert.ok(MAX_SPEED > 9 * 1.5);
  assert.ok(MAX_SPEED < 9 * 1.5 * 1.3);
});

test("the budget refills with time, up to its cap: standing still saves up no more", () => {
  assert.equal(budgetAt({ budget: 0, posAt: 1000 }, 1000), 0);
  assert.equal(budgetAt({ budget: 0, posAt: 1000 }, 1500), MAX_SPEED / 2);
  assert.equal(budgetAt({ budget: 0, posAt: 0 }, 3_600_000), MOVE_BUDGET);
});

test("a step is taken and spent from the budget; a jump past it is not", () => {
  const p = { x: 0, z: 0, posAt: 0, budget: 0 };
  const step = checkMove(p, "lago", 1, 0, 100); // 1.6 refilled in 100 ms
  assert.equal(step.ok, true);
  assert.ok(Math.abs(step.budget - 0.6) < 1e-9);
  assert.equal(checkMove(p, "lago", 5, 0, 100).ok, false);
});

test("one position never jumps far, however much budget is saved up", () => {
  const p = { x: 0, z: 0, posAt: 0, budget: 0 };
  const now = 60_000; // a minute standing still: the budget is full
  assert.equal(checkMove(p, "lobby", MAX_STEP, 0, now).ok, true);
  assert.equal(checkMove(p, "lobby", MAX_STEP + 0.5, 0, now).ok, false);
  assert.ok(MAX_STEP > 13.5 * 0.132, "two frames of running between two sends");
  // a seat change allows one bigger step
  assert.equal(checkMove({ ...p, stepRoom: 8 }, "lobby", 7, 0, now).ok, true);
});

test("the scene's spawn is always reachable (the respawn button)", () => {
  const { x, z } = SCENES.lago.spawn;
  assert.equal(checkMove({ x: -30, z: -30, posAt: 0, budget: 0 }, "lago", x, z, 0).ok, true);
});

test("every portal and door into a scene is a place to arrive", () => {
  assert.deepEqual(ARRIVALS.lobby.map(({ x, z }) => [x, z]).sort(), [[-13.9, 14.8], [-23, 18], [0, -42]].sort());
  assert.ok(ARRIVALS.cabana.length && ARRIVALS.lago.length === 2, "the cabin's door, both ways");
  for (const [scene, list] of Object.entries(ARRIVALS))
    for (const a of list) assert.equal(arrivalOk(scene, a.x, a.z, null, 0), true, scene);
});

test("a hello anywhere else is refused, unless near where the room last saw that browser", () => {
  const now = 1_000_000;
  assert.equal(arrivalOk("lobby", 25, -20, null, now), false);
  const last = { room: "lobby", x: 25, z: -20, at: now - 500 };
  assert.equal(arrivalOk("lobby", 27, -19, last, now), true);
  assert.equal(arrivalOk("lobby", 25 + RETURN_SLACK + 20, -20, last, now), false); // too far for the time
  assert.equal(arrivalOk("lago", 27, -19, last, now), false); // that was another scene
  assert.equal(arrivalOk("lobby", 27, -19, { ...last, at: now - PLACE_KEEP_MS - 1 }, now), false); // long forgotten
  assert.equal(arrivalOk("nowhere", 0, 0, null, now), false);
});
