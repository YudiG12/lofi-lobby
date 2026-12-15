// What a player holds (Q): the room passes the items the game draws to the others in the scene, keeps
// them for whoever joins later, and turns anything else into empty hands.
// Drives worker/index.js's Room with a stand-in for the Durable Object state and a few sockets.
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
  const join = async (scene = "lobby") => {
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
    await r.webSocketMessage(ws, JSON.stringify({ t: "hello", v: 1, name: ws.p.id, gender: "male", x: 0, z: 0, dir: "down" }));
    return ws;
  };
  const hold = (ws, item) => r.webSocketMessage(ws, JSON.stringify({ t: "hold", item }));
  const holds = (ws) => ws.sent.filter((m) => m.t === "hold");
  return { r, join, hold, holds };
}

test("the beer reaches the others in the scene, and whoever joins later sees it", async () => {
  const { r, join, hold, holds } = room();
  const a = await join(), b = await join(), lake = await join("lago");
  await hold(a, 5);
  assert.deepEqual(holds(b), [{ t: "hold", id: a.p.id, item: 5 }]);
  assert.deepEqual(holds(a), [], "the one who picked it is not told back");
  assert.deepEqual(holds(lake), [], "another scene hears nothing");
  assert.equal(r.players("lobby").find((p) => p.id === a.p.id).hold, 5, "kept for a newcomer's snapshot");
});

test("every item the game draws goes through as it is", async () => {
  const { join, hold, holds } = room();
  const a = await join(), b = await join();
  for (const item of [0, 1, 2, 3, 4, 5]) await hold(a, item);
  assert.deepEqual(holds(b).map((m) => m.item), [0, 1, 2, 3, 4, 5]);
});

test("anything else is empty hands", async () => {
  const { join, hold, holds } = room();
  const a = await join(), b = await join();
  for (const item of [6, -1, 5.5, "5", null]) await hold(a, item);
  assert.deepEqual(holds(b).map((m) => m.item), [0, 0, 0, 0, 0]);
});
