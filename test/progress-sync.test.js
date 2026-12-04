import { test } from "node:test";
import assert from "node:assert/strict";
import { sanitizeFishLog, sanitizeTelescope, mergeProgress, progressEqual } from "../worker/progress.js";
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
