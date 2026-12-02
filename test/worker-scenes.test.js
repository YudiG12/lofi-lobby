// The room tells every player how many people each scene has, on every join and leave.
// Drives worker/index.js's Room with a stand-in for the Durable Object state and a few sockets.
import { ROOM_IDS } from "../src/scenes.js";
import test from "node:test";
import assert from "node:assert/strict";

globalThis.WebSocketRequestResponsePair ??= class {};
const { Room } = await import("../worker/index.js");

function room() {
  const kept = new Map();
  const storage = {
    async get(k) { return structuredClone(kept.get(k)); },
    async put(k, v) {
      if (typeof k === "string") return void kept.set(k, structuredClone(v));
      for (const [key, value] of Object.entries(k)) kept.set(key, structuredClone(value));
    },
    async delete(k) { kept.delete(k); },
    async getAlarm() { return null; },
    async setAlarm() {},
  };
  const sockets = [];
  const state = { storage, setWebSocketAutoResponse() {}, getWebSockets: () => sockets, waitUntil() {} };
  const r = new Room(state, { DB: null, GITHUB_REPO: "" });
  let n = 0;
  // a player in that scene, connected but not in yet (no hello)
  const connect = (scene, ip) => {
    const ws = {
      readyState: 1,
      sent: [],
      p: { id: `p${++n}`, ip: ip || `10.0.0.${n}`, room: scene, x: 0, z: 0 },
      deserializeAttachment() { return this.p; },
      serializeAttachment(p) { this.p = p; },
      send(s) { this.sent.push(JSON.parse(s)); },
      close() { this.readyState = 3; },
    };
    sockets.push(ws);
    return ws;
  };
  const hello = (ws) => r.webSocketMessage(ws, JSON.stringify({ t: "hello", v: 1, name: ws.p.id, gender: "male", x: 0, z: 0, dir: "down" }));
  const lastCounts = (ws) => ws.sent.filter((m) => m.t === "scenes").at(-1)?.counts;
  return { r, connect, hello, lastCounts };
}

const none = Object.fromEntries(ROOM_IDS.map((id) => [id, 0])); // every scene is counted

test("a join tells every scene how many people each one has", async () => {
  const { connect, hello, lastCounts } = room();
  const a = connect("lobby"), b = connect("lobby"), c = connect("lago");
  await hello(a);
  assert.deepEqual(lastCounts(a), { ...none, lobby: 1 });
  await hello(b);
  await hello(c);
  for (const ws of [a, b, c]) assert.deepEqual(lastCounts(ws), { ...none, lobby: 2, lago: 1 }, ws.p.id);
});

test("a leave is counted out, and the one who left hears nothing more", async () => {
  const { r, connect, hello, lastCounts } = room();
  const a = connect("lobby"), c = connect("lago");
  await hello(a);
  await hello(c);
  const heard = c.sent.length;
  r.leave(c);
  assert.deepEqual(lastCounts(a), { ...none, lobby: 1 });
  assert.equal(c.sent.length, heard);
});

test("someone who never said hello (still on the start screen) is not counted", async () => {
  const { connect, hello, lastCounts } = room();
  const a = connect("lobby");
  connect("lago");
  await hello(a);
  assert.deepEqual(lastCounts(a), { ...none, lobby: 1 });
});

test("activity updates use separate player and IP budgets", async () => {
  const { r, connect, hello } = room();
  const a = connect("lobby", "10.0.0.50"), b = connect("lobby", "10.0.0.50");
  await Promise.all([hello(a), hello(b)]);
  for (const ws of [a, b]) ws.sent.length = 0;

  for (let i = 0; i < 6; i++) {
    await r.webSocketMessage(i % 2 ? b : a, JSON.stringify({
      t: "activity",
      status: ["studying", "working", "relaxing", "away"][i % 4],
    }));
  }
  assert.equal(a.p.activity, "studying");
  assert.equal(b.p.activity, "working");

  await r.webSocketMessage(a, JSON.stringify({ t: "activity", status: "away" }));
  assert.equal(a.p.activity, "studying");
});

test("activity updates validate, persist and broadcast only to the same scene", async () => {
  const { r, connect, hello } = room();
  const a = connect("lobby"), b = connect("lobby"), c = connect("lago");
  await Promise.all([hello(a), hello(b), hello(c)]);
  for (const ws of [a, b, c]) ws.sent.length = 0;

  await r.webSocketMessage(a, JSON.stringify({ t: "activity", status: "studying" }));

  assert.equal(a.p.activity, "studying");
  assert.equal(r.public(a.p).activity, "studying");
  assert.deepEqual(b.sent.filter((m) => m.t === "activity").map((m) => m.status), ["studying"]);
  assert.equal(c.sent.some((m) => m.t === "activity"), false);

  b.sent.length = 0;
  await r.webSocketMessage(a, JSON.stringify({ t: "activity", status: "admin" }));
  assert.equal(a.p.activity, "studying");
  assert.equal(b.sent.some((m) => m.t === "activity"), false);

  await r.webSocketMessage(a, JSON.stringify({ t: "activity", status: null }));
  assert.equal(a.p.activity, null);
  assert.deepEqual(b.sent.filter((m) => m.t === "activity").map((m) => m.status), [null]);
});
