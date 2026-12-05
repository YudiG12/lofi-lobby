// A trainer's look (src/look.js): what the room keeps and passes on, and what the client accepts.
import test from "node:test";
import assert from "node:assert/strict";
import { lookOf, lookKey, dressable, HAIRS, TOPS, BOTTOMS, SKINS } from "../src/look.js";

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
  const connect = () => {
    const ws = {
      readyState: 1,
      sent: [],
      p: { id: `p${++n}`, ip: `10.0.0.${n}`, room: "lobby", x: 0, z: 0 },
      deserializeAttachment() { return this.p; },
      serializeAttachment(p) { this.p = p; },
      send(s) { this.sent.push(JSON.parse(s)); },
      close() { this.readyState = 3; },
    };
    sockets.push(ws);
    return ws;
  };
  const say = (ws, m) => r.webSocketMessage(ws, JSON.stringify(m));
  const hello = (ws, extra = {}) => say(ws, { t: "hello", v: 1, name: ws.p.id, gender: "female", x: 0, z: 0, dir: "down", ...extra });
  return { r, connect, say, hello };
}

const own = { hair: -1, top: -1, bottom: -1, skin: -1, acc: 0 };

test("the room passes a look on to the others, as five small numbers", async () => {
  const { connect, hello } = room();
  const a = connect(), b = connect();
  await hello(a);
  await hello(b, { look: { hair: 2, top: 3, bottom: 1, skin: 4, acc: 3 } });
  const joined = a.sent.find((m) => m.t === "joined" && m.player.id === b.p.id);
  assert.deepEqual(joined.player.look, { hair: 2, top: 3, bottom: 1, skin: 4, acc: 3 });
});

test("the room drops anything in a look that isn't one of the choices", async () => {
  const { connect, hello } = room();
  const a = connect(), b = connect();
  await hello(a);
  await hello(b, { look: { hair: 99, top: -5, bottom: 1.5, skin: "2", acc: 255, evil: "<img>" } });
  const joined = a.sent.find((m) => m.t === "joined" && m.player.id === b.p.id);
  assert.deepEqual(joined.player.look, { ...own, acc: 3 });
});

test("a player without a look (an older tab) is seen with the trainer's own", async () => {
  const { connect, hello } = room();
  const a = connect(), b = connect();
  await hello(a);
  await hello(b);
  const joined = a.sent.find((m) => m.t === "joined" && m.player.id === b.p.id);
  assert.deepEqual(joined.player.look, own);
});

test("changing the look mid-game reaches the others with the trainer and cap", async () => {
  const { connect, hello, say } = room();
  const a = connect(), b = connect();
  await hello(a);
  await hello(b);
  await say(b, { t: "gender", gender: "male", cap: 2, look: { hair: 1, acc: 2 } });
  const change = a.sent.filter((m) => m.t === "gender").at(-1);
  assert.deepEqual(change, { t: "gender", id: b.p.id, gender: "male", cap: 2, look: { ...own, hair: 1, acc: 2 } });
});

test("the client keeps the same counts as the room", () => {
  const max = { hair: HAIRS.length - 1, top: TOPS.length - 1, bottom: BOTTOMS.length - 1, skin: SKINS.length - 1, acc: 3 };
  assert.deepEqual(lookOf(max), max);
  assert.deepEqual(lookOf({ hair: HAIRS.length, top: TOPS.length, bottom: BOTTOMS.length, skin: SKINS.length, acc: 4 }), own);
  assert.deepEqual(lookOf(null), own);
  assert.equal(lookKey(lookOf({ hair: 1, acc: 2 })), "1,-1,-1,-1,2");
});

test("only Lucas and Dawn are dressed; the other trainers keep their own look", () => {
  assert.equal(dressable("male"), true);
  assert.equal(dressable("female"), true);
  for (const g of ["ethan", "lyra", "hilbert", "brendan", "may", "nobody"]) assert.equal(dressable(g), false, g);
});

test("the same trainer, cap and look again is not passed on (everyone would rebuild that trainer)", async () => {
  const { connect, hello, say } = room();
  const a = connect(), b = connect();
  await hello(a);
  await hello(b, { cap: 1, look: { hair: 3 } });
  const before = a.sent.filter((m) => m.t === "gender").length;
  await say(b, { t: "gender", gender: "female", cap: 1, look: { hair: 3, top: 99 } });
  assert.equal(a.sent.filter((m) => m.t === "gender").length, before);
  await say(b, { t: "gender", gender: "female", cap: 1, look: { hair: 4 } });
  assert.equal(a.sent.filter((m) => m.t === "gender").length, before + 1);
});

test("a trainer the look can't dress keeps its own, so another choice for it is no change", async () => {
  const { connect, hello, say } = room();
  const a = connect(), b = connect();
  await hello(a);
  await hello(b, { gender: "ethan", look: { hair: 2, acc: 3 } });
  const joined = a.sent.find((m) => m.t === "joined" && m.player.id === b.p.id);
  assert.deepEqual(joined.player.look, own);
  const before = a.sent.filter((m) => m.t === "gender").length;
  await say(b, { t: "gender", gender: "ethan", cap: -1, look: { hair: 5 } });
  assert.equal(a.sent.filter((m) => m.t === "gender").length, before);
});

test("a repeated appearance still saves the account (an earlier save may have failed)", async () => {
  const { r, connect, hello, say } = room();
  const a = connect(), b = connect();
  let saves = 0;
  r.saveLook = async () => void saves++;
  await hello(a);
  await hello(b, { cap: 1 });
  const before = a.sent.filter((m) => m.t === "gender").length;
  await say(b, { t: "gender", gender: "female", cap: 1 });
  assert.equal(a.sent.filter((m) => m.t === "gender").length, before);
  assert.equal(saves, 1);
});

test("an appearance dropped for coming too fast is answered, so the player sends it again", async () => {
  const { connect, hello, say } = room();
  const a = connect(), b = connect();
  await hello(a);
  await hello(b);
  // the "other" bucket holds 10 and hello took one: the 10th change in a burst is dropped
  for (let i = 0; i < 10; i++) await say(b, { t: "gender", gender: "female", cap: i % 5 });
  assert.equal(b.sent.filter((m) => m.t === "gender-later").length, 1);
  assert.equal(a.sent.filter((m) => m.t === "gender").length, 9);
});
