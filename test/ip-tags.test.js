import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { Room } from "../worker/index.js";

function room() {
  const kept = new Map();
  const r = Object.create(Room.prototype);
  r.state = { storage: { get: async (k) => kept.get(k), put: async (k, v) => void kept.set(k, v) } };
  return r;
}

test("an IP's tag is 12 hex characters, the same every time in a room, different in another room", async () => {
  const a = room(), b = room();
  const tag = await a.tagOf("203.0.113.5");
  assert.match(tag, /^[0-9a-f]{12}$/);
  assert.equal(await a.tagOf("203.0.113.5"), tag);
  assert.notEqual(await b.tagOf("203.0.113.5"), tag); // another key: tags can't be recomputed elsewhere
});

test("with 12 characters, thousands of IPs don't share a tag (with 4, a few hundred did)", async () => {
  const r = room();
  const tags = new Set();
  for (let i = 0; i < 5000; i++) tags.add(await r.tagOf(`10.${i >> 8}.${i & 255}.7`));
  assert.equal(tags.size, 5000);
  // the old width: 4 hex characters among 5000 IPs collide almost surely
  const short = new Set([...tags].map((t) => t.slice(0, 4)));
  assert.ok(short.size < 5000);
});

test("a visitor can't be turned back into its IP without the room's key", async () => {
  const r = room();
  const day = "2026-12-02", ip = "177.92.41.203";
  const visitor = await r.visitorOf(ip, day);
  assert.match(visitor, /^[0-9a-f]{12}$/);
  assert.equal(await r.visitorOf(ip, day), visitor); // the same player is one visitor that day
  assert.notEqual(await r.visitorOf(ip, "2026-12-03"), visitor); // and another the next
  // the old way (SHA-256 of IP + day, no key) found it by trying the IPs; it doesn't any more
  const old = (x) => createHash("sha256").update(x + "|" + day).digest().subarray(0, 6).toString("hex");
  let found = null;
  for (let d = 0; d < 256 && !found; d++) if (old(`177.92.41.${d}`) === visitor) found = d;
  assert.equal(found, null);
});
