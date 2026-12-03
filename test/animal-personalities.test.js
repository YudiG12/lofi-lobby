import { test } from "node:test";
import assert from "node:assert/strict";
import { CATS, catPhrase } from "../src/cat.js";
import { OWLS, owlPhrase } from "../src/owl.js";

test("every cat has distinct personality traits and non-empty phrase pools", () => {
  const personalities = new Set();
  const seenFeedPhrases = new Set();
  const seenRidePhrases = new Set();

  for (const cat of CATS) {
    assert.ok(cat.personality, `${cat.id} should define a personality`);
    assert.ok(!personalities.has(cat.personality), `${cat.id} personality must be unique`);
    personalities.add(cat.personality);

    assert.ok(cat.speed > 0);
    assert.ok(cat.minSitMs > 0);
    assert.ok(cat.eatMs > 0);
    assert.ok(cat.rideMs > 0);
    assert.ok(cat.feedRideChance >= 0 && cat.feedRideChance <= 1);
    assert.ok(cat.rideChance >= 0 && cat.rideChance <= 1);

    assert.ok(Array.isArray(cat.phrases) && cat.phrases.length >= 4, `${cat.id} needs feed phrases`);
    assert.ok(Array.isArray(cat.ridePhrases) && cat.ridePhrases.length >= 3, `${cat.id} needs ride phrases`);

    for (const line of cat.phrases) {
      assert.ok(!seenFeedPhrases.has(line), `duplicate feed phrase: ${line}`);
      seenFeedPhrases.add(line);
    }
    for (const line of cat.ridePhrases) {
      assert.ok(!seenRidePhrases.has(line), `duplicate ride phrase: ${line}`);
      seenRidePhrases.add(line);
    }
  }
});

test("catPhrase selects from the requested cat and handles edge indices", () => {
  for (const cat of CATS) {
    assert.ok(cat.phrases.includes(catPhrase(cat.id, "feed", 0)));
    assert.ok(cat.phrases.includes(catPhrase(cat.id, "feed", -7)));
    assert.ok(cat.ridePhrases.includes(catPhrase(cat.id, "ride", 123)));
  }
  assert.equal(typeof catPhrase("unknown", "feed", 5), "string");
  assert.equal(typeof catPhrase("unknown", "ride", NaN), "string");
});

test("every owl has distinct behavior traits and unique visit phrases", () => {
  const personalities = new Set();
  const seenPhrases = new Set();

  for (const owl of OWLS) {
    assert.ok(owl.personality);
    assert.ok(!personalities.has(owl.personality));
    personalities.add(owl.personality);

    assert.ok(owl.speed > 0);
    assert.ok(owl.perchMs > 0);
    assert.ok(owl.visitMs > 0);
    assert.ok(owl.visitChance >= 0 && owl.visitChance <= 1);
    assert.ok(Array.isArray(owl.visitPhrases) && owl.visitPhrases.length >= 3);

    for (const line of owl.visitPhrases) {
      assert.ok(!seenPhrases.has(line), `duplicate owl phrase: ${line}`);
      seenPhrases.add(line);
    }
    assert.ok(owl.visitPhrases.includes(owlPhrase(owl.id, 42)));
  }
  assert.equal(typeof owlPhrase("unknown", -1), "string");
});
