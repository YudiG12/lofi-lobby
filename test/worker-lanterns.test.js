// worker/lanterns.js against a stand-in for the room: sockets with their players, and the storage.
import test from "node:test";
import assert from "node:assert/strict";
import { installLanterns } from "../worker/lanterns.js";
import { LANTERN_MS, MAX_LANTERNS, PER_IP } from "../src/lantern-rules.js";
import { POND } from "../src/town-pond.js";

const SHORE = { x: 0, z: POND.keep.z0 - 2 }; // the road in front of the town's pond

class FakeRoom {
  constructor(players) {
    this.sockets = players.map((p) => ({
      p: { joinedAt: 1, room: "lobby", ...SHORE, seat: -1, name: p.id.toUpperCase(), ip: p.id, key: "key-" + p.id, ...p },
      sent: [],
      readyState: 1,
      deserializeAttachment() { return this.p; },
      send(s) { this.sent.push(JSON.parse(s)); },
    }));
    this.kept = new Map();
    this.state = { storage: { get: async (k) => structuredClone(this.kept.get(k)), put: async (k, v) => void this.kept.set(k, structuredClone(v)) } };
  }
  openSockets() { return this.sockets; }
  async tagOf(ip) { return "tag-" + ip; }
  ws(id) { return this.sockets.find((w) => w.p.id === id); }
  say(id, m) {
    const ws = this.ws(id);
    // what the room's own `say` does: to the players of the same scene
    const toScene = (msg) => this.sockets.filter((w) => w.p.room === ws.p.room).forEach((w) => w.send(JSON.stringify(msg)));
    return this.lanternMessage(ws, ws.p, { t: "lantern", ...m }, toScene);
  }
  got(id) { const ws = this.ws(id); const out = ws.sent; ws.sent = []; return out; }
}
installLanterns(FakeRoom, { roomOf: (p) => p.room || "lobby" });

test("a lantern let go by the pond reaches its scene, from where the room has the player", async () => {
  const r = new FakeRoom([{ id: "a" }, { id: "b" }, { id: "lake", room: "lago", x: -6, z: -2 }]);
  await r.say("a", { wish: 2, x: 999, z: 999 }); // a position sent with it is ignored
  const [m] = r.got("b");
  assert.equal(m.t, "lantern");
  assert.equal(m.lantern.wish, 2);
  assert.equal(m.lantern.name, "A");
  assert.deepEqual([m.lantern.x, m.lantern.z], [SHORE.x, SHORE.z]);
  assert.ok(m.lantern.dz > 0.9, "out over the water");
  assert.equal(r.got("a")[0].t, "lantern", "the one who let it go sees it too");
  assert.deepEqual(r.got("lake"), [], "the Lago doesn't");
});

test("refused: away from the water, seated, in the farm, and a wish not on the list", async () => {
  const r = new FakeRoom([
    { id: "road", z: 0 },
    { id: "seated", seat: 3 },
    { id: "farm", room: "fazenda" },
    { id: "typed" },
    { id: "nokey", key: undefined },
  ]);
  for (const id of ["road", "seated", "farm", "nokey"]) {
    await r.say(id, { wish: 0 });
    assert.equal(r.got(id)[0].t, "lantern-no", id);
  }
  for (const wish of [-1, 99, "my own words", 1.5, null]) await r.say("typed", { wish });
  assert.deepEqual(r.got("typed").map((m) => m.t), Array(5).fill("lantern-no"));
  assert.equal(r.kept.get("lanterns"), undefined);
});

test("one lantern in the air per player, a couple per IP, and again once it faded", async () => {
  const r = new FakeRoom([{ id: "a" }, { id: "a-again", key: "key-a", ip: "elsewhere" }, { id: "a2", ip: "a" }, { id: "a3", ip: "a" }, { id: "b" }]);
  await r.say("a", { wish: 0 });
  await r.say("a-again", { wish: 1 }); // the same browser, from another connection
  assert.match(r.got("a-again").at(-1).msg, /still in the air/);
  await r.say("a2", { wish: 1 }); // someone else in the same house
  await r.say("a3", { wish: 1 });
  assert.equal(PER_IP, 2);
  assert.match(r.got("a3").at(-1).msg, /connection/);
  await r.say("b", { wish: 1 });
  assert.equal(r.kept.get("lanterns").lobby.length, 3);
  // a room that slept or restarted still knows: it reads what is kept
  const saved = r.kept.get("lanterns");
  saved.lobby[0].at -= LANTERN_MS;
  r.kept.set("lanterns", saved);
  const fresh = new FakeRoom([{ id: "a" }]);
  fresh.kept = r.kept;
  await fresh.say("a", { wish: 2 });
  assert.equal(fresh.got("a").at(-1).t, "lantern", "free again once the first one faded");
});

test("nothing about the owner leaves the room", async () => {
  const r = new FakeRoom([{ id: "a" }, { id: "b" }]);
  await r.say("a", { wish: 0 });
  await r.lanternsJoin(r.ws("b"), "lobby");
  const sent = JSON.stringify([r.got("a"), r.got("b")]);
  const kept = r.kept.get("lanterns").lobby[0];
  assert.ok(kept.owner && kept.tag);
  assert.ok(!sent.includes(kept.owner) && !sent.includes(kept.tag) && !sent.includes("key-a"));
});

test("a scene's sky holds a few at once, and the ones that faded make room", async () => {
  const players = Array.from({ length: MAX_LANTERNS + 1 }, (_, i) => ({ id: "p" + i }));
  const r = new FakeRoom(players);
  await Promise.all(players.map((p) => r.say(p.id, { wish: 0 })));
  assert.equal(r.kept.get("lanterns").lobby.length, MAX_LANTERNS);
  assert.ok(r.got("p" + MAX_LANTERNS).some((m) => m.t === "lantern-no"));
  const saved = r.kept.get("lanterns");
  saved.lobby[0].at -= LANTERN_MS;
  r.kept.set("lanterns", saved);
  await r.say("p" + MAX_LANTERNS, { wish: 3 });
  assert.equal(r.kept.get("lanterns").lobby.length, MAX_LANTERNS);
});

test("a player gone while the request waited lets nothing go", async () => {
  const r = new FakeRoom([{ id: "a" }, { id: "b" }]);
  const ws = r.ws("a");
  const pending = r.say("a", { wish: 0 });
  ws.readyState = 3; // closed (kicked, or left) before its turn came
  await pending;
  assert.equal(r.kept.get("lanterns"), undefined);
  assert.deepEqual(r.got("b"), []);
});

test("a request checks the player again when its turn comes: seated or moved away, nothing goes", async () => {
  const r = new FakeRoom([{ id: "a" }, { id: "b" }]);
  const ws = r.ws("a");
  const sent = { ...ws.p };
  const pending = r.lanternMessage(ws, sent, { t: "lantern", wish: 0 }, () => {});
  ws.p = { ...ws.p, x: 0, z: 0 }; // sent to the spawn while the request waited
  await pending;
  assert.equal(r.kept.get("lanterns"), undefined);
  assert.equal(r.got("a").at(-1).t, "lantern-no");
});

test("the faded ones leave storage when someone arrives", async () => {
  const r = new FakeRoom([{ id: "a" }, { id: "new" }]);
  await r.say("a", { wish: 0 });
  const saved = r.kept.get("lanterns");
  saved.lobby[0].at -= LANTERN_MS;
  r.kept.set("lanterns", saved);
  r.state.storage.delete = async (k) => void r.kept.delete(k);
  await r.lanternsJoin(r.ws("new"), "lobby");
  assert.equal(r.kept.get("lanterns"), undefined, "nothing kept once all faded");
});

test("whoever arrives sees the ones in the air in their scene", async () => {
  const r = new FakeRoom([{ id: "a" }, { id: "new" }, { id: "farmer", room: "fazenda" }]);
  await r.say("a", { wish: 4 });
  r.got("new");
  await r.lanternsJoin(r.ws("new"), "lobby");
  const [m] = r.got("new");
  assert.equal(m.t, "lanterns");
  assert.equal(m.list[0].wish, 4);
  await r.lanternsJoin(r.ws("farmer"), "fazenda");
  assert.deepEqual(r.got("farmer"), [], "nothing for a scene with no water");
});
