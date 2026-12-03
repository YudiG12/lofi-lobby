import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SECURITY_EVENTS, securityEvent, asnOf } from "../worker/security-log.js";
import worker, { Room } from "../worker/index.js";

const sink = () => {
  const points = [];
  return { points, writeDataPoint: (p) => points.push(p) };
};

test("an event is one data point: 'sec' index, its kind, who, country, a short detail, two numbers", () => {
  const stats = sink();
  securityEvent(stats, "admin_fail", { who: "a1b2", country: "BR", detail: "ws", online: 12 });
  assert.deepEqual(stats.points, [{ indexes: ["sec"], blobs: ["sec:admin_fail", "a1b2", "BR", "ws"], doubles: [12, 0] }]);
});

test("only the known kinds are written", () => {
  const stats = sink();
  assert.equal(securityEvent(stats, "anything", {}), null);
  assert.equal(stats.points.length, 0);
  for (const kind of SECURITY_EVENTS) assert.ok(securityEvent(stats, kind, {}));
  assert.equal(stats.points.length, SECURITY_EVENTS.length);
});

test("nothing personal or injected gets in: only short, plain values", () => {
  const p = securityEvent(sink(), "origin_refused", {
    who: "203.0.113.9 <script>alert(1)</script>", // an IP never belongs here; whatever is passed is cut down
    country: "BRA'; DROP TABLE x",
    detail: "/ws/lobby?token=secret value with spaces and a very long tail ".repeat(3),
  });
  assert.ok(p.blobs[1].length <= 12);
  assert.equal(p.blobs[2], "BR");
  assert.ok(p.blobs[3].length <= 40);
  for (const b of p.blobs) assert.match(b, /^[\w:./-]*$/);
});

test("a broken stats binding never breaks the game", () => {
  assert.doesNotThrow(() => securityEvent({ writeDataPoint() { throw new Error("down"); } }, "admin_ok", {}));
  assert.doesNotThrow(() => securityEvent(undefined, "admin_ok", {}));
});

test("a refusal before the room is told by network, never by IP", () => {
  assert.equal(asnOf({ cf: { asn: 13335 } }), "as13335");
  assert.equal(asnOf({ cf: {} }), "");
  assert.equal(asnOf(undefined), "");
});

test("the detections guide has a query for every kind", () => {
  const guide = readFileSync(new URL("../docs/security-detections.md", import.meta.url), "utf8");
  for (const kind of SECURITY_EVENTS) assert.ok(guide.includes(`sec:${kind}`) || guide.includes(`\`${kind}\``), kind);
});

// ---- in the room: what each event carries ----

function roomWith(stats) {
  const kept = new Map();
  const room = Object.create(Room.prototype);
  room.env = { STATS: stats, ADMIN_PASSWORD: "correct horse battery staple" };
  room.state = {
    storage: { get: async (k) => kept.get(k), put: async (k, v) => void kept.set(k, v), delete: async (k) => void kept.delete(k) },
    getWebSockets: () => [],
  };
  room.openSockets = () => [];
  room.spam = new Map();
  return room;
}
const IP = "203.0.113.42";

test("a wrong admin password is an event with the IP's tag, never the IP; the lock and a right one too", async () => {
  const stats = sink();
  const room = roomWith(stats);
  for (let i = 0; i < 20; i++) await room.checkAdmin(IP, "guess" + i, "BR");
  await room.checkAdmin("198.51.100.7", "correct horse battery staple", "PT");
  const kinds = stats.points.map((p) => p.blobs[0]);
  assert.equal(kinds.filter((k) => k === "sec:admin_fail").length, 19);
  assert.equal(kinds.filter((k) => k === "sec:admin_lock").length, 1);
  assert.equal(kinds.at(-1), "sec:admin_ok");
  for (const p of stats.points) {
    assert.match(p.blobs[1], /^[0-9a-f]{4}$/);
    assert.equal(p.blobs[2], p.blobs[0] === "sec:admin_ok" ? "PT" : "BR");
    assert.ok(!JSON.stringify(p).includes(IP) && !JSON.stringify(p).includes("correct horse"));
  }
});

test("moderation leaves an audit trail with the action", async () => {
  const stats = sink();
  const room = roomWith(stats);
  const adminWs = { deserializeAttachment: () => ({ id: "admin", ip: IP }), send() {} };
  await room.moderate(adminWs, "kick", "nobody-here");
  assert.deepEqual(stats.points.map((p) => [p.blobs[0], p.blobs[3]]), [["sec:moderation", "kick"]]);
});

test("a flood past a rate limit is one event a minute per connection and type, not one per message", async () => {
  const stats = sink();
  const room = roomWith(stats);
  const p = { id: "abc", ip: IP, country: "BR" };
  for (let i = 0; i < 500; i++) room.secRateLimited(p, "chat");
  room.secRateLimited(p, "pos");
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(stats.points.map((x) => x.blobs[3]).sort(), ["chat", "pos"]);
});

test("a write from another site is refused before the room, and kept by network", async () => {
  const stats = sink();
  const req = new Request("https://lobby.test/api/notes", { method: "POST", headers: { Origin: "https://evil.example" }, body: "{}" });
  Object.defineProperty(req, "cf", { value: { asn: 64500, country: "US" } });
  const res = await worker.fetch(req, { STATS: stats });
  assert.equal(res.status, 403);
  assert.deepEqual(stats.points[0].blobs, ["sec:origin_refused", "as64500", "US", "/api/notes"]);
});

test("a refused write to a note keeps the route, never the note's id", async () => {
  const stats = sink();
  const req = new Request("https://lobby.test/api/notes/private-token", { method: "POST", headers: { Origin: "https://evil.example" }, body: "{}" });
  Object.defineProperty(req, "cf", { value: { asn: 64500, country: "US" } });
  const res = await worker.fetch(req, { STATS: stats });
  assert.equal(res.status, 403);
  assert.equal(stats.points[0].blobs[3], "/api/notes/:id");
  assert.ok(!JSON.stringify(stats.points).includes("private-token"));
});
