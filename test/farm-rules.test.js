import { test } from "node:test";
import assert from "node:assert/strict";
import { CROPS, CROP_IDS, DRY_MS, KEEP_MS, PER_IP, act, msLeft, publicPlot, stageOf, timeText } from "../src/farm-rules.js";

const NOW = 1_000_000_000;
const empty = () => Array(12).fill(null);
const ann = { owner: "ann", ip: "1111", name: "Ann" };
const bob = { owner: "bob", ip: "2222", name: "Bob" };
const ok = (r) => (assert.equal(r.error, undefined), r.plots);

test("a bed goes dry, sprout, growing, ripe, and is free again if left", () => {
  let plots = ok(act(empty(), { action: "plant", plot: 0, crop: "carrot" }, ann, NOW));
  assert.equal(stageOf(plots[0], NOW), "dry");
  plots = ok(act(plots, { action: "water", plot: 0 }, ann, NOW));
  const { growMs } = CROPS.carrot;
  assert.equal(stageOf(plots[0], NOW), "sprout");
  assert.equal(stageOf(plots[0], NOW + growMs / 2), "growing");
  assert.equal(stageOf(plots[0], NOW + growMs - 1), "growing");
  assert.equal(stageOf(plots[0], NOW + growMs), "ripe");
  assert.equal(stageOf(plots[0], NOW + growMs + KEEP_MS), "empty");
});

test("seeds nobody waters dry out and free the bed", () => {
  const plots = ok(act(empty(), { action: "plant", plot: 3, crop: "sunflower" }, ann, NOW));
  assert.equal(stageOf(plots[3], NOW + DRY_MS - 1), "dry");
  assert.equal(stageOf(plots[3], NOW + DRY_MS), "empty");
  assert.ok(act(plots, { action: "water", plot: 3 }, ann, NOW + DRY_MS).error);
  ok(act(plots, { action: "plant", plot: 3, crop: "carrot" }, bob, NOW + DRY_MS));
});

test("one bed each, and a few per connection", () => {
  let plots = ok(act(empty(), { action: "plant", plot: 0, crop: "carrot" }, ann, NOW));
  assert.match(act(plots, { action: "plant", plot: 1, crop: "carrot" }, ann, NOW).error, /already/);
  for (let i = 1; i < PER_IP; i++) plots = ok(act(plots, { action: "plant", plot: i, crop: "carrot" }, { ...ann, owner: "k" + i }, NOW));
  assert.match(act(plots, { action: "plant", plot: 9, crop: "carrot" }, { ...ann, owner: "fresh" }, NOW).error, /connection/);
  ok(act(plots, { action: "plant", plot: 9, crop: "carrot" }, bob, NOW));
});

test("anyone waters, only the planter harvests, and only when ripe", () => {
  let plots = ok(act(empty(), { action: "plant", plot: 5, crop: "strawberry" }, ann, NOW));
  plots = ok(act(plots, { action: "water", plot: 5 }, bob, NOW));
  assert.ok(act(plots, { action: "water", plot: 5 }, ann, NOW).error, "already watered");
  assert.ok(act(plots, { action: "harvest", plot: 5 }, ann, NOW).error, "not ripe");
  const ripe = NOW + CROPS.strawberry.growMs;
  assert.match(act(plots, { action: "harvest", plot: 5 }, bob, ripe).error, /Ann/);
  assert.equal(ok(act(plots, { action: "harvest", plot: 5 }, ann, ripe))[5], null);
});

test("bad input is refused and changes nothing", () => {
  const plots = empty();
  for (const m of [
    { action: "plant", plot: -1, crop: "carrot" },
    { action: "plant", plot: 12, crop: "carrot" },
    { action: "plant", plot: 0.5, crop: "carrot" },
    { action: "plant", plot: "0", crop: "carrot" },
    { action: "plant", plot: 0, crop: "__proto__" },
    { action: "plant", plot: 0, crop: "gold" },
    { action: "plant", plot: 0, crop: ["carrot"] },
    { action: "plant", plot: 0, crop: { toString: 1 } },
    { action: "harvest", plot: 0 },
    { action: "water", plot: 0 },
    { action: "explode", plot: 0 },
  ])
    assert.ok(act(plots, m, ann, NOW).error, JSON.stringify(m));
  assert.deepEqual(plots, empty());
});

test("a bed shown to a browser carries no owner or address", () => {
  const plot = ok(act(empty(), { action: "plant", plot: 0, crop: "carrot" }, ann, NOW))[0];
  assert.deepEqual(publicPlot(plot, "ann", NOW), { crop: "carrot", at: NOW, watered: 0, name: "Ann", mine: true });
  assert.equal(publicPlot(plot, "bob", NOW).mine, false);
  assert.equal(publicPlot(plot, "", NOW).mine, false);
  assert.equal(publicPlot(plot, "ann", NOW + DRY_MS), null);
});

test("time left and how it reads", () => {
  assert.equal(msLeft({ crop: "carrot", watered: NOW }, NOW), CROPS.carrot.growMs);
  assert.equal(msLeft({ crop: "carrot", watered: 0 }, NOW), 0);
  assert.equal(timeText(61_000), "2 min");
  assert.equal(timeText(40_000), "40 s");
  assert.equal(timeText(10), "1 s");
  assert.equal(CROP_IDS.length, 3);
});
