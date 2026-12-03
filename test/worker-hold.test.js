// What a player holds goes through the room, which only passes the items the game draws: the laptop,
// the coffee and the book. Anything else (4 was the cigarette, taken out) is empty hands.
import test from "node:test";
import assert from "node:assert/strict";

globalThis.WebSocketRequestResponsePair ??= class {};
const { Room } = await import("../worker/index.js");

async function twoInTown() {
  const storage = { async get() {}, async put() {}, async delete() {}, async getAlarm() { return null; }, async setAlarm() {} };
  const sockets = [];
  const r = new Room({ storage, setWebSocketAutoResponse() {}, getWebSockets: () => sockets, waitUntil() {} }, { DB: null, GITHUB_REPO: "" });
  const join = async (n) => {
    const ws = {
      readyState: 1,
      sent: [],
      p: { id: `p${n}`, ip: `10.0.0.${n}`, room: "lobby", x: 0, z: 0 },
      deserializeAttachment() { return this.p; },
      serializeAttachment(p) { this.p = p; },
      send(s) { this.sent.push(JSON.parse(s)); },
      close() { this.readyState = 3; },
    };
    sockets.push(ws);
    await r.webSocketMessage(ws, JSON.stringify({ t: "hello", v: 1, name: ws.p.id, gender: "male", x: 0, z: 0, dir: "down" }));
    return ws;
  };
  const a = await join(1), b = await join(2);
  const hold = async (item) => {
    await r.webSocketMessage(a, JSON.stringify({ t: "hold", item }));
    return b.sent.filter((m) => m.t === "hold").at(-1).item;
  };
  return hold;
}

test("the laptop, the coffee and the book go through", async () => {
  const hold = await twoInTown();
  for (const item of [1, 2, 3, 0]) assert.equal(await hold(item), item);
});

test("the cigarette, and anything else, is empty hands", async () => {
  const hold = await twoInTown();
  for (const item of [4, 5, -1, "2", null]) assert.equal(await hold(item), 0, String(item));
});

test("a player still holding the cigarette from before is sent with empty hands", async () => {
  globalThis.WebSocketRequestResponsePair ??= class {};
  const storage = { async get() {}, async put() {}, async delete() {}, async getAlarm() { return null; }, async setAlarm() {} };
  const r = new Room({ storage, setWebSocketAutoResponse() {}, getWebSockets: () => [], waitUntil() {} }, { DB: null, GITHUB_REPO: "" });
  // what a connection kept from before the deploy: its attachment says 4
  assert.equal(r.public({ id: "p1", hold: 4, seat: 3 }).hold, 0);
  assert.equal(r.public({ id: "p1", hold: 2 }).hold, 2);
});
