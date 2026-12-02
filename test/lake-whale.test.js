import { test } from "node:test";
import assert from "node:assert/strict";
import { cellAt, cx, cz } from "../src/lake-layout.js";
import { POND, TOWN_GRID, pondPlan } from "../src/town-pond.js";
import { LAKE_WHALE_CHANCE, LAKE_WHALE_LIFETIME_MS, LAKE_WHALE_PRE_JUMP_MS, sweepLakeWhales, tryStartLakeWhale, whaleCanHear } from "../worker/lake-whale.js";

function fixture(initial = null) {
  const values = new Map(initial ? [["whale:lago", initial]] : []);
  const messages = [];
  return {
    storage: {
      async get(key) { return structuredClone(values.get(key)); },
      async put(key, value) { values.set(key, structuredClone(value)); },
      async delete(key) { values.delete(key); },
    },
    values,
    messages,
    broadcast: (message) => messages.push(message),
  };
}

const catchSpot = [cx(5), cz(8)]; // open water in the lake layout
const start = (f, o) => tryStartLakeWhale({ storage: f.storage, playerId: "angler", catchSpot, room: "lago", now: 10_000, random: () => 0, broadcast: f.broadcast, ...o });

test("a server roll below 20% creates one timed event where the bobber was", async () => {
  const f = fixture();
  const event = await start(f, { random: () => 0.1999 });
  assert.equal(LAKE_WHALE_CHANCE, 0.2);
  assert.equal(event.playerId, "angler");
  assert.equal(event.jumpAt - event.at, LAKE_WHALE_PRE_JUMP_MS);
  assert.equal(event.until - event.at, LAKE_WHALE_LIFETIME_MS);
  assert.deepEqual(event.a, { x: catchSpot[0], z: catchSpot[1] });
  assert.deepEqual(f.values.get("whale:lago"), event);
  assert.deepEqual(f.messages, [{ t: "whale", ...event }]);
});

test("a roll at the 20% boundary does not create or broadcast an event", async () => {
  const f = fixture();
  assert.equal(await start(f, { random: () => LAKE_WHALE_CHANCE }), null);
  assert.equal(f.values.has("whale:lago"), false);
  assert.deepEqual(f.messages, []);
});

test("an active event blocks another catch until it is over", async () => {
  const active = { playerId: "first", at: 10_000, jumpAt: 13_000, until: 20_000 };
  const f = fixture(active);
  assert.equal(await start(f, { playerId: "second", now: 19_999 }), null);
  assert.deepEqual(f.values.get("whale:lago"), active);
  assert.deepEqual(f.messages, []);
  assert.equal((await start(f, { playerId: "second", now: 20_000 })).playerId, "second");
});

test("two catches at once, through a queue like the room's, make one event", async () => {
  const f = fixture();
  let queue = Promise.resolve();
  const queued = (fn) => (queue = queue.then(fn));
  const [first, second] = await Promise.all([queued(() => start(f, { playerId: "first" })), queued(() => start(f, { playerId: "second" }))]);
  assert.equal(first.playerId, "first");
  assert.equal(second, null);
  assert.equal(f.messages.length, 1);
});

test("a whale in each scene can be on at once", async () => {
  const f = fixture();
  assert.equal((await start(f, { playerId: "lake-player" })).playerId, "lake-player");
  assert.equal((await start(f, { playerId: "town-player", room: "lobby", catchSpot: [0, 28] })).playerId, "town-player");
  assert.equal(f.messages.length, 2);
});

test("only a bobber on the scene's water, near its player, can call it", () => {
  const near = { x: catchSpot[0] + 3, z: catchSpot[1] };
  assert.equal(cellAt(...catchSpot), "~");
  assert.equal(whaleCanHear("lago", catchSpot, near), true);
  assert.equal(whaleCanHear("lobby", [0, 28], { x: 0, z: 22.1 }), true, "cast from the north bank");
  assert.equal(whaleCanHear("lobby", [14, 45], { x: 18.5, z: 45 }), true, "cast from the east bank");
  assert.equal(whaleCanHear("lobby", [POND.island.x, POND.island.z], { x: POND.island.x, z: POND.island.z }), false, "the island");
  assert.equal(whaleCanHear("lobby", [-17, 26], { x: -17, z: 24 }), false, "a corner of the pond's box, on land");
  assert.equal(whaleCanHear("lobby", [400, 400], { x: 400, z: 400 }), false, "not the pond");
  assert.equal(whaleCanHear("lobby", [0, 0], { x: 0, z: 0 }), false, "dry land");
  assert.equal(whaleCanHear("lobby", [0, 28], { x: 0, z: 0 }), false, "too far from the player");
  assert.equal(whaleCanHear("lago", catchSpot, { x: catchSpot[0] + 30, z: catchSpot[1] }), false, "too far from the player");
  assert.equal(whaleCanHear("lago", [16, 34], { x: 16, z: 34 }), false, "the lake's dirt path");
  assert.equal(whaleCanHear("elsewhere", [0, 28], { x: 0, z: 28 }), false, "another scene");
  for (const spot of [null, [], [1], [NaN, 28], [0, Infinity], ["0", "28"]]) assert.equal(whaleCanHear("lobby", spot, { x: 0, z: 22 }), false);
  assert.equal(whaleCanHear("lobby", [0, 28], {}), false, "a player without a position");
});

test("the whole town pond can call it", () => {
  const pond = pondPlan(TOWN_GRID);
  for (const k of pond.water) {
    const [x, z] = pond.center(...k.split(",").map(Number));
    assert.equal(whaleCanHear("lobby", [x, z], { x, z }), true, `${x}, ${z}`);
  }
});

test("the sweep forgets what is over and keeps what is on", async () => {
  const f = fixture({ until: 20_000 });
  await sweepLakeWhales(f.storage, ["lobby", "lago"], 19_999);
  assert.equal(f.values.has("whale:lago"), true);
  await sweepLakeWhales(f.storage, ["lobby", "lago"], 20_000);
  assert.equal(f.values.has("whale:lago"), false);
});
