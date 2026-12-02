import { test } from "node:test";
import assert from "node:assert/strict";
import { TODAY_MAX, TODAY_LINES, TODAY_PER_IP, todayKey, cleanToday, todayOwners, lineId, writeToday, removeToday, forgetToday, todayLines } from "../worker/today.js";

test("the board's day is Brasília's: 02:59 UTC is still the day before", () => {
  assert.equal(todayKey(Date.UTC(2026, 11, 1, 2, 59)), "today:2026-11-30");
  assert.equal(todayKey(Date.UTC(2026, 11, 1, 3, 0)), "today:2026-12-01");
});

test("cleanToday: one line of 80 characters, the word filter, no links", () => {
  assert.deepEqual(cleanToday("  estudando   three.js \n e tomando café "), { text: "estudando three.js e tomando café" });
  assert.equal(cleanToday("x".repeat(200)).text.length, TODAY_MAX);
  assert.deepEqual(cleanToday(""), { text: "" });
  assert.deepEqual(cleanToday("   "), { text: "" });
  assert.deepEqual(cleanToday(undefined), { text: "" });
  assert.equal(cleanToday("que porra de bug").text, "que lobba de bug");
  assert.ok(cleanToday("vem no meu site.com").error);
  assert.ok(cleanToday("vendo pornhub").error);
});

test("owners: the account first, then the browser's key, hashed; nothing without either", async () => {
  const key = "a".repeat(32);
  const both = await todayOwners({ acct: 5, key });
  assert.equal(both[0], "a:5");
  assert.match(both[1], /^k:[0-9a-f]{24}$/);
  assert.ok(!both[1].includes(key), "the key itself is never kept");
  assert.deepEqual(await todayOwners({ key }), [both[1]]);
  assert.deepEqual(await todayOwners({}), []);
  assert.deepEqual(await todayOwners({ acct: -1, key: "short" }), []);
  assert.match(await lineId("a:5"), /^[0-9a-f]{10}$/);
  assert.notEqual(await lineId("a:5"), await lineId("a:6"));
});

const write = (day, over = {}) => writeToday(day, { owners: ["k:1"], id: "id1", name: "ana", color: "mint", tag: "t1", text: "oi", now: 1000, ...over });

test("one line per owner: writing again replaces it, an empty text takes it off", () => {
  let { day } = write({});
  ({ day } = write(day, { text: "de novo", now: 2000 }));
  assert.deepEqual(Object.keys(day), ["k:1"]);
  assert.equal(day["k:1"].text, "de novo");
  assert.equal(day["k:1"].at, 2000);
  ({ day } = write(day, { text: "" }));
  assert.deepEqual(day, {});
});

test("logging in keeps one line: the guest's line becomes the account's", () => {
  let { day } = write({});
  ({ day } = write(day, { owners: ["a:7", "k:1"], n: 7, text: "logado" }));
  assert.deepEqual(Object.keys(day), ["a:7"]);
  assert.equal(day["a:7"].n, 7);
});

test("limits: 3 lines per network and 60 a day, but a line already there can always change", () => {
  let day = {};
  for (let i = 0; i < TODAY_PER_IP; i++) day = write(day, { owners: ["k:" + i] }).day;
  assert.ok(write(day, { owners: ["k:new"] }).error, "a 4th line from the same network");
  assert.ok(!write(day, { owners: ["k:0"], text: "editado" }).error, "editing your own");
  let full = {};
  for (let i = 0; i < TODAY_LINES; i++) full = write(full, { owners: ["k:" + i], tag: "t" + i }).day;
  assert.ok(write(full, { owners: ["k:x"], tag: "other" }).error, "the 61st line");
});

test("removeToday by id, forgetToday by owner; todayLines hides owners and tags", () => {
  let day = write({}).day;
  day = write(day, { owners: ["a:2"], id: "id2", name: "bia", n: 2, tag: "t2", text: "lendo", now: 3000 }).day;
  const lines = todayLines(day, ["k:1"]);
  assert.deepEqual(lines.map((l) => l.id), ["id2", "id1"], "newest first");
  assert.equal(lines[1].mine, true);
  assert.equal(lines[0].mine, undefined);
  assert.equal(lines[0].n, 2);
  for (const l of lines) assert.deepEqual(Object.keys(l).filter((k) => k === "tag" || k === "owner"), []);
  assert.deepEqual(Object.keys(removeToday(day, "id2")), ["k:1"]);
  assert.deepEqual(Object.keys(forgetToday(day, ["a:2", "nobody"])), ["k:1"]);
  assert.deepEqual(todayLines(undefined), []);
});

test("moving your line to another network counts against that network's 3 lines", () => {
  let day = {};
  for (let i = 0; i < TODAY_PER_IP; i++) day = write(day, { owners: ["k:b" + i], tag: "B" }).day;
  day = write(day, { owners: ["k:me"], tag: "A" }).day;
  assert.ok(write(day, { owners: ["k:me"], tag: "B", text: "de outra rede" }).error, "B already has 3");
  assert.ok(!write(day, { owners: ["k:me"], tag: "A", text: "mesma rede" }).error, "same network: fine");
  assert.ok(!write(day, { owners: ["k:me"], tag: "B", text: "" }).error, "taking it off is always fine");
});
