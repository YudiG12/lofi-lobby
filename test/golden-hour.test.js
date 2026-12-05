// Golden hour at the Lago: how far into it a moment of the day cycle is (src/golden-hour.js).
import test from "node:test";
import assert from "node:assert/strict";
import { duskAt } from "../src/golden-hour.js";

test("strongest halfway through the change, none by full day or full night", () => {
  assert.equal(duskAt(0.5), 1);
  assert.equal(duskAt(0), 0);
  assert.equal(duskAt(1), 0);
  assert.equal(duskAt(0.1), 0);
  assert.equal(duskAt(0.9), 0);
  assert.ok(duskAt(0.3) > 0 && duskAt(0.3) < 1);
  assert.equal(duskAt(0.35), duskAt(0.65)); // the same going into the night as coming out of it
});
