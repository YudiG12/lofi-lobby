// The seat beside Santa (worker/index.js): a minute, then a rest per IP before sitting there again.
// Drives the Room with a stand-in for the Durable Object state and a socket.
import test from "node:test";
import assert from "node:assert/strict";
import { SANTA_SEAT, SANTA_MS, SANTA_GRACE_MS } from "../src/santa-layout.js";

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
  const ws = {
    readyState: 1,
    sent: [],
    p: { id: "p1", ip: "10.0.0.1", room: "lobby", x: 0, z: 0 },
    // a copy, like the real attachment
    deserializeAttachment() { return structuredClone(this.p); },
    serializeAttachment(p) { this.p = structuredClone(p); },
    send(s) { this.sent.push(JSON.parse(s)); },
    close() { this.readyState = 3; },
  };
  sockets.push(ws);
  const send = (m) => r.webSocketMessage(ws, JSON.stringify(m));
  return { ws, send };
}

test("asking for the seat again after the minute is up stands you up for the rest", async (t) => {
  let now = Date.now();
  t.mock.method(Date, "now", () => now);
  const { ws, send } = room();
  await send({ t: "hello", v: 1, name: "p1", gender: "male", x: 0, z: 0, dir: "down" });
  await send({ t: "sit", seat: SANTA_SEAT, n: 1 });
  assert.equal(ws.p.seat, SANTA_SEAT);
  const since = ws.p.santaAt;
  // still within the minute: the same seat again keeps the time it started
  now += 10_000;
  await send({ t: "sit", seat: SANTA_SEAT, n: 2 });
  assert.equal(ws.p.seat, SANTA_SEAT);
  assert.equal(ws.p.santaAt, since);
  // past the minute and the grace: freed, and the rest starts
  now += SANTA_MS + SANTA_GRACE_MS;
  await send({ t: "sit", seat: SANTA_SEAT, n: 3 });
  assert.equal(ws.p.seat, -1);
  assert.match(ws.sent.at(-1).msg ?? "", /Santa needs a moment/);
});
