// worker/today.js against a stand-in for the room: sockets with their players, and the storage.
import test from "node:test";
import assert from "node:assert/strict";
import { installToday, todayKey } from "../worker/today.js";

class FakeRoom {
  constructor(players) {
    this.sockets = players.map((p) => ({
      p: { joinedAt: 1, room: "cafe", ip: "1.1.1.1", name: p.id.toUpperCase(), color: "", key: `${p.id}-key-0123456789abcdef`, ...p },
      sent: [],
      deserializeAttachment() { return this.p; },
      send(s) { this.sent.push(JSON.parse(s)); },
    }));
    this.kept = new Map();
    const kept = this.kept;
    this.state = {
      storage: {
        get: async (k) => structuredClone(kept.get(k)),
        put: async (k, v) => void kept.set(k, structuredClone(v)),
        list: async ({ prefix }) => new Map([...kept].filter(([k]) => k.startsWith(prefix))),
        delete: async (keys) => { for (const k of [].concat(keys)) kept.delete(k); },
      },
    };
    this.muted = new Set();
  }
  openSockets() { return this.sockets.filter((w) => !w.p.left); }
  ws(id) { return this.sockets.find((w) => w.p.id === id); }
  // as the room: the connection's admin session (p.adm) must still be held
  async isAdmin(ws, p) {
    if (p.adm === "live-session") return true;
    ws.send(JSON.stringify({ t: "admin-out" }));
    return false;
  }
  spamOf(ip) { return { mutedUntil: this.muted.has(ip) ? Date.now() + 60_000 : 0 }; }
  tellMuted(ws) { ws.send(JSON.stringify({ t: "error", msg: "muted for spam" })); }
  async tagOf(ip) { return "tag-" + ip; }
  say(id, m) { const ws = this.ws(id); return this.todayMessage(ws, ws.p, { t: "today", ...m }); }
  got(id) { const ws = this.ws(id); const out = ws.sent; ws.sent = []; return out; }
}
installToday(FakeRoom, { roomOf: (p) => p.room || "lobby" });

const room = (...extra) => new FakeRoom([{ id: "a" }, { id: "b", ip: "2.2.2.2" }, { id: "town", room: "lobby" }, ...extra]);
const last = (msgs) => msgs.filter((m) => m.t === "today").at(-1);

test("a line reaches everyone in the café, marked as mine only for its writer; the town hears nothing", async () => {
  const r = room();
  await r.say("a", { text: "codando o café" });
  const a = last(r.got("a")), b = last(r.got("b"));
  assert.equal(a.lines[0].text, "codando o café");
  assert.equal(a.lines[0].mine, true);
  assert.equal(b.lines[0].mine, undefined);
  assert.equal(b.lines[0].name, "A");
  assert.deepEqual(r.got("town"), []);
});

test("refused: from another scene (silently), while muted, with a link, with a blocked word", async () => {
  const r = room();
  await r.say("town", { text: "oi" });
  assert.deepEqual(r.got("town"), []);
  assert.equal(r.kept.size, 0);
  r.muted.add("1.1.1.1");
  await r.say("a", { text: "oi" });
  assert.equal(r.got("a")[0].t, "error");
  r.muted.clear();
  await r.say("a", { text: "meu site.com" });
  await r.say("a", { text: "vendo pornhub" });
  assert.deepEqual(r.got("a").map((m) => m.t), ["error", "error"]);
  assert.equal(r.kept.size, 0);
});

test("the admin takes a line off by its id; without the admin's session nothing changes", async () => {
  const r = room({ id: "boss", adm: "live-session" });
  await r.say("a", { text: "linha" });
  const id = last(r.got("b")).lines[0].id;
  await r.say("b", { action: "remove", id, password: "anything" }); // a password is no key any more
  assert.equal(r.got("b")[0].t, "admin-out");
  assert.equal(Object.keys(r.kept.get(todayKey(Date.now()))).length, 1);
  await r.say("boss", { action: "remove", id });
  assert.deepEqual(last(r.got("a")).lines, []);
});

test("a ban takes the player's lines off; the cron drops past days", async () => {
  const r = room();
  await r.say("a", { text: "vou ser banido" });
  await r.say("b", { text: "fico" });
  await r.todayForget([r.ws("a").p]);
  assert.deepEqual(last(r.got("b")).lines.map((l) => l.text), ["fico"]);
  r.kept.set("today:2000-01-01", { x: {} });
  await r.todayCleanup();
  assert.equal(r.kept.has("today:2000-01-01"), false);
  assert.equal(r.kept.has(todayKey(Date.now())), true);
});

test("todaySendTo sends the board to a café socket only", async () => {
  const r = room();
  await r.say("a", { text: "oi" });
  r.got("a"), r.got("b");
  await r.todaySendTo(r.ws("b"));
  await r.todaySendTo(r.ws("town"));
  assert.equal(last(r.got("b")).lines.length, 1);
  assert.deepEqual(r.got("town"), []);
});

test("a malformed write changes nothing: an unknown action, or a text that isn't text", async () => {
  const r = room();
  await r.say("a", { text: "minha linha" });
  for (const m of [{ action: "unknown" }, {}, { text: 42 }, { text: { toString: 1 } }, { action: "remove" }]) await r.say("a", m);
  assert.deepEqual(Object.values(r.kept.get(todayKey(Date.now()))).map((l) => l.text), ["minha linha"]);
  await r.say("a", { text: "" });
  assert.deepEqual(r.kept.get(todayKey(Date.now())), {}, "an empty text still takes it off");
});
