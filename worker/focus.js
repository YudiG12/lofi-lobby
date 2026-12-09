// The week's focus, in D1 (ADR 032): the time each account kept a fishing line out on the water, by week.
// The room counts it from what it saw (when the line went out, when the fish came in), never from a
// number the browser sends, so the timer can stay in the browser (src/fishing.js).
//
// D1 tables (made on first use, like the accounts'):
//   focus_weeks  (n, week)  ms: the account's focus that week; at: when it last grew (an earlier `at`
//                           wins a tie: who got there first)
//   focus_marks  n          spans: the account's last spans counted (JSON [[from, to]]), so two browsers
//                           of one account fishing at once count that time once
//
// GET /api/focus (anyone reads it): { week, ends, total, people, top: [entry], last: entry | null }
//   entry: { n, name, ms, github? }   github: the login, only when its owner shows it on the profile
//   total, people: the whole town's focus this week, and how many accounts it came from
//   last: who focused the most last week, once no line can still add to it
import { BOARD_SIZE, WEEK_MS, lineSpan, openWeek, splitByWeek, uncounted, weekOf, withCounted } from "../src/focus-rules.js";
import { shownLinks } from "./links.js";

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS focus_weeks (
     n INTEGER NOT NULL, week INTEGER NOT NULL, ms INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (n, week))`,
  `CREATE INDEX IF NOT EXISTS focus_weeks_week ON focus_weeks (week, ms DESC, at)`,
  `CREATE TABLE IF NOT EXISTS focus_marks (n INTEGER PRIMARY KEY, spans TEXT NOT NULL)`,
];
const RANKED = "ORDER BY f.ms DESC, f.at, f.n";

const parseLinks = (json) => {
  try { return JSON.parse(json || "null") || {}; } catch { return {}; }
};
const parseSpans = (json) => {
  try {
    const spans = JSON.parse(json || "[]");
    return Array.isArray(spans) ? spans.filter((s) => Array.isArray(s) && s.length === 2 && s.every(Number.isFinite) && s[0] < s[1]) : [];
  } catch { return []; }
};
const entry = (row) => {
  const { github } = shownLinks(parseLinks(row.links), row.login);
  return { n: row.n, name: row.name || "trainer", ms: row.ms, ...(github && { github }) };
};

/** The week of `now` with nobody in it yet (or with no database to read it from). */
export const emptyBoard = (now = Date.now()) => {
  const week = weekOf(now);
  return { week, ends: week + WEEK_MS, total: 0, people: 0, top: [], last: null };
};

/** The D1 side of the week's focus. `db` is the deploy's D1 binding. */
export class FocusStore {
  constructor(db) {
    this.db = db;
    this.setup = null;
  }
  ready() {
    this.setup ||= this.db.batch(SCHEMA.map((sql) => this.db.prepare(sql))).catch((e) => ((this.setup = null), Promise.reject(e)));
    return this.setup;
  }

  /**
   * Counts a line that was out from `start` to `end` for account `n`. Call it from the room's serialized
   * queue: the mark is read and written back.
   * @returns {Promise<number>} the ms counted
   */
  async credit(n, start, end) {
    await this.ready();
    const span = lineSpan(start, end);
    if (!span) return 0;
    const mark = await this.db.prepare("SELECT spans FROM focus_marks WHERE n = ?").bind(n).first();
    const counted = parseSpans(mark?.spans);
    const weeks = new Map();
    for (const [from, to] of uncounted(span, counted)) {
      for (const { week, ms } of splitByWeek(from, to)) weeks.set(week, (weeks.get(week) || 0) + ms);
    }
    if (!weeks.size) return 0;
    const add = this.db.prepare(
      "INSERT INTO focus_weeks (n, week, ms, at) VALUES (?, ?, ?, ?) ON CONFLICT (n, week) DO UPDATE SET ms = ms + excluded.ms, at = excluded.at",
    );
    await this.db.batch([
      ...[...weeks].map(([week, ms]) => add.bind(n, week, ms, end)),
      this.db
        .prepare("INSERT INTO focus_marks (n, spans) VALUES (?, ?) ON CONFLICT (n) DO UPDATE SET spans = excluded.spans")
        .bind(n, JSON.stringify(withCounted(counted, span))),
    ]);
    return [...weeks.values()].reduce((a, b) => a + b, 0);
  }

  /** The week of `now`: its ranking, the town's total and last week's first place. */
  async board(now = Date.now()) {
    await this.ready();
    const { week, ends } = emptyBoard(now);
    const ranked = (limit) =>
      this.db.prepare(`SELECT f.n, f.ms, a.name, a.login, a.links FROM focus_weeks f JOIN accounts a ON a.n = f.n WHERE f.week = ? ${RANKED} LIMIT ${limit}`);
    const [top, sum, last] = await this.db.batch([
      ranked(BOARD_SIZE).bind(week),
      this.db.prepare("SELECT COALESCE(SUM(ms), 0) AS total, COUNT(*) AS people FROM focus_weeks WHERE week = ?").bind(week),
      ranked(1).bind(week - WEEK_MS),
    ]);
    const lastOver = openWeek(now) === week;
    const town = sum.results[0] || {};
    return {
      week,
      ends,
      total: Number(town.total) || 0,
      people: Number(town.people) || 0,
      top: top.results.map(entry),
      last: lastOver && last.results[0] ? entry(last.results[0]) : null,
    };
  }

  /** @returns {Promise<number>} how many weeks that are over account `n` focused the most */
  async wins(n, now = Date.now()) {
    await this.ready();
    const row = await this.db.prepare(
      `SELECT COUNT(*) AS wins FROM (
         SELECT n, ROW_NUMBER() OVER (PARTITION BY week ORDER BY ms DESC, at, n) AS place FROM focus_weeks WHERE week < ?
       ) WHERE place = 1 AND n = ?`,
    ).bind(openWeek(now), n).first();
    return row?.wins | 0;
  }
}
