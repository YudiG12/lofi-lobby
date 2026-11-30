import test from "node:test";
import assert from "node:assert/strict";
import { dressSheet, gateLook, lookOf, piecesOf } from "../src/look.js";

test("piecesOf keeps the known ids, drops the rest, and forgets order", () => {
  assert.deepEqual(piecesOf([2, 1, 1, 3, 1.5, "2", -1]), [1, 2]);
  assert.deepEqual(piecesOf(null), []);
  assert.deepEqual(piecesOf([1, 2, 1, 2]), [1, 2]);
});

test("gateLook drops the gold headphones unless there is a merged pull request", () => {
  const asked = { hair: 0, top: 0, bottom: 0, skin: 0, acc: 9, pieces: [1, 2, 9] };
  assert.deepEqual(gateLook(asked, 0).pieces, [1]);
  assert.deepEqual(gateLook(asked, 1).pieces, [1, 2]);
  assert.deepEqual(lookOf(asked), { hair: 0, top: 0, bottom: 0, skin: 0, acc: 1, pieces: [1, 2] });
  assert.equal(lookOf({ hair: 99, pieces: "nope" }).hair, -1);
  assert.deepEqual(lookOf({ hair: 99, pieces: "nope" }).pieces, []);
});

test("the scarf paints deep red, and gold headphones replace the teal pair", () => {
  const width = 32;
  const frame = { x: 0, y: 0, w: 32, h: 32, dir: "down" };
  const sheet = () => {
    const d = new Uint8ClampedArray(width * 40 * 4);
    for (let y = 4; y < 28; y++)
      for (let x = 10; x < 22; x++) {
        const i = (y * width + x) * 4;
        // male skin, so the face is found and the scarf has a neck to sit on
        d[i] = 248; d[i + 1] = 208; d[i + 2] = 184; d[i + 3] = 255;
      }
    return d;
  };
  const count = (d, rgb) => {
    let n = 0;
    for (let i = 0; i < d.length; i += 4)
      if (d[i] === rgb[0] && d[i + 1] === rgb[1] && d[i + 2] === rgb[2] && d[i + 3] === 255) n++;
    return n;
  };
  const scarf = sheet();
  dressSheet(scarf, width, "male", { pieces: [1] }, [frame]);
  assert.ok(count(scarf, [176, 36, 44]) > 0, "deep red scarf pixels");

  const gold = sheet();
  dressSheet(gold, width, "male", { acc: 1, pieces: [2] }, [frame]);
  assert.ok(count(gold, [232, 184, 64]) > 0, "gold band");
  assert.equal(count(gold, [72, 192, 176]), 0, "teal pair stays off");

  const teal = sheet();
  dressSheet(teal, width, "male", { acc: 1, pieces: [] }, [frame]);
  assert.ok(count(teal, [72, 192, 176]) > 0, "teal pair when gold is off");
});
