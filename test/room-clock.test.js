// The room's clock on a tab (src/room-clock.js) and the room answering "what time is it?"
// (worker/index.js): a tab that read the "you" message late still ends up on everyone's clock.
import test from "node:test";
import assert from "node:assert/strict";
import { createRoomClock, TIME_ASKS_MS } from "../src/room-clock.js";

globalThis.WebSocketRequestResponsePair ??= class {};
const { Room } = await import("../worker/index.js");

// a device whose clock we move by hand
function device(at = 1_000_000) {
  return { now: () => at, wait: (ms) => (at += ms) };
}

test("the first guess comes from the you message", () => {
  const d = device();
  const clock = createRoomClock(d.now);
  clock.first(5_000_000);
  assert.equal(clock.now(), 5_000_000);
  d.wait(250);
  assert.equal(clock.now(), 5_000_250);
  assert.equal(clock.best(), Infinity);
});

test("a tab that read you late is set right by the quickest answer", () => {
  const d = device();
  const room = (t) => t + 4_000_000; // the room's clock, against this device's
  const clock = createRoomClock(d.now);
  // the tab was busy loading: it read "you" 9 seconds after the room sent it
  clock.first(room(d.now()) - 9000);
  assert.equal(clock.now() - room(d.now()), -9000);
  // an answer that took 800 ms (the tab still busy), the room answering halfway
  let asked = d.now();
  d.wait(400);
  let said = room(d.now());
  d.wait(400);
  assert.equal(clock.sample(said, asked, d.now()), true);
  assert.equal(clock.now() - room(d.now()), 0);
  // a slower one is not kept, a quicker one is
  asked = d.now();
  d.wait(1500);
  said = room(d.now()) - 700; // a lopsided trip: the answer read late again
  d.wait(500);
  assert.equal(clock.sample(said, asked, d.now()), false);
  asked = d.now();
  d.wait(30);
  said = room(d.now());
  d.wait(30);
  assert.equal(clock.sample(said, asked, d.now()), true);
  assert.equal(clock.best(), 60);
  assert.equal(clock.now() - room(d.now()), 0);
});

test("nonsense answers are ignored, and a new connection starts its answers over", () => {
  const d = device();
  const clock = createRoomClock(d.now);
  clock.first(2_000_000);
  assert.equal(clock.sample(NaN, d.now(), d.now()), false);
  assert.equal(clock.sample(2_000_000, d.now(), d.now() - 5), false); // answered before it was asked
  assert.equal(clock.sample(2_000_100, d.now(), d.now() + 40), true);
  clock.first(3_000_000); // reconnected
  assert.equal(clock.best(), Infinity);
  assert.equal(clock.sample(3_000_000, d.now(), d.now() + 200), true); // slower than before, but the first of this connection
  clock.first(undefined); // no time in "you": the clock stays
  assert.equal(clock.best(), 200);
});

test("the asks fit the room's limit", () => {
  // time: 6 at once, then one every 5 s (worker/index.js RATES)
  assert.ok(TIME_ASKS_MS.length <= 6);
  assert.deepEqual([...TIME_ASKS_MS].sort((a, b) => a - b), TIME_ASKS_MS);
});

function room() {
  const storage = { async get() {}, async put() {}, async delete() {}, async getAlarm() { return null; }, async setAlarm() {} };
  const sockets = [];
  const r = new Room({ storage, setWebSocketAutoResponse() {}, getWebSockets: () => sockets, waitUntil() {} }, { DB: null, GITHUB_REPO: "" });
  const ws = {
    readyState: 1,
    sent: [],
    p: { id: "p1", ip: "10.0.0.1", room: "lobby", x: 0, z: 0 },
    deserializeAttachment() { return this.p; },
    serializeAttachment(p) { this.p = p; },
    send(s) { this.sent.push(JSON.parse(s)); },
    close() { this.readyState = 3; },
  };
  sockets.push(ws);
  const say = (m) => r.webSocketMessage(ws, JSON.stringify(m));
  const answers = () => ws.sent.filter((m) => m.t === "time");
  return { ws, say, answers };
}

test("the room answers what time it is, with the ask's n, once the player is in", async () => {
  const { say, answers } = room();
  await say({ t: "time", n: 2 });
  assert.equal(answers().length, 0); // no hello yet
  await say({ t: "hello", v: 1, name: "ana", gender: "male", x: 0, z: 0, dir: "down" });
  const before = Date.now();
  await say({ t: "time", n: 3 });
  const [a] = answers();
  assert.equal(a.n, 3);
  assert.ok(a.now >= before && a.now <= Date.now());
  await say({ t: "time", n: 999 }); // n is only echoed when small
  assert.equal(answers()[1].n, 0);
});

test("asking the time too often goes unanswered", async () => {
  const { say, answers } = room();
  await say({ t: "hello", v: 1, name: "ana", gender: "male", x: 0, z: 0, dir: "down" });
  for (let n = 0; n < 12; n++) await say({ t: "time", n });
  assert.equal(answers().length, 6);
});
