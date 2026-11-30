// The wall's feature notes are the Markdown files of features/ (features/README.md says how to write one;
// ADR 022). Reading one, and when the board hints at it. No DOM, no three.js: the tests import it.

export const TITLE_MAX = 60;
export const TEXT_MAX = 2000;
export const ALERT_HOURS_MAX = 168; // a week

const HOUR = 3_600_000;
const FIELDS = ["date", "alert", "color", "by"];
// 2026-11-30, 2026-11-30 20:00, 2026-11-30 20:00 -03:00 (no offset: UTC)
const DATE = /^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}:\d{2}))?(?: ?(Z|[+-]\d{2}:\d{2}))?$/;

// Markdown's own rule: lines in a row are one paragraph. List items and blank lines are kept.
const paragraphs = (s) =>
  s.split(/\n\s*\n/)
    .map((p) => p.split("\n").map((l) => l.trim()).filter(Boolean).reduce((out, l) => (out && !/^[-*] /.test(l) ? `${out} ${l}` : out ? `${out}\n${l}` : l), ""))
    .filter(Boolean)
    .join("\n\n");

/**
 * @param {string} file its name ("2026-11-30-emotes.md")
 * @param {string} raw what is in it
 * @returns {{ id: string, title: string, text: string, color: string, by: string, at: number, until: number }}
 *   `until`: when its alert ends (equal to `at` when it has none)
 * @throws {Error} saying what is wrong with it
 */
export function parseFeature(file, raw) {
  const wrong = (what) => new Error(`${file}: ${what}`);
  const m = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(raw.replace(/^﻿/, "").replace(/\r\n?/g, "\n"));
  if (!m) throw wrong("starts with a block of fields between two --- lines");
  const fields = {};
  for (const line of m[1].split("\n").filter((l) => l.trim())) {
    const [, key, value] = /^(\w+):\s*(.*?)\s*$/.exec(line) || [];
    if (!FIELDS.includes(key)) throw wrong(`"${line}" is not one of: ${FIELDS.join(", ")}`);
    fields[key] = value;
  }
  const [, day, time, zone] = DATE.exec(fields.date || "") || [];
  const at = day ? Date.parse(`${day}T${time || "00:00"}${zone || "Z"}`) : NaN;
  if (!Number.isFinite(at) || new Date(`${day}T00:00Z`).toISOString().slice(0, 10) !== day) throw wrong("date is like 2026-11-30 20:00 -03:00");
  const hours = fields.alert ? Number(fields.alert) : 0;
  if (!Number.isInteger(hours) || hours < 0 || hours > ALERT_HOURS_MAX) throw wrong(`alert is whole hours, 0 to ${ALERT_HOURS_MAX}`);
  if (hours && !time) throw wrong("an alert counts from its date: give it a time too, like 2026-11-30 20:00 -03:00");
  const [, title, body] = /^\s*# +(.+?)\s*\n([\s\S]*)$/.exec(m[2]) || [];
  if (!title) throw wrong("after the fields, a title: a line starting with # and a space");
  if (title.length > TITLE_MAX) throw wrong(`the title takes up to ${TITLE_MAX} characters`);
  const text = paragraphs(body);
  if (!text) throw wrong("write a text under the title");
  if (text.length > TEXT_MAX) throw wrong(`the text takes up to ${TEXT_MAX} characters`);
  return { id: file.replace(/\.md$/, ""), title, text, color: fields.color || "", by: fields.by || "", at, until: at + hours * HOUR };
}

/** Every file that reads well, newest first; `onWrong` gets the others, so one bad file can't take the game down. */
export function readFeatures(files, onWrong = () => {}) {
  const out = [];
  for (const [path, raw] of Object.entries(files)) {
    try { out.push(parseFeature(path.split("/").pop(), raw)); } catch (x) { onWrong(x); }
  }
  return out.sort((a, b) => b.at - a.at || (a.id < b.id ? 1 : -1));
}

export const alertOn = (f, now) => f.at <= now && now < f.until;

/** What this browser remembers of an alert it has seen: with another date, it is a new alert. */
export const alertKey = (f) => `${f.id}@${f.at}`;

/** Its alert is on, and was not seen. */
export const isUnseen = (f, seen, now) => alertOn(f, now) && !seen.has(alertKey(f));
