// What the top card and the town's sign say about where everyone is (src/scene-count.js).
import test from "node:test";
import assert from "node:assert/strict";
import { awayLine, awayList, countIn, lakeSignHtml, onlineLine } from "../src/scene-count.js";
import { SCENES, isScene, sceneAndInside } from "../src/scenes.js";

test("the top card counts everyone in the game", () => {
  assert.equal(onlineLine(3, { lobby: 3, lago: 0 }, "lobby"), "3 online");
  assert.equal(onlineLine(3, { lobby: 3, lago: 2 }, "lobby"), "5 online");
  assert.equal(onlineLine(1, { lobby: 4, lago: 1 }, "lago"), "5 online"); // your own scene: what you see
  assert.equal(onlineLine(2, {}, "lobby"), "2 online"); // before the room has said anything
});

test("the line under it names only the fullest other place", () => {
  assert.equal(awayLine({ lobby: 3 }, "lobby"), "everyone is here");
  assert.equal(awayLine({}, "lobby"), "everyone is here");
  assert.equal(awayLine({ lobby: 3, lago: 2 }, "lobby"), "2 at the Lago");
  assert.equal(awayLine({ lobby: 4, lago: 1 }, "lago"), "4 in town");
  assert.equal(awayLine({ lobby: 1, lago: 2, cafe: 4 }, "lobby"), "4 at the café · +1 place");
  assert.equal(awayLine({ lago: 1, fazenda: 1, cafe: 1 }, "lobby"), "1 on the farm · +2 places"); // a tie: the scenes' order
  assert.equal(awayList({ lobby: 1, lago: 2, cafe: 4 }, "lobby"), "4 at the café, 2 at the Lago");
  assert.equal(awayList({ lobby: 1 }, "lobby"), "");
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

test("with five scenes full, the line under the count stays one place long", () => {
  const counts = { lobby: 3, lago: 2, fazenda: 1, cafe: 4, cabana: 1 };
  assert.equal(onlineLine(3, counts, "lobby"), "11 online");
  assert.equal(awayLine(counts, "lobby"), "4 at the café · +3 places");
  assert.equal(awayLine(counts, "cabana"), "4 at the café · +3 places");
  assert.equal(awayList(counts, "cabana"), "4 at the café, 3 in town, 2 at the Lago, 1 on the farm");
});

test("the Lago's sign counts who is in its cabin too", () => {
  assert.equal(lakeSignHtml({ lago: 0, cabana: 2 }), "the Lago ↑<br><b>2</b> people there now");
  assert.equal(lakeSignHtml({ lago: 1, cabana: 1 }), "the Lago ↑<br><b>2</b> people there now");
  assert.equal(lakeSignHtml({ lago: 0, cabana: 0, cafe: 3 }), "the Lago ↑<br>quiet for now: be the first"); // the café is in town
});

test("every scene says where someone is, and only scenes with a way in have a go button", () => {
  for (const [id, s] of Object.entries(SCENES)) {
    assert.ok(typeof s.at === "string" && s.at.length > 0, `${id} has no "at"`);
    if (s.within) assert.ok(isScene(s.within), `${id} is within an unknown scene`);
  }
  // a friend's button needs a path or a door to the scene from somewhere
  const reachable = new Set(Object.values(SCENES).flatMap((s) => s.portals.map((p) => p.to)));
  for (const [id, s] of Object.entries(SCENES)) if (s.go) assert.ok(reachable.has(id), `${id} has "go" but no way in`);
  assert.deepEqual(sceneAndInside("lago"), ["lago", "cabana"]);
});
