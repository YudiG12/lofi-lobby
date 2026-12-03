// The room's "cat" message, for the cats and the dog: who may climb onto a head after being fed or petted.
// Drives worker/index.js's Room with a stand-in for the Durable Object state and one socket.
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
  };
  const ws = {
    readyState: 1,
    sent: [],
    p: { id: "a", ip: "1.1.1.1", joinedAt: 1, room: "lobby", x: 0, z: 0 },
    deserializeAttachment() { return this.p; },
    serializeAttachment(p) { this.p = p; },
    send(s) { this.sent.push(JSON.parse(s)); },
  };
  const state = { storage, setWebSocketAutoResponse() {}, getWebSockets: () => [ws] };
  const r = new Room(state, { DB: null, GITHUB_REPO: "" });
  return { r, ws, kept, pet: (id) => r.webSocketMessage(ws, JSON.stringify({ t: "cat", id })) };
}

// with Math.random at 0, every chance roll says yes
async function luckyRolls(work) {
  const random = Math.random;
  Math.random = () => 0;
  try { await work(); } finally { Math.random = random; }
}

test("a petted dog sits down for everyone but never climbs onto the petter's head", async () => {
  const { ws, kept, pet } = room();
  await luckyRolls(() => pet("dachshund"));
  assert.deepEqual(ws.sent.map((m) => m.t), ["cat"]);
  assert.equal(ws.sent[0].id, "dachshund");
  assert.ok(ws.sent[0].until > ws.sent[0].at);
  assert.equal(kept.get("cat-rides")?.dachshund, undefined);
});

test("a fed cat can still climb onto the feeder's head", async () => {
  const { ws, kept, pet } = room();
  await luckyRolls(() => pet("black"));
  assert.deepEqual(ws.sent.map((m) => m.t), ["cat", "cat-ride"]);
  assert.equal(ws.sent[1].playerId, "a");
  assert.equal(kept.get("cat-rides").black.playerId, "a");
});

test("an animal the room doesn't know is ignored", async () => {
  const { ws, pet } = room();
  await luckyRolls(() => pet("lucario"));
  assert.deepEqual(ws.sent, []);
});
