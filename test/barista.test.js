import { test } from "node:test";
import assert from "node:assert/strict";
import { baristaAt } from "../src/barista.js";

const at = { machineX: -8, handX: -2.6 };

test("the barista stays behind the counter, between the machine and the hand-over spot", () => {
  for (let t = 0; t < 40; t += 0.05) {
    const b = baristaAt(at, t);
    assert.ok(b.x >= at.machineX - 1e-9 && b.x <= at.handX + 1e-9, `t ${t}: x ${b.x}`);
  }
});

test("a loop: brews with steam at the machine, carries the cup over, sets it down, walks back", () => {
  const seen = new Set();
  for (let t = 0; t < 16; t += 0.05) {
    const b = baristaAt(at, t);
    if (b.steam) assert.equal(b.x, at.machineX, "steam only while at the machine");
    if (b.frame.startsWith("walkCup")) assert.equal(b.cupOut, false, "the cup is in hand, not on the counter");
    seen.add(b.frame.replace(/[AB]$/, ""));
  }
  for (const f of ["idle", "work", "cup", "walkCup", "walk", "wave"]) assert.ok(seen.has(f), f);
  assert.deepEqual(baristaAt(at, 3), baristaAt(at, 3 + 16 * 5)); // the same on every screen's clock
});
