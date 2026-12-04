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
  const connect = (scene) => {
    const ws = {
      readyState: 1,
      sent: [],
      p: { id: `p${++n}`, ip: `10.0.0.${n}`, room: scene, x: 0, z: 0 },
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

test("cabin Pong relays only while both current cushion players are ready", async () => {
  const { r, connect, hello } = room();
  const a = connect("cabana"), b = connect("cabana");
  await hello(a);
  await hello(b);
  a.serializeAttachment({ ...a.p, seat: 5 });
  b.serializeAttachment({ ...b.p, seat: 6 });
  const msg = (ws, data) => r.webSocketMessage(ws, JSON.stringify({ t: "pong", ...data }));
  const snapshot = { bx: 320, by: 200, vx: 300, vy: 0, p1y: 163 };

  await msg(a, { kind: "state", snap: snapshot });
  assert.equal(b.sent.some((m) => m.t === "pong" && m.kind === "state"), false, "no relay before ready");

  await msg(a, { kind: "ready" });
  await msg(b, { kind: "ready" });
  await msg(a, { kind: "state", snap: snapshot });
  assert.equal(b.sent.some((m) => m.t === "pong" && m.kind === "state"), true, "relay after both players are ready");

  await msg(a, { kind: "leave" });
  assert.equal(b.p.pongReady, false, "leaving invalidates the other player's old ready flag");
  b.sent.length = 0;
  await msg(a, { kind: "ready" });
  await msg(a, { kind: "state", snap: snapshot });
  assert.equal(b.sent.some((m) => m.t === "pong" && m.kind === "state"), false, "a stale opponent cannot relay into a new match");

  await msg(b, { kind: "ready" });
  await msg(a, { kind: "state", snap: snapshot });
  assert.equal(b.sent.some((m) => m.t === "pong" && m.kind === "state"), true, "both players must ready the new match");
});

test("cabin Pong control messages still reconcile after gameplay traffic is rate limited", async () => {
  const { r, connect, hello } = room();
  const a = connect("cabana"), b = connect("cabana");
  await hello(a);
  await hello(b);
  a.serializeAttachment({ ...a.p, seat: 5 });
  b.serializeAttachment({ ...b.p, seat: 6 });
  const msg = (ws, data) => r.webSocketMessage(ws, JSON.stringify({ t: "pong", ...data }));

  await msg(a, { kind: "ready" });
  await msg(b, { kind: "ready" });
  for (let i = 0; i < 50; i++) await msg(a, { kind: "paddle", y: i });
  await msg(a, { kind: "leave" });
  assert.equal(a.p.pongReady, false);
  assert.equal(b.p.pongReady, false);
  assert.equal(a.sent.at(-1).kind, "ready-ack");
  assert.equal(a.sent.at(-1).ready, false);

  await msg(a, { kind: "ready" });
  assert.equal(a.p.pongReady, true);
  assert.equal(a.sent.at(-1).kind, "ready-ack");
  assert.equal(a.sent.at(-1).ready, true);
});

test("cabin Pong can resume after a cushion player reconnects", async () => {
  const { r, connect, hello } = room();
  const a = connect("cabana"), b = connect("cabana");
  await hello(a);
  await hello(b);
  a.serializeAttachment({ ...a.p, seat: 5 });
  b.serializeAttachment({ ...b.p, seat: 6 });
  const msg = (ws, data) => r.webSocketMessage(ws, JSON.stringify({ t: "pong", ...data }));
  const snapshot = { bx: 320, by: 200, vx: 300, vy: 0, p1y: 163 };
  await msg(a, { kind: "ready" });
  await msg(b, { kind: "ready" });

  r.leave(a, 1000, "reconnect");
  assert.equal(b.p.pongReady, false, "the old connection revokes the peer's readiness");

  const reconnected = connect("cabana");
  await hello(reconnected);
  await r.webSocketMessage(reconnected, JSON.stringify({ t: "sit", seat: 5 }));
  await msg(b, { kind: "ready" }); // client's retry after receiving the peer leave
  await msg(reconnected, { kind: "ready" }); // client's onSocketOpen handshake
  assert.equal(reconnected.sent.at(-1).peerReady, true);

  await msg(reconnected, { kind: "state", snap: snapshot });
  assert.equal(b.sent.some((m) => m.t === "pong" && m.kind === "state"), true);
});

test("a pending Tetris leaderboard read does not block cabin seat changes", async () => {
  const { r, connect, hello } = room();
  const a = connect("cabana");
  await hello(a);

  let releaseRead;
  const delayedRead = new Promise((resolve) => { releaseRead = resolve; });
  const pendingLeaderboard = r.queueTetris(() => delayedRead);
  const seatChange = r.webSocketMessage(a, JSON.stringify({ t: "sit", seat: 0 }));
  const result = await Promise.race([
    seatChange.then(() => "seat-change"),
    new Promise((resolve) => setTimeout(() => resolve("blocked"), 50)),
  ]);

  releaseRead();
  await Promise.all([pendingLeaderboard, seatChange]);
  assert.equal(result, "seat-change");
  assert.equal(a.p.seat, 0);
});
