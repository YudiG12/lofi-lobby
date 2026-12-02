import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { TRAINERS, TRAINER_IDS, isFemaleTrainer, normalizeTrainer, trainerMeta } from "../src/trainers.js";

test("trainers roster includes legacy male/female and the five new trainers with unique ids", () => {
  assert.deepEqual(TRAINER_IDS, ["male", "female", "ethan", "lyra", "hilbert", "brendan", "may"]);
  assert.equal(new Set(TRAINER_IDS).size, TRAINERS.length);
  for (const t of TRAINERS) {
    assert.ok(t.label && typeof t.label === "string");
    assert.ok(t.sheet.startsWith("/assets/personagens/") && t.sheet.endsWith(".png"));
    assert.ok(Number.isInteger(t.defaultCap) && t.defaultCap >= -1 && t.defaultCap < 5);
  }
});

test("normalizeTrainer and trainerMeta accept every valid id and fall back safely to male", () => {
  for (const id of TRAINER_IDS) {
    assert.equal(normalizeTrainer(id), id);
    assert.equal(trainerMeta(id).id, id);
  }
  for (const bad of ["", null, undefined, "red", "pikachu", 123]) {
    assert.equal(normalizeTrainer(bad), "male");
    assert.equal(trainerMeta(bad).id, "male");
  }
  assert.equal(isFemaleTrainer("female"), true);
  assert.equal(isFemaleTrainer("lyra"), true);
  assert.equal(isFemaleTrainer("may"), true);
  assert.equal(isFemaleTrainer("ethan"), false);
  assert.equal(isFemaleTrainer("hilbert"), false);
  assert.equal(isFemaleTrainer("brendan"), false);
});

test("every configured trainer sheet exists on disk as a PNG with matching GRID dimensions for new sheets", () => {
  const root = path.resolve(process.cwd(), "public");
  for (const t of TRAINERS) {
    const file = path.join(root, t.sheet.slice(1));
    assert.ok(fs.existsSync(file), `missing sprite sheet: ${file}`);
    const buf = fs.readFileSync(file);
    assert.equal(buf.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", `invalid PNG header: ${t.sheet}`);
    const w = buf.readUInt32BE(16);
    const h = buf.readUInt32BE(20);
    if (t.id !== "male" && t.id !== "female") {
      // Two 4x4 grids (walk + run) of 32px frames with 2px gaps:
      // width = 2 + 4*(32+2) + 2 + 4*(32+2) = 276, height = 2 + 4*(32+2) = 138
      assert.equal(w, 276, `${t.id} width should match 32px 4x4 walk+run GRID`);
      assert.equal(h, 138, `${t.id} height should match 32px 4x4 walk+run GRID`);
    } else {
      assert.ok(w > 0 && h > 0);
    }
  }
});
