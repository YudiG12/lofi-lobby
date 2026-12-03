// What the top card and the town's sign say about where everyone is (src/scene-count.js).
import test from "node:test";
import assert from "node:assert/strict";
import { countIn, lakeSignHtml, onlineLine } from "../src/scene-count.js";

test("the top card summarizes away players by default and lists every scene when expanded", () => {
  assert.equal(onlineLine(3, { lobby: 3, lago: 0 }, "lobby"), "3 online");
  assert.equal(onlineLine(3, { lobby: 3, lago: 2 }, "lobby"), "3 online · +2");
  assert.equal(onlineLine(3, { lobby: 3, lago: 2, cafe: 1 }, "lobby"), "3 online · +3");
  assert.equal(onlineLine(3, { lobby: 3, lago: 2 }, "lobby", true), "3 online · 2 at the Lago");
  assert.equal(onlineLine(1, { lobby: 4, lago: 1 }, "lago", true), "1 online · 4 in town");
  assert.equal(onlineLine(2, {}, "lobby"), "2 online"); // before the room has said anything
});

test("the sign says who is at the Lago, or invites the first one", () => {
  assert.equal(lakeSignHtml({ lago: 0 }), "the Lago ↑<br>quiet for now: be the first");
  assert.equal(lakeSignHtml({ lago: 1 }), "the Lago ↑<br><b>1</b> person there now");
  assert.equal(lakeSignHtml({ lago: 5 }), "the Lago ↑<br><b>5</b> people there now");
});

test("anything but a whole number from the room counts as nobody", () => {
  for (const bad of [-1, 1.5, "3", null, NaN, Infinity]) assert.equal(countIn({ lago: bad }, "lago"), 0);
  assert.equal(countIn(null, "lago"), 0);
  assert.equal(lakeSignHtml({ lago: "<img>" }), "the Lago ↑<br>quiet for now: be the first"); // never HTML from the wire
});
