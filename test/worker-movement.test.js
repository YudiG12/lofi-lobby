// The room takes no position on the tab's word: a move faster than running, or a hello somewhere the
// player can't be, puts them back (src/movement.js). Drives worker/index.js's Room with stand-in sockets
// and a clock of the test's own.
import test from "node:test";
import assert from "node:assert/strict";
import { pondPlan, TOWN_GRID } from "../src/town-pond.js";
import { SCENES } from "../src/scenes.js";
import { GOTO_QUIET_MS, STAND_EVERY_MS } from "../src/movement.js";

globalThis.WebSocketRequestResponsePair ??= class {};
const { Room } = await import("../worker/index.js");

let clock = 1_000_000;
Date.now = () => clock;
const later = (ms) => (clock += ms);

function room() {
  const kept = new Map();
  const storage = {
    async get(k) { return structuredClone(kept.get(k)); },
    async put(k, v) { kept.set(k, structuredClone(v)); },
    async delete(k) { for (const key of [k].flat()) kept.delete(key); },
    async list({ prefix }) { return new Map([...kept].filter(([k]) => k.startsWith(prefix))); },
    async getAlarm() { return null; },
    async setAlarm() {},
    async deleteAlarm() {},
  };
  const sockets = [];
  const state = { storage, setWebSocketAutoResponse() {}, getWebSockets: () => sockets, waitUntil() {} };
  const r = new Room(state, { DB: null, GITHUB_REPO: "" });
  let n = 0;
  const connect = (scene = "lobby") => {
    const ws = {
      readyState: 1,
      sent: [],
      p: { id: `p${++n}`, ip: `10.0.0.${n}`, room: scene, x: 0, z: 0, seat: -1 },
      deserializeAttachment() { return this.p; },
      serializeAttachment(p) { this.p = p; },
      send(s) { this.sent.push(JSON.parse(s)); },
      close() { this.readyState = 3; },
    };
    sockets.push(ws);
    return ws;
  };
  const send = (ws, m) => r.webSocketMessage(ws, JSON.stringify(m));
  const hello = (ws, x, z, key) => send(ws, { t: "hello", v: 1, name: ws.p.id, gender: "male", x, z, dir: "down", ...(key && { key }) });
  const pos = (ws, x, z, run) => send(ws, { t: "pos", x, z, dir: "down", step: 1, ...(run && { run: 1 }) });
  const gotos = (ws) => ws.sent.filter((m) => m.t === "goto");
  const seen = (ws, id) => ws.sent.filter((m) => m.t === "pos" && m.id === id);
  return { r, kept, connect, send, hello, pos, gotos, seen };
}

// walks from where the player is toward +x at `speed`, one position every 66 ms (the tab's pace)
async function walk(t, ws, speed, ms) {
  for (let at = 0; at < ms; at += 66) {
    later(66);
    await t.pos(ws, ws.p.x + speed * 0.066, ws.p.z);
  }
}

test("walking and running are taken and seen by the others", async () => {
  const t = room();
  const a = t.connect(), b = t.connect();
  await t.hello(a, 0, 0);
  await t.hello(b, 0, 0);
  await walk(t, a, 9, 2000);
  await walk(t, a, 13.5, 3000);
  assert.deepEqual(t.gotos(a), []);
  assert.ok(a.p.x > 58, String(a.p.x));
  assert.equal(t.seen(b, a.p.id).at(-1).x, a.p.x);
});

test("a teleport by 'pos' is refused: nobody sees it, and the tab is put back", async () => {
  const t = room();
  const a = t.connect(), b = t.connect();
  await t.hello(a, 0, 0);
  await t.hello(b, 0, 0);
  await walk(t, a, 9, 500);
  const { x, z } = a.p;
  later(66);
  await t.pos(a, 40, -30);
  assert.deepEqual([a.p.x, a.p.z], [x, z]);
  assert.deepEqual(t.gotos(a), [{ t: "goto", x, z }]);
  assert.equal(t.seen(b, a.p.id).at(-1).x, x);
  // what the tab already sent from there is dropped quietly; then it hears it again
  later(66);
  await t.pos(a, 40.5, -30);
  assert.equal(t.gotos(a).length, 1);
  later(GOTO_QUIET_MS);
  await t.pos(a, 41, -30);
  assert.equal(t.gotos(a).length, 2);
  assert.deepEqual([a.p.x, a.p.z], [x, z]);
});

test("positions held back by a slow network and arriving together are taken", async () => {
  const t = room();
  const a = t.connect();
  await t.hello(a, 0, 0);
  await walk(t, a, 13.5, 3000);
  // a second and a half of running, sent every 66 ms, all arriving within a few milliseconds
  later(1500);
  const x0 = a.p.x;
  for (let i = 1; i <= 22; i++) {
    later(0.3);
    await t.pos(a, x0 + 13.5 * 0.066 * i, 0);
  }
  assert.deepEqual(t.gotos(a), []);
  assert.ok(Math.abs(a.p.x - (x0 + 13.5 * 0.066 * 22)) < 1e-9);
});

test("jumping between spots now and then is refused, even slower on average than running", async () => {
  // a script that sends a far "pos" every 2 s, round three spots of the town (~28 units/2 s on average)
  const t = room();
  const a = t.connect(), b = t.connect();
  await t.hello(a, 0, 0);
  await t.hello(b, 0, 0);
  const spots = [[18.54, 19.61], [-18.81, 19.61], [-0.24, 6.17]];
  for (let i = 0; i < 12; i++) {
    later(2000);
    await t.pos(a, ...spots[i % 3]);
  }
  assert.deepEqual([a.p.x, a.p.z], [0, 0]);
  assert.deepEqual(t.seen(b, a.p.id), []);
  assert.ok(t.gotos(a).length >= 6);
});

test("sitting on a bench and getting off it moves you a few units at once, and that is taken", async () => {
  const t = room();
  const a = t.connect();
  await t.hello(a, -23, 18);
  later(3000);
  await t.send(a, { t: "sit", seat: 0, n: 1 });
  await t.pos(a, -23 + 4.5, 18);
  later(3000);
  await t.send(a, { t: "sit", seat: -1, n: 2 });
  await t.pos(a, -23 + 4.5, 18 + 6);
  assert.deepEqual([a.p.x, a.p.z, t.gotos(a).length], [-18.5, 24, 0]);
  // and back to small steps after that
  later(3000);
  await t.pos(a, -10, 24);
  assert.deepEqual([a.p.x, t.gotos(a).length], [-18.5, 1]);
});

test("a hello at a made-up spot starts at the spawn", async () => {
  const t = room();
  const a = t.connect(), b = t.connect();
  await t.hello(b, 0, 0);
  await t.hello(a, 25, -20, "made-up-spot-key-1");
  assert.deepEqual([a.p.x, a.p.z], [0, 0]);
  assert.deepEqual(t.gotos(a), [{ t: "goto", x: 0, z: 0 }]);
  const joined = b.sent.find((m) => m.t === "joined" && m.player.id === a.p.id);
  assert.deepEqual([joined.player.x, joined.player.z], [0, 0]); // nobody saw them there
});

test("a hello where a portal or a door brings you is taken", async () => {
  const t = room();
  for (const [scene, x, z] of [["lobby", 0, -42], ["lobby", -13.9, 14.8], ["lobby", -23, 18], ["fazenda", 18, 0], ["cabana", 0, 11.2], ["lago", 15.8, -24.4]]) {
    const ws = t.connect(scene);
    await t.hello(ws, x, z);
    assert.deepEqual([ws.p.x, ws.p.z, t.gotos(ws).length], [x, z, 0], `${scene} ${x},${z}`);
  }
});

test("coming back (a reload, or a dropped connection) near where you were is taken", async () => {
  const t = room();
  const key = "browser-key-0000001";
  const a = t.connect();
  await t.hello(a, -23, 18, key);
  await walk(t, a, 9, 2000);
  const { x, z } = a.p;
  // a reload: the tab says goodbye, the room writes down where they were
  a.close();
  await t.r.webSocketClose(a, 1000, "pagehide");
  assert.equal(t.kept.get("place:" + key).x, x);
  later(1500);
  const b = t.connect();
  await t.hello(b, x - 1, z, key); // the tab saves its spot every second
  assert.deepEqual([b.p.x, b.p.z, t.gotos(b).length], [x - 1, z, 0]);
  // the connection drops (the room hasn't noticed yet) and the tab walks on a little
  later(1000);
  const c = t.connect();
  await t.hello(c, x + 8, z, key);
  assert.deepEqual([c.p.x, c.p.z, t.gotos(c).length], [x + 8, z, 0]);
  assert.ok(b.sent.some((m) => m.t === "replaced"));
  // but not across the town, nor in another scene
  for (const [scene, far] of [["lobby", x + 60], ["lago", x]]) {
    later(1000);
    const d = t.connect(scene);
    await t.hello(d, far, z, key);
    assert.deepEqual([d.p.x, d.p.z], [SCENES[scene].spawn.x, SCENES[scene].spawn.z], scene);
  }
});

test("the respawn button is taken from anywhere", async () => {
  const t = room();
  const a = t.connect();
  await t.hello(a, -23, 18);
  later(66);
  await t.pos(a, 0, 0);
  assert.deepEqual([a.p.x, a.p.z, t.gotos(a).length], [0, 0, 0]);
});

test("standing up from a ride may land some way off, once in a while", async () => {
  const t = room();
  const a = t.connect();
  await t.hello(a, -23, 18);
  await t.send(a, { t: "sit", seat: 20, n: 1 }); // a carousel horse
  later(500);
  await t.send(a, { t: "sit", seat: -1, n: 2 });
  later(30);
  await t.pos(a, -23 + 25, 18);
  assert.deepEqual([a.p.x, t.gotos(a).length], [2, 0]);
  // sitting and standing over and over doesn't carry you on
  later(500);
  await t.send(a, { t: "sit", seat: 20, n: 3 });
  later(500);
  await t.send(a, { t: "sit", seat: -1, n: 4 });
  later(30);
  await t.pos(a, 2 + 25, 18);
  assert.deepEqual([a.p.x, t.gotos(a).length], [2, 1]);
  later(STAND_EVERY_MS);
  await t.send(a, { t: "sit", seat: 20, n: 5 });
  later(500);
  await t.send(a, { t: "sit", seat: -1, n: 6 });
  later(30);
  await t.pos(a, 2 + 25, 18);
  assert.equal(a.p.x, 27);
});

test("the admin's spawn moves the player's reference too", async () => {
  const t = room();
  const a = t.connect(), admin = t.connect();
  await t.hello(a, -23, 18);
  await t.hello(admin, 0, 0);
  later(1000);
  await t.r.moderate(admin, "spawn", a.p.id);
  assert.deepEqual([a.p.x, a.p.z], [0, 0]);
  // a tab that hadn't heard yet is not taken back where it was; from the spawn it walks on
  later(66);
  await t.pos(a, -23, 18.5);
  assert.deepEqual([a.p.x, a.p.z], [0, 0]);
  later(GOTO_QUIET_MS);
  await t.pos(a, 2, 0); // a step from the spawn (not on it, which anyone may reach)
  assert.deepEqual([a.p.x, a.p.z], [2, 0]);
});

test("an old build walking in the pond is still put at the spawn and, at last, reloaded", async () => {
  const pond = pondPlan(TOWN_GRID);
  let wet = null;
  for (let x = -40; x <= 40 && !wet; x += 0.5)
    for (let z = 0; z <= 80 && !wet; z += 0.5)
      if (pond.wet(x, z) && [[1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]].every(([dx, dz]) => pond.inside(x + dx, z + dz))) wet = { x, z };
  const t = room();
  const a = t.connect();
  await t.hello(a, 0, 0);
  for (let i = 0; i < 5; i++) {
    later(66);
    await t.pos(a, wet.x, wet.z); // far from the spawn, but in the water: the pond's rule, not the speed's
    assert.deepEqual([a.p.x, a.p.z], [0, 0]);
  }
  assert.ok(a.sent.some((m) => m.t === "admin-ok"));
});
