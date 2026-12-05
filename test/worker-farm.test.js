// worker/farm.js against a stand-in for the room: sockets with their players, and the storage.
import test from "node:test";
import assert from "node:assert/strict";
import { installFarm } from "../worker/farm.js";
import { PLOTS } from "../src/farm-layout.js";

class FakeRoom {
  constructor(players) {
    this.sockets = players.map((p) => ({
      p: { joinedAt: 1, room: "fazenda", x: PLOTS[0].x, z: PLOTS[0].z, name: p.id.toUpperCase(), ip: p.id, key: p.id.repeat(20), ...p },
      sent: [],
      deserializeAttachment() { return this.p; },
      send(s) { this.sent.push(JSON.parse(s)); },
    }));
    this.kept = new Map();
    this.state = { storage: { get: async (k) => structuredClone(this.kept.get(k)), put: async (k, v) => void this.kept.set(k, structuredClone(v)) } };
  }
  openSockets() { return this.sockets; }
  async tagOf(ip) { return "tag-" + ip; }
  ws(id) { return this.sockets.find((w) => w.p.id === id); }
  say(id, m) { const ws = this.ws(id); return this.farmMessage(ws, ws.p, { t: "farm", ...m }); }
  got(id) { const ws = this.ws(id); const out = ws.sent; ws.sent = []; return out; }
}
installFarm(FakeRoom, { roomOf: (p) => p.room || "lobby" });

const room = (...extra) => new FakeRoom([{ id: "a" }, { id: "b" }, ...extra]);

test("a planting reaches the farm only, each browser told whether the bed is its own", async () => {
  const r = room({ id: "town", room: "lobby" });
  await r.say("a", { action: "plant", plot: 0, crop: "carrot" });
  const [a] = r.got("a"),
    b = r.got("b");
  assert.equal(a.plots[0].mine, true);
  assert.equal(a.plots.length, 12);
  assert.equal(b[0].plots[0].mine, false);
  assert.deepEqual(b[1], { t: "farm-did", id: "a", action: "plant", crop: "carrot" });
  assert.deepEqual(r.got("town"), []);
});

test("nothing private leaves the room", async () => {
  const r = room();
  await r.say("a", { action: "plant", plot: 0, crop: "carrot" });
  const text = JSON.stringify([r.got("a"), r.got("b")]);
  const stored = r.kept.get("farm")[0];
  assert.ok(stored.owner && !text.includes(stored.owner) && !text.includes(stored.ip));
  assert.ok(!text.includes(r.ws("a").p.key));
});

test("two planting the same bed at once: one wins, the other is told", async () => {
  const r = room();
  await Promise.all([r.say("a", { action: "plant", plot: 0, crop: "carrot" }), r.say("b", { action: "plant", plot: 0, crop: "sunflower" })]);
  assert.equal(r.kept.get("farm")[0].name, "A");
  assert.ok(r.got("b").some((m) => m.t === "farm-error"));
});

test("refused from far away, another scene or without a key, and nothing is kept", async () => {
  const r = room({ id: "far", x: 20, z: 0 }, { id: "town", room: "lobby" }, { id: "anon", key: undefined });
  for (const id of ["far", "town", "anon"]) await r.say(id, { action: "plant", plot: 0, crop: "carrot" });
  assert.equal(r.kept.get("farm"), undefined);
  assert.equal(r.got("far")[0].t, "farm-error");
  assert.deepEqual(r.got("town"), []);
});

test("a bed number or crop that isn't what it should be is refused, not thrown", async () => {
  const r = room();
  await r.say("a", { action: "plant", plot: { toString: 1 }, crop: "carrot" });
  await r.say("a", { action: "plant", plot: 0, crop: ["carrot"] });
  assert.equal(r.kept.get("farm"), undefined);
  assert.equal(r.got("a").filter((m) => m.t === "farm-error").length, 2);
});

test("a bed is still yours after coming back on a new connection", async () => {
  const r = room();
  await r.say("a", { action: "plant", plot: 0, crop: "carrot" });
  r.ws("a").p.id = "a2";
  r.got("a2");
  await r.farmJoin(r.ws("a2"));
  assert.equal(r.got("a2")[0].plots[0].mine, true);
});
