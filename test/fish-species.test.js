import { test } from "node:test";
import assert from "node:assert/strict";
import { FISH_W, FISH_H, FISH_KEY, OUTLINE, RARITIES, SPECIES, eligibleSpecies, fishGrid, fishKey, pickCatch, rollSize, speciesById, tierOdds } from "../src/fish-species.js";

test("every species has metadata and a valid, distinct 24x12 pixel grid with outline", () => {
  const signatures = new Set();
  for (const s of SPECIES) {
    assert.ok(s.id && s.name && s.label, s.id);
    assert.equal(speciesById(s.id).id, s.id);
    const grid = fishGrid(s.id);
    assert.equal(grid.length, FISH_H, `${s.id} height`);
    let filled = 0;
    let outlined = 0;
    for (const row of grid) {
      assert.equal(row.length, FISH_W, `${s.id} width`);
      for (const cell of row) {
        if (cell === null) continue;
        assert.match(cell, /^#[0-9a-f]{6}$/i, `${s.id} color`);
        filled++;
        if (cell === OUTLINE) outlined++;
      }
    }
    assert.ok(filled > 10, `${s.id} has art`);
    assert.ok(outlined > 0, `${s.id} has outline`);
    signatures.add(JSON.stringify(grid));
  }
  assert.equal(signatures.size, SPECIES.length, "each species has a distinct sprite");
  assert.equal(speciesById("unknown").id, SPECIES[0].id);
});

test("eligibility responds to focus time, time of day, rain and scene", () => {
  const ids = (ctx) => new Set(eligibleSpecies(ctx).map((e) => e.species.id));
  const rarities = (ctx) => new Set(eligibleSpecies(ctx).map((e) => e.species.rarity));

  // under a minute nothing bites
  assert.equal(eligibleSpecies({ minutes: 0 }).length, 0);
  // a short focus by day in town: only the common ones that bite by day
  assert.deepEqual(ids({ minutes: 5, night: false, scene: "lobby" }), new Set(["perch", "minnow", "sunfish", "boot"]));
  // at night the moonfish and no sunfish; rain adds the catfish; the Lago adds the trout
  assert.ok(ids({ minutes: 15, night: true }).has("moonfish"));
  assert.ok(!ids({ minutes: 15, night: true }).has("sunfish"));
  assert.ok(ids({ minutes: 15, raining: true }).has("raincat"));
  assert.ok(ids({ minutes: 15, scene: "lago" }).has("trout"));
  // each tier opens at its minutes
  assert.deepEqual(rarities({ minutes: 9 }), new Set(["common"]));
  assert.deepEqual(rarities({ minutes: 10 }), new Set(["common", "uncommon"]));
  assert.deepEqual(rarities({ minutes: 25 }), new Set(["common", "uncommon", "rare"]));
  assert.deepEqual(rarities({ minutes: 50 }), new Set(["common", "uncommon", "rare", "epic"]));
  assert.deepEqual(rarities({ minutes: 90 }), new Set(RARITIES.map((r) => r.id)));
  // the night-only epic (ghost carp) only at night
  assert.ok(ids({ minutes: 60, night: true }).has("ghostfish"));
  assert.ok(!ids({ minutes: 60, night: false }).has("ghostfish"));
});

test("the longer the focus, the rarer the fish", () => {
  const share = (minutes, tiers) => {
    const pool = eligibleSpecies({ minutes, night: true });
    const total = pool.reduce((a, e) => a + e.weight, 0);
    return pool.filter((e) => tiers.includes(e.species.rarity)).reduce((a, e) => a + e.weight, 0) / total;
  };
  const rare = ["rare", "epic", "legendary"];
  assert.equal(share(15, rare), 0);
  assert.ok(share(25, rare) < share(50, rare));
  assert.ok(share(50, rare) < share(90, rare));
  assert.ok(share(5, ["common"]) > share(90, ["common"]));
  for (const m of [0, 10, 25, 50, 90]) assert.ok(Math.abs(Object.values(tierOdds(m)).reduce((a, b) => a + b, 0) - 1) < 1e-9, `odds at ${m} add to 1`);
});

test("a fish's key: its species' code and 8 unambiguous characters", () => {
  const koi = speciesById("koi");
  const key = fishKey(koi, new Uint8Array([0, 1, 2, 3, 28, 29, 30, 31]));
  assert.equal(key, "KOI-0123-WXYZ");
  assert.match(key, FISH_KEY);
  assert.ok(!FISH_KEY.test("KOI-0123-WXYI"), "no I, L, O or U");
  assert.equal(new Set(SPECIES.map((s) => s.code)).size, SPECIES.length, "codes are unique");
  for (const s of SPECIES) {
    const z = rollSize(s, () => 0.5);
    assert.ok(z >= s.size[0] && z <= s.size[1], s.id);
  }
});

test("pickCatch selects across the weighted pool and handles edge inputs", () => {
  const ctx = { minutes: 50, night: true, raining: true, scene: "lago" };
  const pool = eligibleSpecies(ctx);
  const total = pool.reduce((sum, e) => sum + e.weight, 0);
  const seen = new Set();
  let acc = 0;
  for (const entry of pool) {
    const picked = pickCatch(ctx, () => (acc + entry.weight / 2) / total);
    assert.equal(picked.id, entry.species.id);
    seen.add(picked.id);
    acc += entry.weight;
  }
  assert.equal(seen.size, pool.length);

  for (const r of [0, 0.999999, 1, -1, NaN]) {
    const picked = pickCatch({}, () => r);
    assert.ok(SPECIES.some((s) => s.id === picked.id));
  }
});
