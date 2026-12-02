import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MAX_REACTORS,
  REACTION_EMOJIS,
  isMessageId,
  isReactionEmoji,
  publicMessage,
  reactionActor,
  toggleReaction,
} from "../worker/reactions.js";

test("only the five fixed emojis and 8-hex message ids are accepted", () => {
  assert.deepEqual(REACTION_EMOJIS, ["heart", "laugh", "eyes", "coffee", "music"]);
  for (const e of REACTION_EMOJIS) assert.equal(isReactionEmoji(e), true);
  assert.equal(isReactionEmoji("fire"), false);
  assert.equal(isReactionEmoji("❤️"), false);
  assert.equal(isReactionEmoji(null), false);

  assert.equal(isMessageId("a1b2c3d4"), true);
  assert.equal(isMessageId("A1B2C3D4"), false);
  assert.equal(isMessageId("short"), false);
  assert.equal(isMessageId(12345678), false);
});

test("actor uses account number when logged in, socket id for guests", () => {
  assert.equal(reactionActor({ id: "abcd1234", acct: 7 }), "a:7");
  assert.equal(reactionActor({ id: "abcd1234", acct: 0 }), "a:0");
  assert.equal(reactionActor({ id: "abcd1234" }), "p:abcd1234");
  assert.equal(reactionActor(null), "");
});

test("toggling adds, counts across players, and removes own reaction cleanly", () => {
  const base = { mid: "11223344", id: "p1", name: "Ana", text: "oi", at: 1000 };

  const r1 = toggleReaction(base, "heart", "p:u1");
  assert.equal(r1.changed, true);
  assert.deepEqual(r1.reactions, { heart: 1 });
  assert.deepEqual(r1.mine, ["heart"]);
  assert.equal(base.rx, undefined); // original not mutated

  const r2 = toggleReaction(r1.msg, "heart", "p:u2");
  assert.equal(r2.changed, true);
  assert.deepEqual(r2.reactions, { heart: 2 });
  assert.deepEqual(r2.mine, ["heart"]);

  const r3 = toggleReaction(r2.msg, "coffee", "p:u1");
  assert.deepEqual(r3.reactions, { heart: 2, coffee: 1 });
  assert.deepEqual(r3.mine, ["heart", "coffee"]);

  // u1 removes heart; u2's heart stays
  const r4 = toggleReaction(r3.msg, "heart", "p:u1");
  assert.deepEqual(r4.reactions, { heart: 1, coffee: 1 });
  assert.deepEqual(r4.mine, ["coffee"]);

  // u2 removes heart and u1 removes coffee -> rx disappears completely
  const r5 = toggleReaction(r4.msg, "heart", "p:u2");
  const r6 = toggleReaction(r5.msg, "coffee", "p:u1");
  assert.equal(r6.reactions, undefined);
  assert.equal(r6.mine, undefined);
  assert.equal("rx" in r6.msg, false);
});

test("publicMessage strips internal actor ids and scopes mine to the asking player", () => {
  const stored = {
    mid: "11223344",
    id: "p1",
    name: "Ana",
    text: "cafézinho?",
    at: 1000,
    rx: { coffee: ["a:3", "p:guest9"], music: ["a:3"] },
  };
  const forOwner = publicMessage(stored, "a:3");
  assert.equal("rx" in forOwner, false);
  assert.deepEqual(forOwner.reactions, { coffee: 2, music: 1 });
  assert.deepEqual(forOwner.mine, ["coffee", "music"]);

  const forOther = publicMessage(stored, "p:someone");
  assert.equal("rx" in forOther, false);
  assert.deepEqual(forOther.reactions, { coffee: 2, music: 1 });
  assert.equal("mine" in forOther, false);
});

test("invalid input is ignored and maxReactors still allows removing own reaction", () => {
  const base = { mid: "11223344", id: "p1", name: "Ana", text: "oi", at: 1000 };
  assert.equal(toggleReaction(base, "bad", "p:u1").changed, false);
  assert.equal(toggleReaction(base, "heart", "").changed, false);

  const r1 = toggleReaction(base, "eyes", "p:u1", 2);
  const r2 = toggleReaction(r1.msg, "eyes", "p:u2", 2);
  const full = toggleReaction(r2.msg, "eyes", "p:u3", 2);
  assert.equal(full.changed, false);
  assert.deepEqual(full.reactions, { eyes: 2 });

  const removed = toggleReaction(r2.msg, "eyes", "p:u1", 2);
  assert.equal(removed.changed, true);
  assert.deepEqual(removed.reactions, { eyes: 1 });
});

test("worst-case 30-message history with maxed reactions stays well under DO 128 KiB limit", () => {
  const rx = Object.fromEntries(
    REACTION_EMOJIS.map((e) => [e, Array.from({ length: MAX_REACTORS }, (_, i) => `p:${String(i).padStart(8, "0")}`)]),
  );
  const history = Array.from({ length: 30 }, (_, i) => ({
    mid: String(i).padStart(8, "0"),
    id: "abcd1234",
    name: "trainer123456789",
    text: "x".repeat(140),
    at: 1700000000000,
    color: "coral",
    rx,
  }));
  const bytes = Buffer.byteLength(JSON.stringify(history), "utf8");
  assert.ok(bytes < 90_000, `expected < 90000 bytes, got ${bytes}`);
});
