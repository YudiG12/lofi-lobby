// The admin's sessions (worker/admin.js): what the browser keeps is never the password, and it ends.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ADMIN_SESSION_MS, AdminSessions, sessionCookie, sessionOf } from "../worker/admin.js";

class Storage extends Map {
  async get(k) { return super.get(k); }
  async put(k, v) { super.set(k, v); }
  async delete(k) { return super.delete(k); }
  async list({ prefix }) { return new Map([...this.entries()].filter(([k]) => k.startsWith(prefix))); }
}
const asking = (cookie) => ({ headers: new Headers(cookie ? { Cookie: cookie } : {}) });

test("a session holds until it ends, and the storage never has the token", async () => {
  const storage = new Storage();
  const s = new AdminSessions(storage, "secret");
  const now = 1_000_000;
  const token = await s.open(now);
  assert.match(token, /^[a-f0-9]{64}$/);
  assert.ok(await s.find(token, now + ADMIN_SESSION_MS - 1));
  assert.equal(await s.find(token, now + ADMIN_SESSION_MS), null);
  assert.ok(![...storage.keys()].some((k) => k.includes(token) || k.includes("secret")));
});

test("a made up, empty or malformed session is refused", async () => {
  const s = new AdminSessions(new Storage(), "secret");
  await s.open();
  for (const bad of ["", "a".repeat(64), "x", null, undefined, {}, 5]) assert.equal(await s.find(bad), null);
  for (const bad of [undefined, "", "radio", "admin-session:nope"]) assert.equal(await s.holds(bad), false);
});

test("logging out ends that session only, also for a connection already open", async () => {
  const s = new AdminSessions(new Storage(), "secret");
  const [a, b] = [await s.open(), await s.open()];
  const key = await s.find(a);
  assert.equal(await s.holds(key), true);
  await s.close(a);
  assert.equal(await s.holds(key), false);
  assert.ok(await s.find(b));
});

test("changing the password ends every session, and no password means no admin", async () => {
  const storage = new Storage();
  const token = await new AdminSessions(storage, "old").open();
  const key = await new AdminSessions(storage, "old").find(token);
  assert.ok(key);
  assert.equal(await new AdminSessions(storage, "new").find(token), null);
  assert.equal(await new AdminSessions(storage, "new").holds(key), false, "a connection open since before the change");
  assert.equal(await new AdminSessions(storage, undefined).find(token), null);
});

test("sessions don't pile up", async () => {
  const storage = new Storage();
  const s = new AdminSessions(storage, "secret");
  const first = await s.open(1000);
  for (let i = 1; i <= 12; i++) await s.open(1000 + i);
  assert.equal(storage.size, 10);
  assert.equal(await s.find(first, 2000), null);
  await s.sweep(1000 + 13 + ADMIN_SESSION_MS);
  assert.equal(storage.size, 0);
});

test("the cookie: no script reads it, only this site sends it, and it is found among others", () => {
  const token = "ab".repeat(32);
  const set = sessionCookie(token);
  for (const part of ["HttpOnly", "Secure", "SameSite=Strict", "Path=/"]) assert.ok(set.includes(part), part);
  assert.ok(sessionCookie("").includes("Max-Age=0"));
  assert.equal(sessionOf(asking(`a=1; __Host-admin=${token}; b=2`)), token);
  assert.equal(sessionOf(asking("__Host-admin=nope")), "");
  assert.equal(sessionOf(asking(`x__Host-admin=${token}`)), "");
  assert.equal(sessionOf(asking()), "");
});
