import { test } from "node:test";
import assert from "node:assert/strict";
import { Accounts, SESSION_MS, sessionOver } from "../worker/accounts.js";

// D1's API over Node's own SQLite, so the real SQL of worker/accounts.js runs (skipped without it)
let DatabaseSync = null;
try { ({ DatabaseSync } = await import("node:sqlite")); } catch {}
function d1() {
  const db = new DatabaseSync(":memory:");
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...args).changes) } }),
  });
  return { prepare: (sql) => stmt(sql), batch: async (list) => Promise.all(list.map((s) => s.run())) };
}
const storage = () => { const m = new Map(); return { get: async (k) => m.get(k), put: async (k, v) => void m.set(k, v), delete: async (k) => void m.delete(k), list: async () => new Map() }; };
const sqlite = { skip: DatabaseSync ? false : "node:sqlite is not in this Node" };

test("a session lasts 30 days from its login", () => {
  const at = Date.UTC(2026, 11, 2);
  assert.equal(SESSION_MS, 30 * 24 * 60 * 60_000);
  assert.equal(sessionOver(at, at + SESSION_MS - 1), false);
  assert.equal(sessionOver(at, at + SESSION_MS), true);
  assert.equal(sessionOver(undefined, at), true); // no date: over
});

test("past its 30 days a session no longer opens the account, and is deleted", sqlite, async () => {
  const accounts = new Accounts(d1(), storage(), "owner");
  const a = await accounts.signIn({ login: "pedro", githubId: 42, email: null });
  await accounts.openSession("gh:old", a.n);
  const opened = Date.now();
  assert.equal((await accounts.session("gh:old", opened + 1000))?.login, "pedro");
  assert.equal(await accounts.session("gh:old", opened + SESSION_MS + 1000), null);
  // gone for good, even back in time
  assert.equal(await accounts.session("gh:old", opened + 1000), null);
});

test("log out everywhere ends every session of that account, and only of that account", sqlite, async () => {
  const accounts = new Accounts(d1(), storage(), "owner");
  const me = await accounts.signIn({ login: "pedro", githubId: 42, email: null });
  const other = await accounts.signIn({ login: "ana", githubId: 7, email: null });
  for (const s of ["gh:phone", "gh:laptop", "gh:library"]) await accounts.openSession(s, me.n);
  await accounts.openSession("gh:ana", other.n);
  assert.equal(await accounts.closeSessions(me.n), 3);
  for (const s of ["gh:phone", "gh:laptop", "gh:library"]) assert.equal(await accounts.session(s), null);
  assert.equal((await accounts.session("gh:ana"))?.login, "ana");
});

test("the daily archive deletes the sessions past their 30 days, and keeps the others", sqlite, async () => {
  const accounts = new Accounts(d1(), storage(), "owner");
  const a = await accounts.signIn({ login: "pedro", githubId: 42, email: null });
  await accounts.openSession("gh:new", a.n);
  await accounts.openSession("gh:old", a.n);
  // the old one was opened 31 days ago
  await accounts.db.prepare("UPDATE sessions SET created_at = ? WHERE hash = ?").bind(Date.now() - SESSION_MS - 86_400_000, "gh:old").run();
  assert.equal(await accounts.pruneSessions(), 1);
  assert.equal((await accounts.session("gh:new"))?.login, "pedro");
});

test("a connection open past its session's end loses the account at its next social or mail message", async () => {
  const { Room } = await import("../worker/index.js");
  const room = Object.create(Room.prototype);
  const sent = [];
  let detached = 0;
  room.setContributor = async (ws, account) => { if (!account) detached++; };
  const ws = { send: (s) => sent.push(JSON.parse(s)) };
  // still within the session: nothing happens
  assert.equal(await room.sessionEnded(ws, { acct: 4, acctUntil: Date.now() + 60_000 }), false);
  assert.equal(detached, 0);
  // past it: told, and a guest from now on
  assert.equal(await room.sessionEnded(ws, { acct: 4, acctUntil: Date.now() - 1 }), true);
  assert.equal(detached, 1);
  assert.deepEqual(sent, [{ t: "github-out", expired: true }]);
  // a guest has nothing to lose
  assert.equal(await room.sessionEnded(ws, {}), false);
});

test("a session looked up says when it ends: SESSION_MS after its login", sqlite, async () => {
  const db = d1();
  const accounts = new Accounts(db, storage(), "owner");
  const a = await accounts.signIn({ login: "ana", githubId: 7, email: null });
  const at = Date.now() - 1000;
  await db.prepare("INSERT INTO sessions (hash, n, created_at) VALUES (?, ?, ?)").bind("gh:x", a.n, at).run();
  assert.equal((await accounts.session("gh:x")).until, at + SESSION_MS);
});

// a socket for the Room's methods: its attachment, and what it was sent
function sock(p) {
  const sent = [];
  return { p, sent, readyState: 1, send: (s) => sent.push(JSON.parse(s)), deserializeAttachment() { return this.p; }, serializeAttachment(q) { this.p = q; } };
}

test("a resume still looking up its session does not attach an account that logged out everywhere meanwhile", async () => {
  const { Room } = await import("../worker/index.js");
  const room = Object.create(Room.prototype);
  room.logouts = 0;
  room.loggedOut = new Map();
  room.contributors = async () => ({});
  room.broadcast = () => {};
  let answer;
  const pedro = { n: 4, login: "pedro", until: Date.now() + 60_000 };
  room.accounts = { on: true, session: () => new Promise((r) => (answer = r)), closeSessions: async () => 2 };
  const late = sock({ id: 1 });
  const resume = room.githubResume(late, "a".repeat(48));
  await new Promise((r) => setTimeout(r, 10)); // the lookup is in flight
  const lookup = answer;
  room.accounts.session = async () => pedro;
  room.state = { getWebSockets: () => [] };
  await room.logoutEverywhere(sock({ id: 2, acct: 4 }), "b".repeat(48));
  lookup(pedro); // it read the session before it was deleted
  await resume;
  assert.equal(late.p.acct, undefined);
  assert.deepEqual(late.sent, [{ t: "github-out" }]);
});

test("log out everywhere detaches every other socket, even when one of them fails", async () => {
  const { Room } = await import("../worker/index.js");
  const room = Object.create(Room.prototype);
  room.logouts = 0;
  room.loggedOut = new Map();
  room.accounts = { on: true, session: async () => ({ n: 4, login: "pedro" }), closeSessions: async () => 3 };
  const a = sock({ id: 1, acct: 4 });
  const b = sock({ id: 2, acct: 4 });
  room.state = { getWebSockets: () => [a, b] };
  const detached = [];
  room.setContributor = async (ws) => { detached.push(ws.p.id); if (ws === a) throw new TypeError("closed"); };
  await room.logoutEverywhere(sock({ id: 3, acct: 4 }), "c".repeat(48));
  assert.deepEqual(detached, [1, 2]);
});

// the room answers a logout only once the session(s) are gone; the browser keeps its session until then
function logoutRoom(accounts) {
  return import("../worker/index.js").then(({ Room }) => {
    const room = Object.create(Room.prototype);
    room.logouts = 0;
    room.loggedOut = new Map();
    room.state = { getWebSockets: () => [] };
    room.setContributor = async (ws) => { ws.p.acct = undefined; };
    room.accounts = { on: true, ...accounts };
    return room;
  });
}

test("a logout is answered github-out-ok once its session is closed", async () => {
  const closed = [];
  const room = await logoutRoom({ closeSession: async (h) => void closed.push(h) });
  const ws = sock({ id: 1, acct: 4 });
  await room.githubOut(ws, { t: "github-out", session: "a".repeat(48) });
  assert.equal(closed.length, 1);
  assert.equal(ws.p.acct, undefined);
  assert.deepEqual(ws.sent, [{ t: "github-out-ok", everywhere: false }]);
});

test("a logout everywhere is answered github-out-ok, everywhere, once every session is closed", async () => {
  let all = 0;
  const room = await logoutRoom({ session: async () => ({ n: 4 }), closeSessions: async () => void all++, closeSession: async () => {} });
  const ws = sock({ id: 1, acct: 4 });
  await room.githubOut(ws, { t: "github-out", session: "a".repeat(48), everywhere: true });
  assert.equal(all, 1);
  assert.deepEqual(ws.sent, [{ t: "github-out-ok", everywhere: true }]);
});

test("a logout the database could not carry out is answered github-out-failed, and the connection keeps its account", async () => {
  const down = async () => { throw new Error("D1 down"); };
  for (const [accounts, everywhere] of [[{ closeSession: down }, false], [{ session: async () => ({ n: 4 }), closeSessions: down, closeSession: async () => {} }, true]]) {
    const room = await logoutRoom(accounts);
    const ws = sock({ id: 1, acct: 4 });
    await room.githubOut(ws, { t: "github-out", session: "a".repeat(48), everywhere });
    assert.equal(ws.p.acct, 4);
    assert.deepEqual(ws.sent, [{ t: "github-out-failed" }]);
  }
});

test("a logout the rate limit drops is answered github-out-failed, not dropped in silence", async () => {
  const room = await logoutRoom({ closeSession: async () => assert.fail("must not run") });
  room.allowed = () => false;
  const ws = sock({ id: "p1", ip: "10.0.0.1", joinedAt: 1, acct: 4 });
  await room.webSocketMessage(ws, JSON.stringify({ t: "github-out", session: "a".repeat(48) }));
  assert.equal(ws.p.acct, 4);
  assert.deepEqual(ws.sent, [{ t: "github-out-failed" }]);
});
