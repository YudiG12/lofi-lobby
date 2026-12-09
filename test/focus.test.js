import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { DAY_MS, LINE_MAX_MS, WEEK_MS, championText, endsIn, focusTime, lineSpan, openWeek, splitByWeek, uncounted, weekOf, withCounted } from "../src/focus-rules.js";
import { FocusStore, emptyBoard } from "../worker/focus.js";

const MIN = 60_000;
const monday = Date.UTC(2026, 11, 7); // Monday 7 December 2026, 00:00 UTC

test("a week starts on Monday at 00:00 UTC", () => {
  assert.equal(new Date(monday).getUTCDay(), 1);
  assert.equal(weekOf(monday), monday);
  assert.equal(weekOf(monday + 3 * DAY_MS + 5 * MIN), monday);
  assert.equal(weekOf(monday + WEEK_MS - 1), monday);
  assert.equal(weekOf(monday + WEEK_MS), monday + WEEK_MS);
  assert.equal(weekOf(monday - 1), monday - WEEK_MS);
  assert.equal(weekOf(0), Date.UTC(1969, 11, 29));
});

test("what counts of a line: never before it went out, never past the longest focus", () => {
  const end = monday + 2 * DAY_MS;
  assert.deepEqual(lineSpan(end - 25 * MIN, end), [end - 25 * MIN, end]);
  assert.deepEqual(lineSpan(end - 10 * 60 * MIN, end), [end - LINE_MAX_MS, end], "a line left out all day counts the longest focus");
  assert.equal(lineSpan(end, end), null);
  assert.equal(lineSpan(Number.NaN, end), null);
  assert.equal(lineSpan("0", end), null);
});

test("time already counted for an account never counts twice, and the rest of a line still counts", () => {
  const t = monday + DAY_MS;
  assert.deepEqual(uncounted([t, t + 60 * MIN], []), [[t, t + 60 * MIN]]);
  assert.deepEqual(uncounted([t, t + 60 * MIN], [[t + 30 * MIN, t + 45 * MIN]]), [[t, t + 30 * MIN], [t + 45 * MIN, t + 60 * MIN]]);
  assert.deepEqual(uncounted([t, t + 25 * MIN], [[t - 5 * MIN, t + 25 * MIN]]), []);
  assert.deepEqual(withCounted([[t + 30 * MIN, t + 45 * MIN]], [t, t + 60 * MIN]), [[t, t + 60 * MIN]]);
  assert.deepEqual(withCounted([[t, t + 10 * MIN]], [t + 20 * MIN, t + 30 * MIN]), [[t, t + 10 * MIN], [t + 20 * MIN, t + 30 * MIN]]);
  assert.deepEqual(withCounted([[t, t + 10 * MIN]], [t + 5 * 60 * MIN, t + 5 * 60 * MIN + 10 * MIN]), [[t + 5 * 60 * MIN, t + 5 * 60 * MIN + 10 * MIN]], "spans no line can reach any more are let go");
});

test("a week is over once the longest line out across its end is in", () => {
  assert.equal(openWeek(monday + 60 * MIN), monday - WEEK_MS);
  assert.equal(openWeek(monday + LINE_MAX_MS), monday);
});

test("a line out across midnight on Sunday counts in each week its own minutes", () => {
  assert.deepEqual(splitByWeek(monday - 10 * MIN, monday + 15 * MIN), [
    { week: monday - WEEK_MS, ms: 10 * MIN },
    { week: monday, ms: 15 * MIN },
  ]);
  assert.deepEqual(splitByWeek(monday, monday + 25 * MIN), [{ week: monday, ms: 25 * MIN }]);
  assert.deepEqual(splitByWeek(monday, monday), []);
});

test("focus reads in minutes, then hours", () => {
  assert.equal(focusTime(0), "0 min");
  assert.equal(focusTime(45 * MIN + 59_999), "45 min");
  assert.equal(focusTime(3 * 60 * MIN), "3 h");
  assert.equal(focusTime(12 * 60 * MIN + 5 * MIN), "12 h 05 min");
  assert.equal(focusTime(-5), "0 min");
  assert.match(championText(1), /one week/);
  assert.match(championText(3), /3 weeks/);
});

function fakeD1() {
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE accounts (n INTEGER PRIMARY KEY, login TEXT, name TEXT, color TEXT, links TEXT)");
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => db.prepare(sql).run(...args),
    _all: () => ({ results: /^\s*SELECT/i.test(sql) ? db.prepare(sql).all(...args) : (db.prepare(sql).run(...args), []) }),
  });
  return { prepare: (sql) => stmt(sql), batch: async (list) => list.map((s) => s._all()), raw: db };
}

test("the store adds up each account's week and ranks it, first to get there first", async () => {
  const d1 = fakeD1();
  d1.raw.exec(`INSERT INTO accounts VALUES (1, 'ana', 'Ana', '#f00', '{"github":true}'), (2, 'bia', 'Bia', '', NULL), (3, 'caio', 'Caio', '', NULL)`);
  const focus = new FocusStore(d1);
  const at = (h) => monday + DAY_MS + h * 60 * MIN;

  assert.equal(await focus.credit(1, at(0), at(0) + 50 * MIN), 50 * MIN);
  assert.equal(await focus.credit(2, at(1), at(1) + 25 * MIN), 25 * MIN);
  assert.equal(await focus.credit(2, at(2), at(2) + 25 * MIN), 25 * MIN);
  assert.equal(await focus.credit(3, at(3), at(3) + 15 * MIN), 15 * MIN);
  assert.equal(await focus.credit(1, at(0) + 20 * MIN, at(0) + 50 * MIN), 0, "the same time from a second browser");
  assert.equal(await focus.credit(1, at(0) + 30 * MIN, at(0) + 60 * MIN), 10 * MIN, "only its minutes nobody counted yet");

  const board = await focus.board(at(5));
  assert.equal(board.week, monday);
  assert.equal(board.ends, monday + WEEK_MS);
  assert.equal(board.total, 125 * MIN);
  assert.equal(board.people, 3);
  assert.deepEqual(board.top.map((e) => [e.n, e.ms]), [[1, 60 * MIN], [2, 50 * MIN], [3, 15 * MIN]]);
  assert.deepEqual(board.top[0], { n: 1, name: "Ana", ms: 60 * MIN, github: "ana" });
  assert.equal(board.top[1].github, undefined, "a login its owner doesn't show stays hidden");
  assert.equal(board.last, null);

  await focus.credit(3, at(6), at(6) + 35 * MIN);
  assert.deepEqual((await focus.board(at(7))).top.slice(1).map((e) => e.n), [2, 3], "a tie goes to who got there first");
});

test("a short line pulled first from a second browser leaves the long line its own minutes", async () => {
  const d1 = fakeD1();
  d1.raw.exec("INSERT INTO accounts VALUES (1, 'ana', 'Ana', '', NULL)");
  const focus = new FocusStore(d1);
  const ten = monday + DAY_MS + 10 * 60 * MIN;
  assert.equal(await focus.credit(1, ten + 30 * MIN, ten + 45 * MIN), 15 * MIN);
  assert.equal(await focus.credit(1, ten, ten + 60 * MIN), 45 * MIN);
  assert.equal((await focus.board(ten + 61 * MIN)).top[0].ms, 60 * MIN);
});

test("the town's total is kept whole, however big", async () => {
  const d1 = fakeD1();
  d1.raw.exec("INSERT INTO accounts VALUES (1, 'ana', 'Ana', '', NULL)");
  const focus = new FocusStore(d1);
  await focus.ready();
  d1.raw.exec(`INSERT INTO focus_weeks VALUES (1, ${monday}, 3000000000, ${monday})`);
  assert.equal((await focus.board(monday + DAY_MS)).total, 3_000_000_000);
});

test("a week's first place earns a medal once the week is over", async () => {
  const d1 = fakeD1();
  d1.raw.exec("INSERT INTO accounts VALUES (1, 'ana', 'Ana', '', NULL), (2, 'bia', 'Bia', '', NULL)");
  const focus = new FocusStore(d1);
  const weekAt = (w, h = 30) => monday + w * WEEK_MS + h * 60 * MIN;

  await focus.credit(1, weekAt(0), weekAt(0) + 50 * MIN);
  await focus.credit(2, weekAt(0, 31), weekAt(0, 31) + 25 * MIN);
  assert.equal(await focus.wins(1, weekAt(0, 40)), 0, "not while the week goes on");
  assert.equal(await focus.wins(1, monday + WEEK_MS + 60 * MIN), 0, "nor while a line out across its end can still come in");
  assert.equal((await focus.board(monday + WEEK_MS + 60 * MIN)).last, null);
  assert.equal(await focus.wins(1, weekAt(1)), 1);

  await focus.credit(2, weekAt(1), weekAt(1) + 90 * MIN);
  await focus.credit(1, weekAt(2), weekAt(2) + 25 * MIN);
  const now = weekAt(3);
  assert.equal(await focus.wins(1, now), 2);
  assert.equal(await focus.wins(2, now), 1);

  const board = await focus.board(now);
  assert.deepEqual(board.top, []);
  assert.equal(board.last.n, 1, "last week's first place");
});

test("with nobody yet the board still says which week it is", () => {
  const board = emptyBoard(monday + 3 * DAY_MS);
  assert.equal(board.week, monday);
  assert.equal(board.ends, monday + WEEK_MS);
  assert.deepEqual(board.top, []);
});

test("the paper says how long until the week starts over", () => {
  const ends = monday + WEEK_MS;
  assert.equal(endsIn(ends, ends - 12 * 60 * MIN), "ends in 12 h", "Sunday at noon (UTC)");
  assert.equal(endsIn(ends, ends - 36 * 60 * MIN), "ends in 1 day", "Saturday at noon (UTC)");
  assert.equal(endsIn(ends, monday + 3 * DAY_MS), "ends in 4 days");
  assert.equal(endsIn(ends, ends - 30_000), "ends in 1 min");
});
