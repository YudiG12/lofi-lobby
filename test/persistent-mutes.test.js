import { test } from "node:test";
import assert from "node:assert/strict";
import { Room, muteOver } from "../worker/index.js";

// a room with a storage in memory, as the Durable Object's (get/put/list/delete), and nothing else
function roomWith(storage = new Map()) {
  const room = Object.create(Room.prototype);
  room.spam = new Map();
  room.state = {
    storage: {
      get: async (k) => storage.get(k),
      put: async (k, v) => void storage.set(k, v),
    },
  };
  room.tellMuted = () => {};
  return { room, storage };
}
const ws = { send() {} };

test("a mute is kept in storage at each strike, the steps going up", async () => {
  const { room, storage } = roomWith();
  await room.strike(ws, "203.0.113.7"); // a warning
  await room.strike(ws, "203.0.113.7"); // 15 s
  const kept = storage.get("mute:203.0.113.7");
  assert.equal(kept.strikes, 2);
  assert.ok(kept.mutedUntil - Date.now() > 10_000);
});

test("after the room hibernates (its memory empty), the mute still holds and the next step is longer", async () => {
  const { room, storage } = roomWith();
  await room.strike(ws, "203.0.113.7");
  await room.strike(ws, "203.0.113.7");
  const until = storage.get("mute:203.0.113.7").mutedUntil;
  // the object wakes: a new Room, the same storage
  const woken = roomWith(storage).room;
  await woken.loadSpam("203.0.113.7");
  assert.equal(woken.spamOf("203.0.113.7", Date.now()).mutedUntil, until);
  // once that mute is over, the next strike is the third step (1 min), not a warning again
  woken.spam.get("203.0.113.7").mutedUntil = Date.now() - 1;
  await woken.strike(ws, "203.0.113.7");
  assert.ok(storage.get("mute:203.0.113.7").mutedUntil - Date.now() > 50_000);
});

test("loading never overwrites what this run of the room already knows about an IP", async () => {
  const { room, storage } = roomWith(new Map([["mute:198.51.100.1", { strikes: 4, mutedUntil: Date.now() + 1e6, lastStrike: Date.now() }]]));
  room.spamOf("198.51.100.1", Date.now()).strikes = 1;
  await room.loadSpam("198.51.100.1");
  assert.equal(room.spam.get("198.51.100.1").strikes, 1);
  assert.equal(storage.size, 1);
});

test("the daily archive drops a kept mute only when it is over and its strikes are forgotten (30 min)", () => {
  const now = Date.UTC(2026, 11, 2, 12);
  assert.equal(muteOver({ mutedUntil: now + 1000, lastStrike: now - 1000 }, now), false); // still muted
  assert.equal(muteOver({ mutedUntil: now - 1000, lastStrike: now - 10 * 60_000 }, now), false); // strikes still count
  assert.equal(muteOver({ mutedUntil: now - 1000, lastStrike: now - 31 * 60_000 }, now), true);
  assert.equal(muteOver(null, now), true);
});

// Every place that asks whether an IP is muted (chat, typing, reactions, private messages, letters…) has
// to load the mute first: after the room hibernated, this.spam is empty and would say "not muted".
test("every mute check loads the mute first", async () => {
  const { readFileSync, readdirSync } = await import("node:fs");
  const dir = new URL("../worker/", import.meta.url);
  let checks = 0;
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".js"))) {
    const lines = readFileSync(new URL(f, dir), "utf8").split("\n");
    lines.forEach((line, i) => {
      if (!/this\.spamOf\(/.test(line) || /^\s*(async\s+)?(spamOf|loadSpam|strike)\(/.test(line)) return;
      if (lines.slice(Math.max(0, i - 6), i).some((l) => /loadSpam\(/.test(l))) { checks++; return; }
      // inside strike() or loadSpam() themselves, the mute is being loaded or written
      const fn = lines.slice(0, i).reverse().find((l) => /^\s{2}(async\s+)?\w+\(.*\)\s*\{\s*$/.test(l)) || "";
      if (/^\s{2}(async\s+)?(strike|loadSpam)\(/.test(fn)) return;
      assert.fail(`${f}:${i + 1} checks the mute without loadSpam: ${line.trim()}`);
    });
  }
  assert.ok(checks >= 5, "found the mute checks");
});
