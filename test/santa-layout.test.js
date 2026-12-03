import { test } from "node:test";
import assert from "node:assert/strict";
import { SANTA, SANTA_SEAT, SANTA_MS, SANTA_GRACE_MS, SANTA_REST_MS, photoName, pineHidesSanta, santaRestLeft, santaTimeUp, santaSecondsLeft, santaYear } from "../src/santa-layout.js";
import { SOUTH } from "../src/town-pond.js";
import { FAIR_SIGN } from "../src/fair-sign.js";
import { TTT_SEAT_O } from "../worker/tictactoe.js";

test("the seat beside Santa comes right after the tic-tac-toe chairs", () => {
  assert.equal(SANTA_SEAT, TTT_SEAT_O + 1);
});

test("a minute beside Santa: the town stands you up at 60 s, the room by 65 s", () => {
  const t = Date.UTC(2026, 11, 24, 20);
  assert.equal(santaTimeUp(t, t + SANTA_MS - 1), false);
  assert.equal(santaTimeUp(t, t + SANTA_MS), true);
  assert.equal(santaTimeUp(t, t + SANTA_MS + SANTA_GRACE_MS - 1, SANTA_GRACE_MS), false);
  assert.equal(santaTimeUp(t, t + SANTA_MS + SANTA_GRACE_MS, SANTA_GRACE_MS), true);
  // a seat with no time kept (from before this rule) is free to take
  assert.equal(santaTimeUp(undefined ?? 0, t, SANTA_GRACE_MS), true);
  assert.equal(santaSecondsLeft(t, t), 60);
  assert.equal(santaSecondsLeft(t, t + 59_001), 1);
  assert.equal(santaSecondsLeft(t, t + 75_000), 0);
});

test("the photo says the Christmas it was: December's year, still in January", () => {
  assert.equal(santaYear(Date.UTC(2026, 11, 1)), 2026);
  assert.equal(santaYear(Date.UTC(2026, 11, 31, 23)), 2026);
  assert.equal(santaYear(Date.UTC(2027, 0, 6)), 2026);
});

// the town's bottom row of pines (src/main.js, prepareTown): x from -26.9 by 5.13, at SOUTH.z1 + 1.5
const BOTTOM_ROW = Array.from({ length: 11 }, (_, i) => -26.9 + i * 5.13);
const SIDE_ROWS_X = 32.1;

test("the corner stands on the town's grass at its bottom: off the sand walk, inside the side rows of pines", () => {
  const spots = [SANTA.chair, SANTA.seat, SANTA.sleigh, SANTA.tree, ...SANTA.presents.map(([x, z]) => ({ x, z })), ...SANTA.canes.map(([x, z]) => ({ x, z }))];
  for (const { x, z } of spots) {
    assert.ok(z < SOUTH.z1, `${x}, ${z} past the town's last row`);
    assert.ok(z > SOUTH.paths[3].z1 + 0.5, `${x}, ${z} on the sand walk`); // the walk behind the roller coaster stays open
    assert.ok(x > SOUTH.paths[4].x1 - 0.2, `${x} on the west walk`);
    assert.ok(Math.abs(x) < SIDE_ROWS_X - 3, `${x} in the side pines`);
    assert.ok(Math.hypot(x - FAIR_SIGN.x, z - FAIR_SIGN.z) > 20, `${x}, ${z} by the fair's sign`);
  }
  // you come up to the seat from the walk, and sit within reach
  const SIT_RANGE = 3.6; // src/main.js
  assert.ok(Math.hypot(0, SANTA.seat.z - (SOUTH.paths[3].z1 + 0.4)) < SIT_RANGE);
  // the pieces don't stand in each other
  const chairX = [SANTA.chair.x - 1.7, SANTA.chair.x + 1.7], seatX = [SANTA.seat.x - 0.7, SANTA.seat.x + 0.7], sleighX = [SANTA.sleigh.x - 1.9, SANTA.sleigh.x + 2.1];
  assert.ok(sleighX[1] < chairX[0] && chairX[1] < seatX[0] + 0.5);
});

test("the bottom row's pines in front of the corner step aside, and only those", () => {
  const xs = [SANTA.chair.x, SANTA.seat.x, SANTA.sleigh.x, SANTA.tree.x, ...SANTA.canes.map(([x]) => x), ...SANTA.presents.map(([x]) => x)];
  const lo = Math.min(...xs), hi = Math.max(...xs);
  for (const x of BOTTOM_ROW) {
    const covers = x > lo - 2.5 && x < hi + 2.5; // a pine is ~5 wide: within half of it of a piece, it covers it
    if (covers) assert.ok(pineHidesSanta(x), `the pine at ${x} would hide the corner`);
  }
  // the rest of the row stays: the town's bottom is still closed
  assert.ok(BOTTOM_ROW.filter((x) => !pineHidesSanta(x)).length >= 6);
  // nothing else between the corner and the camera: the bottom row is the next thing south
  assert.ok(SOUTH.z1 + 1.5 - SANTA.seat.z < 5);
});

test("a turn per IP: after the seat beside Santa, a rest before sitting there again", () => {
  const off = Date.UTC(2026, 11, 24, 20);
  assert.equal(santaRestLeft(undefined, off), 0); // never sat: now
  assert.equal(santaRestLeft(off, off), SANTA_REST_MS);
  assert.equal(santaRestLeft(off, off + SANTA_REST_MS - 1), 1);
  assert.equal(santaRestLeft(off, off + SANTA_REST_MS), 0);
  // standing up and sitting straight back down can't start a new minute: the rest is at least as long
  assert.ok(SANTA_REST_MS >= SANTA_MS);
});

test("the photo's name: no control, invisible or direction-changing characters, a name's length", () => {
  const ch = (code) => String.fromCharCode(code);
  assert.equal(photoName("Pedro"), "Pedro");
  // a right-to-left override would turn the date around it into something else
  assert.equal(photoName("ab" + ch(0x202e) + "cd"), "abcd");
  for (const code of [0x0000, 0x001b, 0x007f, 0x00ad, 0x061c, 0x200b, 0x200e, 0x2066, 0x3164, 0xfeff]) assert.equal(photoName("a" + ch(code) + "b"), "ab", code.toString(16));
  assert.equal(photoName(ch(0x200b) + "  "), "trainer");
  assert.equal(photoName(null), "trainer");
  assert.equal(photoName("x".repeat(40)).length, 16);
  assert.equal(photoName("<img src=x onerror=alert(1)>"), "<img src=x onerr"); // only text on a canvas, never HTML
});
