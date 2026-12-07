import { test } from "node:test";
import assert from "node:assert/strict";
import { sanitizeFishLog, sanitizeTelescope, mergeProgress, progressEqual, createProgressSync } from "../worker/progress.js";
import { createDiscoveryStore, ALL_CATALOG } from "../src/telescope-data.js";

test("sanitizeFishLog filters invalid species, negative counts, and non-integers", () => {
  const clean = sanitizeFishLog({
    perch: 3,
    koi: -2,
    moonfish: 1.5,
    sunfish: "4",
    dragon: 99,
    boot: 1000000,
  });
  assert.deepEqual(clean, { perch: 3, boot: 99999 });
  assert.deepEqual(sanitizeFishLog(null), {});
  assert.deepEqual(sanitizeFishLog(["perch"]), {});
});

test("sanitizeTelescope deduplicates valid catalog IDs and clamps wishes", () => {
  const validA = ALL_CATALOG[0].id;
  const validB = ALL_CATALOG[1].id;
  const clean = sanitizeTelescope({
    discovered: [validA, validA, "fake-star", 123, validB],
    wishes: 7,
  });
  assert.deepEqual(clean, { discovered: [validA, validB], wishes: 7 });
  assert.deepEqual(sanitizeTelescope({ discovered: [], wishes: -5 }), { discovered: [], wishes: 0 });
});

test("mergeProgress performs additive union and max counts across devices", () => {
  const a = ALL_CATALOG[0].id;
  const b = ALL_CATALOG[1].id;
  const c = ALL_CATALOG[2].id;
  const merged = mergeProgress(
    { fishLog: { perch: 4, koi: 1 }, telescope: { discovered: [a, b], wishes: 2 } },
    { fishLog: { perch: 2, trout: 3 }, telescope: { discovered: [b, c], wishes: 5 } },
  );
  assert.deepEqual(merged.fishLog, { perch: 4, koi: 1, trout: 3 });
  assert.deepEqual(new Set(merged.telescope.discovered), new Set([a, b, c]));
  assert.equal(merged.telescope.wishes, 5);
  assert.ok(progressEqual(merged, mergeProgress(merged, merged)));
});

test("createDiscoveryStore mergeState merges remote discoveries and wishes into storage", () => {
  const mem = new Map();
  const storage = {
    getItem: (k) => mem.get(k) ?? null,
    setItem: (k, v) => mem.set(k, v),
  };
  const a = ALL_CATALOG[0].id;
  const b = ALL_CATALOG[1].id;
  const store = createDiscoveryStore(storage);
  assert.equal(store.discover(a), true);
  assert.equal(store.addWish(), 1);

  assert.equal(store.mergeState({ discovered: [a, b, "invalid"], wishes: 4 }), true);
  assert.deepEqual(store.list(), [a, b]);
  assert.equal(store.wishes(), 4);
  assert.equal(store.mergeState({ discovered: [b], wishes: 2 }), false);
});

test("createProgressSync serializes per account and retries failed saves with backoff", async () => {
  const db = new Map();
  let failSaves = 2;
  const timers = [];
  const synced = [];
  let nextId = 1;

  const progressSync = createProgressSync({
    load: async (acct) => db.get(acct) || { fishLog: {}, telescope: { discovered: [], wishes: 0 } },
    save: async (acct, data) => {
      if (failSaves > 0) {
        failSaves -= 1;
        throw new Error("D1 busy");
      }
      db.set(acct, data);
    },
    onSynced: (acct, merged) => synced.push({ acct, merged }),
    baseDelayMs: 100,
    maxDelayMs: 1000,
    setTimer: (fn, ms) => {
      const entry = { id: nextId++, fn, ms, cleared: false };
      timers.push(entry);
      return entry;
    },
    clearTimer: (entry) => {
      entry.cleared = true;
    },
  });

  const a = ALL_CATALOG[0].id;
  const b = ALL_CATALOG[1].id;

  // First sync fails on save -> schedules retry at 100ms
  await progressSync.sync(1, { fishLog: { perch: 2 }, telescope: { discovered: [a], wishes: 1 } });
  assert.equal(progressSync.hasPending(1), true);
  assert.equal(timers.length, 1);
  assert.equal(timers[0].ms, 100);
  assert.equal(synced.length, 0);

  // Trigger first retry -> fails again -> schedules retry at 200ms
  await timers[0].fn();
  assert.equal(progressSync.hasPending(1), true);
  assert.equal(timers.length, 2);
  assert.equal(timers[1].ms, 200);

  // A new sync arrives before the 200ms timer fires: merges pending snapshot, cancels timer, and succeeds
  await progressSync.sync(1, { fishLog: { koi: 3 }, telescope: { discovered: [b], wishes: 2 } });
  assert.equal(timers[1].cleared, true);
  assert.equal(progressSync.hasPending(1), false);
  assert.equal(synced.length, 1);
  assert.deepEqual(db.get(1).fishLog, { perch: 2, koi: 3 });
  assert.deepEqual(new Set(db.get(1).telescope.discovered), new Set([a, b]));
  assert.equal(db.get(1).telescope.wishes, 2);
});

test("createProgressSync retry re-reads stored progress before merging", async () => {
  const db = new Map();
  let failOnce = true;
  const timers = [];
  const a = ALL_CATALOG[0].id;
  const b = ALL_CATALOG[1].id;

  const progressSync = createProgressSync({
    load: async (acct) => db.get(acct) || { fishLog: {}, telescope: { discovered: [], wishes: 0 } },
    save: async (acct, data) => {
      if (failOnce) {
        failOnce = false;
        throw new Error("transient error");
      }
      db.set(acct, data);
    },
    setTimer: (fn, ms) => {
      const entry = { fn, ms, cleared: false };
      timers.push(entry);
      return entry;
    },
    clearTimer: (entry) => { entry.cleared = true; },
  });

  await progressSync.sync(7, { fishLog: { perch: 1 }, telescope: { discovered: [a], wishes: 1 } });
  assert.equal(progressSync.hasPending(7), true);

  // Another device wrote discovery `b` to DB before the retry runs
  db.set(7, { fishLog: { trout: 4 }, telescope: { discovered: [b], wishes: 3 } });

  await timers[0].fn();
  assert.equal(progressSync.hasPending(7), false);
  assert.deepEqual(db.get(7).fishLog, { perch: 1, trout: 4 });
  assert.deepEqual(new Set(db.get(7).telescope.discovered), new Set([a, b]));
  assert.equal(db.get(7).telescope.wishes, 3);
});
