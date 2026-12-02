// worker/song-queue.js against a stand-in for the room: sockets with their players, the storage,
// the alarm and the admin password check. Time is the room's own clock, moved by hand.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { installSongQueue, MAX_SECONDS, PER_ACCOUNT, REQUEST_MS, ABSENT_MS, IP_MAX, IP_WINDOW_MS, MAX_TRACKED, MAX_TRACKED_IPS } from "../worker/song-queue.js";

let clock = 1_700_000_000_000; // a fixed wall clock: the queue works on Date.now(), like the radio does
const tick = (ms) => { clock += ms; return clock; };

class FakeRoom {
  // `kept` may be shared between instances: a second room over the same storage is how a room that
  // slept (or hibernated and came back) looks to the queue.
  constructor(players = [], kept = new Map()) {
    this.sockets = players.map((p, i) => ({
      readyState: 1,
      p: { id: "s" + i, name: "TRAINER", ip: "10.0.0." + (i + 1), joinedAt: 1, ...p },
      sent: [],
      deserializeAttachment() { return this.p; },
      send(s) { this.sent.push(JSON.parse(s)); },
    }));
    let alarm = null;
    this.state = {
      storage: {
        get: async (k) => structuredClone(kept.get(k)),
        put: async (k, v) => void kept.set(k, structuredClone(v)),
        getAlarm: async () => alarm,
        setAlarm: async (at) => { alarm = at; },
      },
    };
    this.alarmAt = () => alarm;
  }
  openSockets() { return this.sockets.filter((ws) => ws.readyState === 1 && !ws.p.left); }
  socketsOf(n) { return this.openSockets().filter((ws) => ws.deserializeAttachment()?.acct === n); }
  ws(id) { return this.sockets.find((w) => w.p.id === id); }
  async checkAdmin(ip, password) {
    return password === "secret" ? { ok: true } : { ok: false, msg: "invalid admin password" };
  }
  // the room's HMAC tag of an address (Room.tagOf): a fixed stand-in of the same shape, so a test
  // can look for a raw IP in storage and never find one
  async tagOf(ip) {
    return createHash("sha256").update("tag:" + ip).digest("hex").slice(0, 4);
  }
  async say(id, m) {
    const ws = this.ws(id);
    return this.songQueueMessage(ws, ws.p, { t: "song-queue", ...m });
  }
  sent(id) { return [...this.ws(id).sent]; } // read without taking the messages away
  got(id) { const ws = this.ws(id); const out = ws.sent; ws.sent = []; return out; } // drain
  // the last snapshot `id` was sent, or null
  snap(id) { return this.sent(id).filter((m) => m.t === "song-queue" && !m.kind).at(-1) || null; }
  errors(id) { return this.sent(id).filter((m) => m.kind === "error"); }
}
installSongQueue(FakeRoom);

// The room asks YouTube's public oEmbed for the real title; the tests answer it from here, and a
// test that cares about the answer wraps fetch itself with t.mock.method (404, a failure, a body).
globalThis.fetch = async () => new Response(JSON.stringify({ title: "lofi beats" }), { status: 200 });

const V1 = "x6ujm9B-vAc";
const V2 = "dQw4w9WgXcQ";
const LINK = (v) => `https://youtu.be/${v}`;
// one logged-in player per account, each with an ip of their own unless said otherwise
const room = (...players) =>
  new FakeRoom(players.map((p, i) => ({ id: p.id, acct: i + 1, name: p.id.toUpperCase(), ip: "10.0.0." + (i + 1), ...p })));
const guest = (id) => ({ id, acct: null, name: id.toUpperCase(), ip: "10.9.9.9" });

test("a request becomes the current song for everyone, and it is only ever mine for its owner", async (t) => {
  t.mock.method(Date, "now", () => clock);
  const r = room({ id: "a" }, { id: "b" });
  await r.say("a", { action: "add", url: LINK(V1), title: "lofi beats" });
  const mine = r.snap("a"), theirs = r.snap("b");
  assert.equal(mine.current.videoId, V1);
  assert.equal(mine.current.title, "lofi beats");
  assert.equal(mine.current.name, "A");
  assert.equal(mine.current.at, clock);
  assert.equal(mine.current.seconds, MAX_SECONDS);
  assert.equal(mine.current.mine, true);
  assert.deepEqual(mine.waiting, []);
  assert.equal(theirs.current.mine, false, "the same song is nobody else's");
  assert.deepEqual(theirs.waiting, []);
  assert.deepEqual(Object.keys(mine.limits).sort(), ["everySeconds", "maxSeconds", "maxWaiting", "perAccount"]);
  assert.deepEqual(r.errors("a"), []);
});

test("a guest watches the queue but cannot ask for a song", async (t) => {
  t.mock.method(Date, "now", () => clock);
  const r = new FakeRoom([guest("v"), { id: "a", acct: 1 }]);
  await r.say("v", { action: "add", url: LINK(V1) });
  assert.deepEqual(r.errors("v").map((e) => [e.code, e.action]), [["login-required", "add"]]);
  assert.equal((await r.songQueueLoad()).current, null);
});

test("only a real YouTube video id is accepted", async (t) => {
  t.mock.method(Date, "now", () => clock);
  const r = room({ id: "a" });
  for (const url of ["https://evil.com/watch?v=" + V1, "not a link", "https://www.youtube.com/", "", 42, null, "https://user:pass@youtu.be/" + V1]) {
    r.got("a");
    await r.say("a", { action: "add", url });
    assert.deepEqual(r.errors("a").map((e) => [e.code, e.action]), [["invalid-link", "add"]], String(url));
  }
  await r.say("a", { action: "add", url: V1 }); // the bare id, pasted on its own
  assert.equal(r.snap("a").current.videoId, V1);
});

test("2 waiting per account, shared by every tab of that account", async (t) => {
  t.mock.method(Date, "now", () => clock);
  const r = room({ id: "a1", acct: 7 }, { id: "a2", acct: 7 }, { id: "a3", acct: 7 });
  for (const tab of ["a1", "a2", "a3"]) {
    await r.say(tab, { action: "add", url: LINK(V1) });
    tick(REQUEST_MS); // past the one-request-per-account gap: only the limit may still refuse
    assert.deepEqual(r.errors(tab).map((e) => e.code), [], tab);
  }
  const s = await r.songQueueLoad();
  assert.equal(s.current.by, 7, "the first one started playing");
  assert.equal(s.waiting.length, PER_ACCOUNT, "and 2 more are waiting");
  assert.ok(s.waiting.every((x) => x.by === 7), "all three tabs spend the same budget");
  await r.say("a3", { action: "add", url: LINK(V2) });
  assert.deepEqual(r.errors("a3").map((e) => [e.code, e.action]), [["limit-reached", "add"]], "a 4th song, same account");
});

test("the song already playing is not one of the 2 slots", async (t) => {
  t.mock.method(Date, "now", () => clock);
  const r = room({ id: "a" });
  await r.say("a", { action: "add", url: LINK(V1) });
  tick(REQUEST_MS);
  await r.say("a", { action: "add", url: LINK(V2) });
  tick(REQUEST_MS);
  await r.say("a", { action: "add", url: LINK(V1) });
  const s = await r.songQueueLoad();
  assert.equal(s.current.videoId, V1);
  assert.equal(s.waiting.length, PER_ACCOUNT);
  tick(REQUEST_MS);
  await r.say("a", { action: "add", url: LINK(V2) });
  assert.deepEqual(r.errors("a").map((e) => [e.code, e.action]), [["limit-reached", "add"]]);
});

test("the room ends a song at its 8 minute slot by itself and starts the next one", async (t) => {
  t.mock.method(Date, "now", () => clock);
  const r = room({ id: "a" }, { id: "b" });
  await r.say("a", { action: "add", url: LINK(V1) });
  await r.say("b", { action: "add", url: LINK(V2) });
  assert.deepEqual(r.snap("b").waiting.map((x) => x.videoId), [V2]);
  const end = clock + MAX_SECONDS * 1000;
  await r.songQueueSweep(end); // what the room's alarm does at the end of the slot
  const s = await r.songQueueLoad();
  assert.equal(s.current.videoId, V2, "the next song started");
  assert.equal(s.current.at, end);
  assert.deepEqual(s.waiting, []);
  assert.equal(r.snap("b").current.videoId, V2, "the room told everyone");
});

test("the requester's own browser shortens the slot; anybody else's report changes nothing", async (t) => {
  t.mock.method(Date, "now", () => clock);
  const r = room({ id: "a" }, { id: "b" }, { id: "c" });
  await r.say("a", { action: "add", url: LINK(V1) });
  const id = (await r.songQueueLoad()).current.id;
  await r.say("b", { action: "duration", id, seconds: 12 });
  await r.say("b", { action: "ended", id });
  await r.say("c", { action: "error", id });
  let s = await r.songQueueLoad();
  assert.equal(s.current.seconds, MAX_SECONDS, "a stranger cannot shorten it");
  assert.equal(s.current.at, clock, "and cannot end it");
  await r.say("a", { action: "duration", id, seconds: 9999 });
  assert.equal((await r.songQueueLoad()).current.seconds, MAX_SECONDS, "clamped to the room's slot");
  await r.say("a", { action: "duration", id, seconds: 42 });
  assert.equal((await r.songQueueLoad()).current.seconds, 42, "its own report, inside the slot");
  await r.say("a", { action: "duration", id, seconds: 1 });
  assert.equal((await r.songQueueLoad()).current.seconds, 10, "never below the floor");
});

test("a song can only be reported over after 10 seconds, and then the next one starts", async (t) => {
  t.mock.method(Date, "now", () => clock);
  const r = room({ id: "a" }, { id: "b" });
  await r.say("a", { action: "add", url: LINK(V1) });
  await r.say("b", { action: "add", url: LINK(V2) });
  const id = (await r.songQueueLoad()).current.id;
  await r.say("a", { action: "ended", id });
  assert.equal((await r.songQueueLoad()).current.videoId, V1, "too early to be over");
  tick(10_000);
  await r.say("a", { action: "error", id });
  const s = await r.songQueueLoad();
  assert.equal(s.current.videoId, V2, "the reported one is gone and the next is playing");
  assert.equal(s.current.at, clock);
  assert.equal(r.snap("b").current.videoId, V2, "everyone was told");
});

test("a wrong id, somebody else's song or an unknown action is answered with nothing", async (t) => {
  t.mock.method(Date, "now", () => clock);
  const r = room({ id: "a" });
  await r.say("a", { action: "add", url: LINK(V1) });
  const id = (await r.songQueueLoad()).current.id;
  await r.say("a", { action: "ended", id: "nope" });
  await r.say("a", { action: "duration", id: "nope", seconds: 5 });
  await r.say("a", { action: "bogus" });
  assert.deepEqual(r.errors("a"), [], "not somebody else's business to answer about");
  assert.equal((await r.songQueueLoad()).current.seconds, MAX_SECONDS);
});

test("you remove your own song; another player's is not yours", async (t) => {
  t.mock.method(Date, "now", () => clock);
  const r = room({ id: "a" }, { id: "b" });
  await r.say("a", { action: "add", url: LINK(V1) });
  tick(REQUEST_MS);
  await r.say("a", { action: "add", url: LINK(V2) });
  const waiting = (await r.songQueueLoad()).waiting[0];
  r.got("b");
  await r.say("b", { action: "remove", id: waiting.id });
  assert.deepEqual(r.errors("b").map((e) => [e.code, e.action]), [["gone", "remove"]]);
  assert.equal((await r.songQueueLoad()).waiting.length, 1, "still there");
  await r.say("a", { action: "remove", id: waiting.id });
  assert.equal((await r.songQueueLoad()).waiting.length, 0, "the owner's removal went through");
  await r.say("a", { action: "remove", id: "nope" });
  assert.deepEqual(r.errors("a").map((e) => e.code), ["gone"]);
});

test("the admin removes anyone's song with the password, and a logged-in admin without one", async (t) => {
  t.mock.method(Date, "now", () => clock);
  const r = room({ id: "a" }, { id: "admin", admin: true }, { id: "rando" });
  await r.say("a", { action: "add", url: LINK(V1) });
  const id = (await r.songQueueLoad()).current.id;
  r.got("rando");
  await r.say("rando", { action: "remove", id, password: "wrong" });
  assert.deepEqual(r.errors("rando").map((e) => [e.code, e.action]), [["not-admin", "remove"]]);
  assert.ok((await r.songQueueLoad()).current, "the song is still playing");
  await r.say("rando", { action: "remove", id, password: "secret" });
  assert.equal((await r.songQueueLoad()).current, null, "the right password alone is enough");
  tick(REQUEST_MS);
  await r.say("a", { action: "add", url: LINK(V1) });
  await r.say("admin", { action: "remove", id: (await r.songQueueLoad()).current.id });
  assert.equal((await r.songQueueLoad()).current, null, "an admin session needs no password again");
});

test("one request per account a minute apart, and one IP behind them as a second barrier", async (t) => {
  t.mock.method(Date, "now", () => clock);
  const a = room({ id: "a" });
  await a.say("a", { action: "add", url: LINK(V1) });
  await a.say("a", { action: "add", url: LINK(V1) });
  assert.deepEqual(a.errors("a").map((e) => [e.code, e.action]), [["rate-limited", "add"]]);
  a.got("a");
  tick(REQUEST_MS);
  await a.say("a", { action: "add", url: LINK(V1) });
  assert.deepEqual(a.errors("a"), [], "the same account, past the gap");

  // 7 players behind one IP (a flat, a NAT, a bot with accounts): each account is inside its own
  // limit, so only the shared IP can say no
  const flat = room(...Array.from({ length: IP_MAX + 1 }, (_, i) => ({ id: "p" + i, ip: "7.7.7.7" })));
  for (let i = 0; i < IP_MAX; i++) {
    await flat.say("p" + i, { action: "add", url: LINK(V1) });
    assert.deepEqual(flat.errors("p" + i), [], "request " + (i + 1));
  }
  await flat.say("p" + IP_MAX, { action: "add", url: LINK(V1) });
  assert.deepEqual(flat.errors("p" + IP_MAX).map((e) => [e.code, e.action]), [["rate-limited", "add"]]);
});

test("the requester disappearing for 15s ends its turn and drops what it had waiting", async (t) => {
  t.mock.method(Date, "now", () => clock);
  const r = room({ id: "a" }, { id: "b" });
  await r.say("a", { action: "add", url: LINK(V1) });
  tick(REQUEST_MS);
  await r.say("a", { action: "add", url: LINK(V2) });
  r.got("b");
  r.ws("a").p.left = true; // the tab closed: no connection of that account any more
  await r.songQueueSweep(clock + 1_000);
  assert.ok((await r.songQueueLoad()).current, "still its turn for a moment");
  await r.songQueueSweep(clock + 1_000 + ABSENT_MS + 1);
  const s = await r.songQueueLoad();
  assert.equal(s.current, null, "nobody left to report on it");
  assert.deepEqual(s.waiting, [], "and what it was waiting for is gone too");
  assert.equal(r.snap("b").current, null, "the room goes back to the radio");
});

test("an account with another tab open keeps its turn", async (t) => {
  t.mock.method(Date, "now", () => clock);
  const r = room({ id: "a1", acct: 4 }, { id: "a2", acct: 4 });
  await r.say("a1", { action: "add", url: LINK(V1) });
  r.ws("a1").p.left = true; // one tab closed, but the account is still here
  await r.songQueueGone(4); // the leave hook fires for the account, and finds its other tab
  assert.equal((await r.songQueueLoad()).absentSince, 0, "one tab of many is not the owner leaving");
  await r.songQueueSweep(clock + ABSENT_MS + 60_000);
  assert.ok((await r.songQueueLoad()).current, "the other tab is listening");
  r.ws("a2").p.left = true; // now the last connection of the account
  await r.songQueueGone(4);
  assert.equal((await r.songQueueLoad()).absentSince, clock, "the grace starts only with the last one");
});

test("the owner closing the tab starts its 15s right away, and a refresh cancels it", async (t) => {
  t.mock.method(Date, "now", () => clock);
  const r = room({ id: "a" }, { id: "b" });
  await r.say("a", { action: "add", url: LINK(V1) });
  r.got("b");
  r.ws("a").p.left = true; // Room.leave marks the player as gone first
  await r.songQueueGone(1); // ...then calls this, next to the cat ride and the friends' presence
  assert.equal((await r.songQueueLoad()).absentSince, clock, "the grace starts at the disconnect");
  assert.equal(r.alarmAt(), clock + ABSENT_MS, "the room wakes up exactly for the end of it");
  r.ws("a").p.left = false; // back before the 15s: a refresh or a second tab
  await r.songQueueSweep(clock + ABSENT_MS);
  assert.ok((await r.songQueueLoad()).current, "still its turn, the grace was cancelled");
  r.ws("a").p.left = true;
  await r.songQueueGone(1);
  await r.songQueueSweep(clock + ABSENT_MS); // the alarm rings 15s after the tab closed
  const s = await r.songQueueLoad();
  assert.equal(s.current, null, "the song is over exactly then");
  assert.equal(r.snap("b").current, null, "and the room went back to the radio");
});

test("get answers only the one who asked, with their own view", async (t) => {
  t.mock.method(Date, "now", () => clock);
  const r = room({ id: "a" }, { id: "b" });
  await r.say("a", { action: "add", url: LINK(V1) });
  r.got("a"); r.got("b");
  await r.say("b", { action: "get" });
  assert.equal(r.snap("b").current.videoId, V1);
  assert.deepEqual(r.got("a"), [], "nobody else hears about it");
});

test("a joining player gets the room as it is, through their own socket only", async (t) => {
  t.mock.method(Date, "now", () => clock);
  const r = room({ id: "a" }, { id: "late" });
  await r.say("a", { action: "add", url: LINK(V1) });
  r.got("a");
  await r.songQueueJoin(r.ws("late"), clock + 5_000);
  const snap = r.snap("late");
  assert.equal(snap.current.videoId, V1);
  assert.equal(snap.current.at, clock, "the position is still where the room started it");
  assert.deepEqual(r.got("a"), [], "the others are not sent it again");
});

test("the title is YouTube's answer, cleaned: cut to 100, bad words filtered, the client's own ignored", async (t) => {
  t.mock.method(Date, "now", () => clock);
  const r = room({ id: "a" });
  let answer = () => new Response(JSON.stringify({ title: "x".repeat(300) }), { status: 200 });
  t.mock.method(globalThis, "fetch", async () => answer());
  await r.say("a", { action: "add", url: LINK(V1), title: "a title the client made up" });
  assert.equal(r.snap("a").current.title.length, 100, "100 characters, and not the one the client sent");
  tick(REQUEST_MS);
  answer = () => new Response(JSON.stringify({ title: "a nice song with a fuck in it" }), { status: 200 });
  await r.say("a", { action: "add", url: LINK(V2) });
  assert.equal((await r.songQueueLoad()).waiting[0].title, "a nice song with a lobba in it");
  tick(REQUEST_MS);
  answer = () => new Response(JSON.stringify({ title: "mixed\u202Etitle\u2060with\u2061controls" }), { status: 200 });
  await r.say("a", { action: "add", url: LINK(V1) });
  assert.equal((await r.songQueueLoad()).waiting.at(-1).title, "mixedtitlewithcontrols", "bidi and zero-width dropped");
});

test("no answer from YouTube leaves the fallback link as the title", async (t) => {
  t.mock.method(Date, "now", () => clock);
  t.mock.method(globalThis, "fetch", async () => { throw new Error("youtube is unreachable"); });
  const r = room({ id: "a" });
  await r.say("a", { action: "add", url: LINK(V1) });
  assert.equal(r.snap("a").current.title, "youtu.be/" + V1, "a timeout is not a reason to refuse the song");
  assert.deepEqual(r.errors("a"), []);
});

test("a video YouTube says is not there is refused, and still costs the request", async (t) => {
  t.mock.method(Date, "now", () => clock);
  t.mock.method(globalThis, "fetch", async () => new Response("Not Found", { status: 404 }));
  const r = room({ id: "a" });
  await r.say("a", { action: "add", url: LINK(V1) });
  assert.deepEqual(r.errors("a").map((e) => [e.code, e.action]), [["unavailable", "add"]]);
  assert.equal((await r.songQueueLoad()).current, null, "nothing was queued");
  r.got("a");
  await r.say("a", { action: "add", url: LINK(V2) });
  assert.deepEqual(r.errors("a").map((e) => e.code), ["rate-limited"], "the refused one still counted");
});

test("what the rate limit remembers is trimmed: no raw IP stored, stale entries and a size cap", async (t) => {
  t.mock.method(Date, "now", () => clock);
  const r = room({ id: "a" });
  await r.say("a", { action: "add", url: LINK(V1) });
  const one = await r.state.storage.get("song-queue");
  const oneIps = await r.state.storage.get("song-queue-ip");
  assert.ok(!JSON.stringify(one).includes(r.ws("a").p.ip), "no raw IP in the queue's own value");
  assert.ok(!JSON.stringify(oneIps).includes(r.ws("a").p.ip), "nor under its own key");
  assert.equal(Object.keys(oneIps).length, 1, "the bucket is under the tag of the address");
  // a value that has been growing for a long time: accounts past their gap, buckets past their
  // minute, and more of both than the room is willing to keep (plus an `ips`/`ipts` an older
  // deploy left inside the queue's own value, from before the IP buckets had their own key)
  const seeded = {
    current: null, waiting: [], absentSince: 0,
    last: { ...Object.fromEntries(Array.from({ length: 600 }, (_, i) => ["acct" + i, clock])), stale: clock - REQUEST_MS - 1 },
    ips: { "1.1.1.1": [clock], "2.2.2.2": [clock - IP_WINDOW_MS - 1] },
    ipts: { abcd: [clock] },
  };
  await r.state.storage.put("song-queue", seeded);
  const seededIps = {
    abcd: [clock, clock - IP_WINDOW_MS - 1],
    dead: [clock - IP_WINDOW_MS - 1],
    ...Object.fromEntries(Array.from({ length: 80 }, (_, i) => ["h" + i, [clock - i]])),
  };
  await r.state.storage.put("song-queue-ip", seededIps);
  await r.songQueueSweep(clock + 1);
  const raw = await r.state.storage.get("song-queue");
  const rawIps = await r.state.storage.get("song-queue-ip");
  assert.equal(raw.ips, undefined, "the ips an older deploy stored are gone");
  assert.equal(raw.ipts, undefined, "and the ipts an older deploy stored inside the queue value, too");
  assert.equal(raw.last.stale, undefined, "an account past the gap is forgotten");
  assert.equal(Object.keys(raw.last).length, MAX_TRACKED, "and the account map stops growing at the cap");
  assert.deepEqual(rawIps.dead, undefined, "a bucket past its minute is forgotten");
  assert.equal(rawIps.abcd.length, 1, "the still-valid stamps of a bucket stay");
  assert.equal(Object.keys(rawIps).length, MAX_TRACKED_IPS, "and the bucket map is capped too");
  assert.ok(JSON.stringify(raw).length < 128 * 1024, "the queue's own value well inside one Durable Object value");
  assert.ok(JSON.stringify(rawIps).length < 128 * 1024, "and its own IP-bucket value too");
  tick(IP_WINDOW_MS + 1);
  await r.songQueueSweep(clock);
  assert.deepEqual(await r.songQueueIpLoad(), {}, "the buckets empty themselves in the window");
});

test("the per-IP barrier is stored under a tag, under its own key, and still says no after the room sleeps", async (t) => {
  t.mock.method(Date, "now", () => clock);
  const kept = new Map(); // the storage two rooms share: the second one is the room waking up again
  const flat = new FakeRoom(
    Array.from({ length: IP_MAX }, (_, i) => ({ id: "p" + i, acct: i + 1, name: "P" + i, ip: "7.7.7.7" })),
    kept,
  );
  for (let i = 0; i < IP_MAX; i++) await flat.say("p" + i, { action: "add", url: LINK(V1) });
  const raw = await flat.state.storage.get("song-queue");
  const rawIps = await flat.state.storage.get("song-queue-ip");
  assert.ok(!JSON.stringify(raw).includes("7.7.7.7"), "the address itself is never written to the queue's value");
  assert.ok(raw.ipts === undefined, "and the buckets do not live inside the queue's value at all");
  assert.ok(!JSON.stringify(rawIps).includes("7.7.7.7"), "nor under its own key");
  assert.equal(Object.keys(rawIps).length, 1, "one bucket for the one address, under its own storage key");
  // a fresh FakeRoom over the same `kept` map stands in for the Durable Object restarting (an
  // eviction or a redeploy): the bucket must come from storage, not from anything held in memory
  const awake = new FakeRoom([{ id: "late", acct: 99, name: "LATE", ip: "7.7.7.7" }], kept);
  await awake.say("late", { action: "add", url: LINK(V2) });
  assert.deepEqual(awake.errors("late").map((e) => [e.code, e.action]), [["rate-limited", "add"]],
    "a fresh room over the same storage still refuses the 7th request of the minute");
});

test("only one oEmbed fetch is in flight per account, even if two `add`s arrive back to back", async (t) => {
  t.mock.method(Date, "now", () => clock);
  let fetches = 0;
  const held = [];
  t.mock.method(globalThis, "fetch", () => { fetches++; return new Promise((res) => held.push(res)); });
  const r = room({ id: "a" });
  const first = r.say("a", { action: "add", url: LINK(V1) });
  await new Promise((done) => setImmediate(done)); // the first add is out asking YouTube
  const second = r.say("a", { action: "add", url: LINK(V2) });
  await second; // the guard answers this one straight away, without ever calling fetch
  assert.equal(fetches, 1, "the second add never asked YouTube itself");
  assert.deepEqual(r.errors("a").map((e) => [e.code, e.action]), [["rate-limited", "add"]],
    "told to wait instead, the same as the account's own rate limit would say");
  held[0]({ ok: true, status: 200, json: async () => ({ title: "Song" }) });
  await first;
  assert.equal((await r.songQueueLoad()).current?.videoId, V1, "the first add still went through");
});

test("a player joining is not held up by a title lookup still running", async (t) => {
  t.mock.method(Date, "now", () => clock);
  const held = []; // the resolvers of the two YouTube lookups, answered only when this test says so
  t.mock.method(globalThis, "fetch", () => new Promise((res) => held.push(res)));
  const r = room({ id: "a" }, { id: "b" }, { id: "late" });
  const adds = [
    r.say("a", { action: "add", url: LINK(V1) }),
    r.say("b", { action: "add", url: LINK(V2) }),
  ];
  await new Promise((done) => setImmediate(done)); // both lookups are out there now
  assert.equal(held.length, 2, "two adds are waiting on YouTube");
  await r.songQueueWelcome(r.ws("late"), clock); // what the connection code awaits on a join
  assert.ok(r.snap("late"), "the join answered while both lookups were still pending");
  for (const res of held) res(new Response(JSON.stringify({ title: "slow but fine" }), { status: 200 }));
  await Promise.all(adds);
  const s = await r.songQueueLoad();
  assert.equal((s.current ? 1 : 0) + s.waiting.length, 2, "and both songs landed once the answers came");
});

test("YouTube rate limiting or breaking never refuses a request", async (t) => {
  t.mock.method(Date, "now", () => clock);
  let status = 429;
  t.mock.method(globalThis, "fetch", async () => new Response("slow down", { status }));
  const r = room({ id: "a" });
  await r.say("a", { action: "add", url: LINK(V1) });
  assert.deepEqual(r.errors("a"), [], "a 429 is YouTube's limit, not a missing video");
  assert.equal(r.snap("a").current.title, "youtu.be/" + V1, "the fallback title");
  tick(REQUEST_MS);
  status = 503;
  await r.say("a", { action: "add", url: LINK(V2) });
  assert.deepEqual(r.errors("a"), [], "and so is a 5xx");
  assert.equal((await r.songQueueLoad()).waiting[0].title, "youtu.be/" + V2);
});

test("a queue that cannot be read never keeps a player out of the room", async (t) => {
  t.mock.method(Date, "now", () => clock);
  const r = room({ id: "a" });
  const get = r.state.storage.get;
  let broken = true;
  r.state.storage.get = async (k) => { if (broken) throw new Error("the storage is broken"); return get(k); };
  await r.songQueueWelcome(r.ws("a"), clock); // the connection code awaits this one
  assert.deepEqual(r.got("a"), [], "no snapshot, and no crash");
  broken = false;
  await r.songQueueWelcome(r.ws("a"), clock);
  assert.ok(r.snap("a"), "the queue answers again once it can be read");
});
