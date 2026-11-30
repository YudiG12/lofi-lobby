import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { ALERT_HOURS_MAX, TEXT_MAX, TITLE_MAX, alertKey, alertOn, isUnseen, parseFeature, readFeatures } from "../src/feature-notes.js";

const H = 3_600_000;
const AT = Date.UTC(2026, 10, 30, 23);
const note = ({ fields = "date: 2026-11-30 20:00 -03:00\nalert: 48\ncolor: green\nby: Ganeko", title = "# Emotes", text = "Press 1 to 6." } = {}) => `---\n${fields}\n---\n${title}\n\n${text}\n`;
const read = (o) => parseFeature("2026-11-30-emotes.md", typeof o === "string" ? o : note(o));
const DATE = "date: 2026-11-30 20:00 -03:00\nby: Ganeko";

// the notes that go up with the next deploy
for (const file of readdirSync(new URL("../features/", import.meta.url)).filter((f) => f !== "README.md")) {
  test(`features/${file} reads well`, () => {
    assert.match(file, /^[a-z0-9-]+\.md$/, "a name in lower case, digits and dashes");
    assert.doesNotThrow(() => parseFeature(file, readFileSync(new URL("../features/" + file, import.meta.url), "utf8")));
  });
}

test("the example in features/README.md reads well", () => {
  const md = readFileSync(new URL("../features/README.md", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const f = read(/```md\n([\s\S]*?)```/.exec(md)[1]);
  assert.equal(f.title, "Rock, paper, scissors");
  assert.equal(f.until - f.at, 48 * H);
});

test("a whole note", () => {
  assert.deepEqual(read(), { id: "2026-11-30-emotes", title: "Emotes", text: "Press 1 to 6.", color: "green", by: [{ name: "Ganeko", url: "" }], at: AT, until: AT + 48 * H });
});

test("only the date and who made it are needed; without an alert it has none", () => {
  const f = read({ fields: "date: 2026-11-30\nby: Ana" });
  assert.deepEqual([f.at, f.until, f.color], [Date.UTC(2026, 10, 30), Date.UTC(2026, 10, 30), ""]);
  assert.equal(alertOn(f, f.at), false);
  assert.equal(read({ fields: "date: 2026-11-30\nby: Ana\nalert: 0" }).until, Date.UTC(2026, 10, 30));
});

test("dates: with or without a time and an offset", () => {
  for (const [date, at] of [["2026-11-30 20:00", Date.UTC(2026, 10, 30, 20)], ["2026-11-30T20:00Z", Date.UTC(2026, 10, 30, 20)], ["2026-11-30 20:00-03:00", AT], ["2026-11-30 20:00 -03:00", AT], ["2028-02-29", Date.UTC(2028, 1, 29)]])
    assert.equal(read({ fields: `date: ${date}\nby: Ana` }).at, at, date);
  for (const date of ["", "soon", "30/11/2026", "2026-13-01", "2026-02-31", "2026-11-30 25:00", "2026-11-30 20h", "2026-11-30 20:00 BRT", "2027-02-29"])
    assert.throws(() => read({ fields: `date: ${date}\nby: Ana` }), /date is like/, date);
  assert.throws(() => read({ fields: "color: pink" }), /date is like/);
});

test("alerts: whole hours up to a week, and only with a time to count from", () => {
  for (const n of [1, 5, ALERT_HOURS_MAX]) assert.equal(read({ fields: `${DATE}\nalert: ${n}` }).until, AT + n * H);
  for (const n of ["-1", "169", "1.5", "48h", "two", "Infinity", "NaN"]) assert.throws(() => read({ fields: `${DATE}\nalert: ${n}` }), /whole hours/, n);
  assert.throws(() => read({ fields: "date: 2026-11-30\nalert: 24" }), /give it a time/);
});

test("who made it: GitHub logins link to their page, names are just names", () => {
  const by = (v) => read({ fields: `date: 2026-11-30\nby: ${v}` }).by;
  assert.deepEqual(by("@felipe-kommit"), [{ name: "@felipe-kommit", url: "https://github.com/felipe-kommit" }]);
  assert.deepEqual(by("@octocat, Ana Clara ,, @a1"), [{ name: "@octocat", url: "https://github.com/octocat" }, { name: "Ana Clara", url: "" }, { name: "@a1", url: "https://github.com/a1" }]);
  assert.deepEqual(by("https://evil.example"), [{ name: "https://evil.example", url: "" }], "never a link of its own");
  for (const v of ["@", "@-a", "@a-", "@a--b", "@a b", "@a/../b", "@a?x=1", "@javascript:alert(1)", "@ação"]) assert.throws(() => by(v), /is not a GitHub login/, v);
  for (const v of ["", ",", " , "]) assert.throws(() => by(v), /who made it/, v);
  assert.throws(() => read({ fields: "date: 2026-11-30" }), /who made it/);
  assert.throws(() => by("x".repeat(40)), /up to 39/);
  assert.throws(() => by("@" + "x".repeat(40)), /up to 39/);
  assert.equal(by("@" + "x".repeat(39))[0].url.length, "https://github.com/".length + 39);
  assert.throws(() => by("a,b,c,d,e,f,g"), /up to 6 people/);
});

test("what is wrong with a file is said, with its name", () => {
  for (const [raw, why] of [
    ["", /between two ---/], ["# Emotes\n\ntext", /between two ---/], [`---\n${DATE}\n# Emotes\n\ntext`, /between two ---/],
    [note({ fields: `${DATE}\nalerts: 48` }), /"alerts: 48" is not one of/], [note({ fields: `${DATE}\nhello` }), /"hello" is not one of/],
    [note({ title: "Emotes" }), /a title/], [note({ title: "## Emotes" }), /a title/], [note({ title: "#Emotes" }), /a title/],
    [note({ text: "" }), /write a text/], [note({ text: " \n " }), /write a text/],
    [note({ title: "# " + "x".repeat(TITLE_MAX + 1) }), /up to 60/], [note({ text: "x".repeat(TEXT_MAX + 1) }), /up to 2000/],
  ]) assert.throws(() => read(raw), (x) => why.test(x.message) && x.message.startsWith("2026-11-30-emotes.md: "), String(why));
  assert.equal(read({ title: "# " + "x".repeat(TITLE_MAX), text: "y".repeat(TEXT_MAX) }).text.length, TEXT_MAX);
});

test("Windows line ends and a byte order mark change nothing", () => {
  assert.deepEqual(read("﻿" + note().replace(/\n/g, "\r\n")), read());
});

test("wrapped lines are one paragraph; blank lines and lists are kept", () => {
  assert.equal(read({ text: "one\ntwo\n\n\n\nthree\n- a\n- b\nmore of b" }).text, "one two\n\nthree\n- a\n- b more of b");
});

test("HTML stays text (the tab shows it with textContent)", () => {
  assert.equal(read({ text: "<img src=x onerror=alert(1)>" }).text, "<img src=x onerror=alert(1)>");
});

test("newest first; a bad file is told and skipped, the others go on", () => {
  const wrong = [];
  const out = readFeatures({
    "../features/a.md": note({ fields: "date: 2026-11-01\nby: Ana" }), "../features/bad.md": "x",
    "../features/c.md": note({ fields: "date: 2026-11-03\nby: Ana" }), "../features/b.md": note({ fields: "date: 2026-11-01\nby: Ana" }),
  }, (x) => wrong.push(x.message));
  assert.deepEqual(out.map((f) => f.id), ["c", "b", "a"]);
  assert.equal(wrong.length, 1);
  assert.match(wrong[0], /^bad\.md: /);
  assert.deepEqual(readFeatures({}), []);
});

test("an alert is on from its date, for its hours", () => {
  const f = read();
  for (const [now, on] of [[AT - 1, false], [AT, true], [AT + 48 * H - 1, true], [AT + 48 * H, false]]) assert.equal(alertOn(f, now), on);
});

test("seen once, it is not new again: not when its text is fixed, only with another date", () => {
  const f = read(), seen = new Set([alertKey(f)]);
  assert.equal(isUnseen(f, new Set(), AT), true);
  assert.equal(isUnseen(f, seen, AT), false);
  assert.equal(isUnseen(read({ text: "Press 1 to 9." }), seen, AT), false);
  assert.equal(isUnseen(read({ fields: "date: 2026-12-01 20:00 -03:00\nalert: 48\nby: Ana" }), seen, AT + 24 * H), true);
  assert.equal(isUnseen(f, new Set(), AT + 48 * H), false, "over");
});

test("two notes of the same moment are two alerts", () => {
  const a = parseFeature("a.md", note()), b = parseFeature("b.md", note());
  assert.equal(isUnseen(b, new Set([alertKey(a)]), AT), true);
});
