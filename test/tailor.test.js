import { test } from "node:test";
import assert from "node:assert/strict";
import { EXCLUSIVE_CAPS, FREE_CAPS, TAILOR_FROM_H, TAILOR_MS, TAILOR_TO_H, capOfItem, dayOf, drawOffers, isExclusiveCap, itemOfCap, planVisit, tailorHere } from "../src/tailor.js";
import { speciesById } from "../src/fish-species.js";

// a repeatable "random"
const seeded = (seed) => () => ((seed = (seed * 1664525 + 1013904223) % 2 ** 32) / 2 ** 32);

test("the tailor's hats come after the 5 caps everyone has, and map both ways", () => {
  EXCLUSIVE_CAPS.forEach((c, i) => {
    assert.equal(capOfItem(c.id), FREE_CAPS + i);
    assert.equal(itemOfCap(FREE_CAPS + i), c.id);
    assert.ok(isExclusiveCap(FREE_CAPS + i));
    assert.equal(c.tones.length, 3);
  });
  for (const c of [-1, 0, 4, FREE_CAPS + EXCLUSIVE_CAPS.length, 5.5, "5"]) assert.ok(!isExclusiveCap(c), String(c));
  assert.equal(capOfItem("cap-nope"), -1);
});

test("one visit a day, an hour long, between 9:00 and 23:00 in Brasília", () => {
  for (let seed = 1; seed < 200; seed++) {
    const day = 20_000 + seed;
    const v = planVisit(day, seeded(seed));
    assert.equal(v.until - v.at, TAILOR_MS);
    assert.equal(dayOf(v.at), day);
    assert.equal(dayOf(v.until - 1), day);
    const brt = new Date(v.at - 3 * 3600_000);
    const h = brt.getUTCHours() + brt.getUTCMinutes() / 60;
    assert.ok(h >= TAILOR_FROM_H && h < TAILOR_TO_H, `starts at ${h}`);
    assert.equal(v.at % 60_000, 0);
    assert.ok(tailorHere(v, v.at) && tailorHere(v, v.until - 1) && !tailorHere(v, v.until) && !tailorHere(v, v.at - 1));
  }
});

test("three offers of different caps, easy to hard, for fish that exist", () => {
  for (let seed = 1; seed < 200; seed++) {
    const offers = drawOffers(seeded(seed));
    assert.equal(offers.length, 3);
    assert.equal(new Set(offers.map((o) => o.item)).size, 3);
    for (const o of offers) {
      assert.ok(capOfItem(o.item) >= FREE_CAPS);
      for (const w of o.wants) assert.equal(speciesById(w.s).id, w.s) && assert.ok(w.n >= 1);
    }
    const tiers = offers.map((o) => o.wants.map((w) => speciesById(w.s).rarity));
    assert.ok(tiers[0].every((t) => t === "common" || t === "uncommon"));
    assert.ok(tiers[1].includes("rare"));
    assert.ok(tiers[2].some((t) => t === "epic" || t === "legendary"));
  }
});

test("each hat is its own shape, 18 wide, centred, with a brim and only known colours", () => {
  const shapes = new Set();
  for (const h of EXCLUSIVE_CAPS) {
    assert.ok(h.shape.length >= 6 && h.shape.length <= 18, h.id);
    for (const row of h.shape) {
      assert.equal(row.length, 18, `${h.id}: ${row}`);
      assert.match(row, /^[.lsdak]+$/, h.id);
      const first = row.search(/[^.]/),
        last = row.length - 1 - [...row].reverse().join("").search(/[^.]/);
      assert.ok(Math.abs((first + last) / 2 - 8.5) <= 0.5, `${h.id} row centred: ${row}`);
    }
    assert.match(h.shape.at(-1), /^\.?k{16,18}\.?$/, `${h.id} ends with an outlined brim`);
    assert.equal(h.accent.length, 3);
    shapes.add(h.shape.join("\n"));
  }
  assert.equal(shapes.size, EXCLUSIVE_CAPS.length);
});
