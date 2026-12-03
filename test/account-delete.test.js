import { test } from "node:test";
import assert from "node:assert/strict";
import { Accounts } from "../worker/accounts.js";
import { Room } from "../worker/index.js";

// D1's API over Node's own SQLite, so the real SQL of worker/accounts.js runs (skipped without it)
let DatabaseSync = null;
try { ({ DatabaseSync } = await import("node:sqlite")); } catch {}
const sqlite = { skip: DatabaseSync ? false : "node:sqlite is not in this Node" };
function d1() {
  const db = new DatabaseSync(":memory:");
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...args).changes) } }),
  });
  return { prepare: (sql) => stmt(sql), batch: async (list) => { const out = []; for (const s of list) out.push(await s.run()); return out; }, raw: db };
}
// the room's storage (get, put, delete, list with prefix / limit / startAfter), in memory
function storage(seed = {}) {
  const m = new Map(Object.entries(seed));
  const keys = (prefix) => [...m.keys()].filter((k) => k.startsWith(prefix)).sort();
  return {
    map: m,
    get: async (k) => m.get(k),
    put: async (k, v) => (typeof k === "object" ? Object.entries(k).forEach(([a, b]) => m.set(a, b)) : m.set(k, v)),
    delete: async (k) => (Array.isArray(k) ? k.forEach((x) => m.delete(x)) : m.delete(k)),
    list: async ({ prefix = "", limit = Infinity, startAfter } = {}) => {
      const ks = keys(prefix).filter((k) => startAfter === undefined || k > startAfter).slice(0, limit);
      return new Map(ks.map((k) => [k, m.get(k)]));
    },
  };
}

test("an account deleted is a tombstone: nothing about the person, its number never given again", sqlite, async () => {
  const db = d1();
  const accounts = new Accounts(db, storage(), "owner");
  await accounts.signIn({ login: "owner", githubId: 1, email: null });
  const me = await accounts.signIn({ login: "pedro", githubId: 42, email: "p@example.com" });
  const ana = await accounts.signIn({ login: "ana", githubId: 7, email: null });
  await accounts.saveBio(me.n, "blue team");
  await accounts.openSession("gh:mine", me.n);
  await accounts.like(me.n, ana.n, true);
  await accounts.like(ana.n, me.n, true);
  assert.equal(await accounts.erase(me.n), true);
  assert.equal(await accounts.get(me.n), null);
  assert.equal(await accounts.session("gh:mine"), null);
  const row = db.raw.prepare("SELECT * FROM accounts WHERE n = ?").get(me.n);
  assert.equal(row.login, `-deleted-${me.n}`);
  for (const k of ["github_id", "email", "name", "color", "gender", "cap", "bio", "links"]) assert.equal(row[k], null, k);
  assert.equal(db.raw.prepare("SELECT COUNT(*) AS c FROM profile_likes WHERE from_n = ? OR to_n = ?").get(me.n, me.n).c, 0);
  // the newest account was deleted, and the next one still gets a new number
  const next = await accounts.signIn({ login: "joao", githubId: 99, email: null });
  assert.ok(next.n > ana.n && next.n !== me.n);
  // the same person logging in again gets a new, empty account
  assert.notEqual((await accounts.signIn({ login: "pedro", githubId: 42, email: null })).n, me.n);
});

test("an account's copy from before D1 leaves the room's storage when it is deleted", sqlite, async () => {
  const room = storage({
    "acct:3": { n: 3, login: "pedro", at: 1, name: "Pedro" },
    "acct-of:pedro": 3,
    "acct:4": { n: 4, login: "ana", at: 1 },
    "acct-of:ana": 4,
  });
  const accounts = new Accounts(d1(), room, "owner");
  await accounts.ready(); // copies them to D1
  assert.equal(await accounts.erase(3), true);
  assert.equal(room.map.has("acct:3"), false);
  assert.equal(room.map.has("acct-of:pedro"), false);
  // someone else's stays
  assert.equal(room.map.get("acct-of:ana"), 4);
  assert.ok(room.map.has("acct:4"));
});

test("the repository owner's account can't be deleted from the game", sqlite, async () => {
  const accounts = new Accounts(d1(), storage(), "owner");
  const owner = await accounts.signIn({ login: "owner", githubId: 1, email: null });
  assert.equal(owner.n, 0);
  assert.equal(await accounts.erase(0), false);
  assert.equal((await accounts.get(0))?.login, "owner");
});

test("the room forgets the account: off everyone's lists, its private chats gone, its notes unsigned", async () => {
  const me = 5, ana = 3, joao = 8;
  const notes = {};
  for (let i = 0; i < 1200; i++) notes[`note:${String(i).padStart(15, "0")}-aaaaaa`] = { name: "pedro", text: "oi " + i, ...(i % 2 ? { n: me } : { n: joao }) };
  const kept = storage({
    ["friends:" + me]: { f: [ana], in: [joao], out: [], c: [], ci: {}, unread: { [ana]: 2 } },
    ["friends:" + ana]: { f: [me], in: [], out: [], c: [], ci: {}, unread: { [me]: 1 } },
    ["friends:" + joao]: { f: [], in: [], out: [me], c: [], ci: { [me]: 1 }, unread: {} },
    [`dm:${ana}-${me}`]: [{ f: me, t: "hey", at: 1 }],
    [`dm:${me}-${joao}`]: [{ f: joao, t: "an old chat, no longer on the lists", at: 1 }],
    [`dm:${ana}-${joao}`]: [{ f: ana, t: "not theirs", at: 1 }],
    "reply:note:1:r1": { name: "pedro", text: "a reply", n: me },
    ...notes,
  });
  const room = Object.create(Room.prototype);
  room.state = { storage: kept };
  room.sendFriends = async () => {};
  await room.forgetAccount(me);
  const m = kept.map;
  assert.equal(m.has("friends:" + me), false);
  assert.deepEqual(m.get("friends:" + ana), { f: [], in: [], out: [], c: [], ci: {}, unread: {} });
  assert.deepEqual(m.get("friends:" + joao), { f: [], in: [], out: [], c: [], ci: {}, unread: {} });
  assert.equal(m.has(`dm:${ana}-${me}`), false);
  assert.equal(m.has(`dm:${me}-${joao}`), false);
  assert.ok(m.has(`dm:${ana}-${joao}`)); // someone else's chat stays
  // every note: still there, with its text; none names the account any more (past the 500 a page too)
  const all = [...m].filter(([k]) => k.startsWith("note:"));
  assert.equal(all.length, 1200);
  assert.ok(all.every(([, v]) => v.n !== me && v.text.startsWith("oi")));
  assert.ok(all.some(([, v]) => v.n === joao)); // others' notes keep their account
  assert.equal(m.get("reply:note:1:r1").n, undefined);
});

test("deleting needs the account's own session, checked again by the room", async () => {
  const sent = [];
  const room = Object.create(Room.prototype);
  room.accounts = { on: true, session: async () => ({ n: 9 }) };
  const ws = { deserializeAttachment: () => ({ acct: 4 }), send: (s) => sent.push(JSON.parse(s)) };
  room.forgetAccount = async () => assert.fail("must not delete");
  await room.deleteAccount(ws, "a".repeat(48)); // a session of another account (9), on connection of account 4
  await room.deleteAccount(ws, "not a session");
  assert.deepEqual(sent.map((m) => m.t), ["error", "error"]);
});

test("a deleted account's letters, sent and received, and its mail blocks go with it", sqlite, async () => {
  const { MailStore } = await import("../worker/mail.js");
  const db = d1();
  await new Accounts(db, storage(), "owner").ready(); // the same D1 as the accounts, as in the Worker
  const mail = new MailStore(db);
  const at = Date.now();
  await mail.add({ from: 5, to: 6, paper: "lined", text: "from the one who leaves", replyTo: null, at });
  await mail.add({ from: 6, to: 5, paper: "lined", text: "to the one who leaves", replyTo: null, at });
  await mail.add({ from: 6, to: 7, paper: "lined", text: "between two others", replyTo: null, at });
  await mail.block(5, 9, true);
  await mail.block(8, 5, true);
  await mail.block(8, 9, true);
  await mail.forget(5);
  const letters = db.raw.prepare("SELECT from_n, to_n FROM letters").all().map((r) => [r.from_n, r.to_n]);
  assert.deepEqual(letters, [[6, 7]]);
  const blocks = db.raw.prepare("SELECT n, blocked_n FROM mail_blocks").all().map((r) => [r.n, r.blocked_n]);
  assert.deepEqual(blocks, [[8, 9]]);
});

test("a letter on its way when an account is deleted is not written after its mail was forgotten", sqlite, async () => {
  const { MailStore } = await import("../worker/mail.js");
  const db = d1();
  const accounts = new Accounts(db, storage(), "owner");
  await accounts.signIn({ login: "owner", githubId: 1, email: null });
  const a = await accounts.signIn({ login: "ana", githubId: 7, email: null });
  const b = await accounts.signIn({ login: "bia", githubId: 8, email: null });
  const mail = new MailStore(db);
  assert.ok(await mail.add({ from: a.n, to: b.n, paper: "lined", text: "before", replyTo: null, at: Date.now() }));
  await mail.forget(a.n);
  await accounts.erase(a.n);
  // the send that was in flight lands now: refused, in the same statement as the insert
  assert.equal(await mail.add({ from: a.n, to: b.n, paper: "lined", text: "late", replyTo: null, at: Date.now() }), null);
  assert.equal(await mail.add({ from: b.n, to: a.n, paper: "lined", text: "late reply", replyTo: null, at: Date.now() }), null);
  assert.equal(db.raw.prepare("SELECT COUNT(*) AS c FROM letters").get().c, 0);
});

test("a letter written between the deletion's first mail sweep and the erase goes too", sqlite, async () => {
  const db = d1();
  const accounts = new Accounts(db, storage(), "owner");
  await accounts.signIn({ login: "owner", githubId: 1, email: null });
  const a = await accounts.signIn({ login: "ana", githubId: 7, email: null });
  const b = await accounts.signIn({ login: "bia", githubId: 8, email: null });
  const room = Object.create(Room.prototype);
  room.accounts = accounts;
  room.state = { getWebSockets: () => [] };
  room.forgetAccount = async () => {};
  accounts.session = async () => ({ n: a.n });
  const erase = accounts.erase.bind(accounts);
  accounts.erase = async (n) => {
    // a send that was in flight lands after forgetMail, before the tombstone
    assert.ok(await room.mail.add({ from: b.n, to: a.n, paper: "lined", text: "just in time", replyTo: null, at: Date.now() }));
    return erase(n);
  };
  const sent = [];
  await room.deleteAccount({ deserializeAttachment: () => ({ acct: a.n }), send: (s) => sent.push(JSON.parse(s)) }, "a".repeat(48));
  assert.deepEqual(sent, []);
  assert.equal(db.raw.prepare("SELECT COUNT(*) AS c FROM letters").get().c, 0);
});

test("the daily archive sweeps letters and blocks naming a deleted account that its deletion missed", sqlite, async () => {
  const { MailStore } = await import("../worker/mail.js");
  const db = d1();
  const accounts = new Accounts(db, storage(), "owner");
  await accounts.signIn({ login: "owner", githubId: 1, email: null });
  const a = await accounts.signIn({ login: "ana", githubId: 7, email: null });
  const b = await accounts.signIn({ login: "bia", githubId: 8, email: null });
  const c = await accounts.signIn({ login: "caio", githubId: 9, email: null });
  const mail = new MailStore(db);
  await mail.add({ from: a.n, to: b.n, paper: "lined", text: "left behind", replyTo: null, at: Date.now() });
  await mail.add({ from: b.n, to: c.n, paper: "lined", text: "between two others", replyTo: null, at: Date.now() });
  await mail.block(b.n, a.n, true);
  await accounts.erase(a.n); // its mail sweep failed: nothing removed the letter
  const room = Object.create(Room.prototype);
  room.accounts = accounts;
  room.env = {};
  room.state = { storage: storage() };
  room.adminSessions = { sweep: async () => {} };
  await room.archive();
  const letters = db.raw.prepare("SELECT from_n, to_n FROM letters").all().map((r) => [r.from_n, r.to_n]);
  assert.deepEqual(letters, [[b.n, c.n]]);
  assert.equal(db.raw.prepare("SELECT COUNT(*) AS c FROM mail_blocks").get().c, 0);
});

test("an account with more friends than one storage write takes (128) is still forgotten", async () => {
  const me = 7;
  const friends = Array.from({ length: 150 }, (_, i) => 100 + i);
  const seed = { ["friends:" + me]: { f: friends, in: [], out: [], c: [], ci: {}, unread: {} } };
  for (const f of friends) seed["friends:" + f] = { f: [me], in: [], out: [], c: [], ci: {}, unread: {} };
  const kept = storage(seed);
  const put = kept.put;
  kept.put = async (k, v) => {
    if (typeof k === "object") assert.ok(Object.keys(k).length <= 128, "at most 128 keys a put");
    return put(k, v);
  };
  const room = Object.create(Room.prototype);
  room.state = { storage: kept };
  room.sendFriends = async () => {};
  await room.forgetAccount(me);
  for (const f of friends) assert.deepEqual(kept.map.get("friends:" + f).f, []);
});

test("an invitation from an account deleted since can't bring it back", async () => {
  const me = 8, gone = 5;
  const kept = storage({ ["friends:" + me]: { f: [], in: [], out: [], c: [], ci: { [gone]: Date.now() + 60_000 }, unread: {} } });
  const room = Object.create(Room.prototype);
  room.state = { storage: kept };
  room.accounts = { get: async () => null }; // account 5 was deleted
  room.sendFriends = async () => {};
  room.sendTo = () => assert.fail("no chat opens");
  await room.chatAccept({ acct: me, name: "bia" }, gone);
  assert.equal(kept.map.has("friends:" + gone), false);
  assert.deepEqual(kept.map.get("friends:" + me).c, []);
  assert.deepEqual(kept.map.get("friends:" + me).ci, {});
});

test("deleting detaches every connection of the account, even when one of them fails", async () => {
  const room = Object.create(Room.prototype);
  room.accounts = { on: true, session: async () => ({ n: 4 }), erase: async () => true };
  room.forgetAccount = async () => {};
  room.forgetMail = async () => {};
  const sock = (id) => ({ id, readyState: 1, send() {}, deserializeAttachment: () => ({ id, acct: 4 }) });
  const [a, b, c] = [sock(1), sock(2), sock(3)];
  room.state = { getWebSockets: () => [a, b, c] };
  const detached = [];
  room.setContributor = async (ws) => { detached.push(ws.id); if (ws === a) throw new TypeError("closed"); };
  await room.deleteAccount(c, "a".repeat(48));
  assert.deepEqual(detached, [1, 2, 3]);
});

test("accepting a chat invitation keeps a friend added while the account was looked up", async () => {
  const me = 8, from = 5;
  const kept = storage({ ["friends:" + me]: { f: [], in: [], out: [], c: [], ci: { [from]: Date.now() + 60_000 }, unread: {} } });
  const room = Object.create(Room.prototype);
  room.state = { storage: kept };
  room.accounts = {
    // another message for account 8 lands while D1 answers: friend 9 is added
    get: async () => { kept.map.set("friends:" + me, { ...kept.map.get("friends:" + me), f: [9] }); return { n: from, name: "ana" }; },
  };
  room.sendFriends = async () => {};
  room.sendTo = () => {};
  await room.chatAccept({ acct: me, name: "bia" }, from);
  assert.deepEqual(kept.map.get("friends:" + me).f, [9]);
  assert.deepEqual(kept.map.get("friends:" + me).c, [from]);
});
