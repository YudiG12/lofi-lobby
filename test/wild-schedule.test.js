import { test } from "node:test";
import assert from "node:assert/strict";
import { CHANCE, SPECIES, SPOTS, WATER_SPOTS, WINDOW_MS, phaseAt, sightingOf } from "../src/wild-schedule.js";

const K = Array.from({ length: 2000 }, (_, i) => 1_000_000 + i); // 2000 stretches in a row
const sightings = K.map(sightingOf).filter(Boolean);

test("the same stretch gives the same Pokémon, in the same place, at the same second", () => {
  for (const k of K.slice(0, 50)) assert.deepEqual(sightingOf(k), sightingOf(k));
});

test("about CHANCE of the stretches have one", () => {
  const share = sightings.length / K.length;
  assert.ok(Math.abs(share - CHANCE) < 0.05, `${share}`);
});

test("each one is over before its stretch ends, so two never overlap", () => {
  for (const s of sightings) {
    assert.ok(s.start >= s.k * WINDOW_MS, `${s.k}`);
    assert.ok(s.end <= (s.k + 1) * WINDOW_MS, `${s.k}`);
  }
});

test("Magikarp comes up in the water, the others behind a tree", () => {
  for (const s of sightings) assert.ok((s.species === "magikarp" ? WATER_SPOTS : SPOTS).includes(s.spot), s.species);
  assert.ok(WATER_SPOTS.length > 0);
});

test("every species shows up, the common ones more than Snorlax", () => {
  const count = Object.fromEntries(SPECIES.map((s) => [s.id, 0]));
  for (const s of sightings) count[s.species]++;
  for (const s of SPECIES) assert.ok(count[s.id] > 0, s.id);
  assert.ok(count.eevee > count.snorlax && count.pidgey > count.snorlax);
  assert.ok(Object.entries(count).every(([id, n]) => id === "celebi" || n > count.celebi), "Celebi is the rarest");
});

test("the phases follow each other, and it is hidden before and after", () => {
  const s = sightings.find((x) => x.species === "eevee");
  assert.equal(phaseAt(s, s.start - 1), null);
  assert.deepEqual(phaseAt(s, s.start), { name: "rustle", u: 0 });
  assert.equal(phaseAt(s, s.start + 1500).name, "come-out");
  assert.equal(phaseAt(s, s.start + 2100).name, "out");
  assert.equal(phaseAt(s, s.start + 8100).name, "go-back");
  assert.equal(phaseAt(s, s.start + 9500).name, "go-back"); // walking back takes longer than hopping out
  assert.equal(phaseAt(s, s.end), null);
  assert.equal(phaseAt(null, s.start), null);
});

test("Snorlax walks out slowly, and still ends before his stretch does", () => {
  const s = sightings.find((x) => x.species === "snorlax");
  assert.equal(phaseAt(s, s.start + 1500).name, "come-out");
  assert.equal(phaseAt(s, s.start + 3900).name, "come-out");
  assert.ok(s.end <= (s.k + 1) * WINDOW_MS);
});
