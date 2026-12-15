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
  const state = { storage, acceptWebSocket() {}, setWebSocketAutoResponse() {}, getWebSockets: () => sockets, waitUntil() {} };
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

test("global messages reach every scene and local messages stay in their scene, including history", async (t) => {
  const { r, connect, hello } = room();
  const author = connect("lobby"), nearby = connect("lobby"), away = connect("lago");
  for (const ws of [author, nearby, away]) await hello(ws);
  const send = (ws, scope, text) => r.webSocketMessage(ws, JSON.stringify({ t: "chat", scope, text }));
  await send(author, "global", "hello everyone");
  await send(author, "local", "in town");
  await send(away, "local", "at the lake");

  const lines = (ws) => ws.sent.filter((m) => m.t === "chat").map((m) => [m.scope, m.text]);
  const town = [["global", "hello everyone"], ["local", "in town"]];
  assert.deepEqual(lines(author), town);
  assert.deepEqual(lines(nearby), town);
  assert.deepEqual(lines(away), [["global", "hello everyone"], ["local", "at the lake"]]);

  // The Worker sends history during the WebSocket upgrade, before the new player says hello.
  const originalPair = globalThis.WebSocketPair;
  const originalResponse = globalThis.Response;
  t.after(() => {
    if (originalPair) globalThis.WebSocketPair = originalPair;
    else delete globalThis.WebSocketPair;
    globalThis.Response = originalResponse;
  });
  // Node's Response does not support Cloudflare's 101 upgrade response.
  globalThis.Response = class {
    constructor(body, init) { assert.equal(init.status, 101); }
  };
  const onJoin = async (scene) => {
    const ws = connect(scene);
    globalThis.WebSocketPair = class {
      constructor() { return { client: {}, server: ws }; }
    };
    await r.fetch(new Request("https://example.com/ws/" + scene, {
      headers: { Upgrade: "websocket", "X-Room": scene },
    }));
    return ws.sent.filter((m) => m.t === "history").map((m) => [m.scope, ...m.messages.map((line) => line.text)]);
  };
  assert.deepEqual(await onJoin("lobby"), town);
  assert.deepEqual(await onJoin("lago"), [["global", "hello everyone"], ["local", "at the lake"]]);
});
