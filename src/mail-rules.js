// The town's mail: the rules the room and the browser share (no DOM, no storage, so they can be tested).
//
// A letter goes from one account to another, by account number, never by name: a trainer who renames
// themselves to someone else's name is still their own account, and the room only hands a letter to
// the account it is addressed to (see worker/mail.js and ADR 029).

export const LETTER_MAX = 800; // characters
export const LETTER_LINES = 24;
export const DAY_MAX = 20; // letters an account may send in 24 hours
export const DAY_MS = 24 * 60 * 60_000;
export const SAME_TO_MS = 60_000; // one letter a minute to the same account
export const BOX_MAX = 200; // letters kept in a box (received, not deleted)

/** The papers a letter can be written on. The id travels with the letter; the browser draws it (src/mail.css). */
export const PAPERS = [
  { id: "lined", label: "lined" },
  { id: "parchment", label: "parchment" },
  { id: "picnic", label: "picnic" },
  { id: "stars", label: "starry night" },
  { id: "flowers", label: "flowers" },
  { id: "xmas", label: "christmas" },
];
const PAPER_IDS = new Set(PAPERS.map((p) => p.id));
/** @returns {string} a known paper id (an unknown one becomes the first) */
export const paperOf = (id) => (PAPER_IDS.has(id) ? id : PAPERS[0].id);

/**
 * A letter's text as the room keeps it: control characters out, spaces at the line ends trimmed, at most
 * LETTER_LINES lines and LETTER_MAX characters. @returns {string} "" when nothing is left
 */
export function cleanLetter(raw) {
  if (typeof raw !== "string") return "";
  const lines = raw
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f​-‏‪-‮⁦-⁩]/g, "")
    .split("\n")
    .map((l) => l.trimEnd());
  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  return [...lines.slice(0, LETTER_LINES).join("\n")].slice(0, LETTER_MAX).join("");
}

/**
 * Why a letter may not be sent, or null when it may.
 * @param {object} o
 * @param {number} o.from  the sender's account (-1: a guest)
 * @param {number} o.to    the account it is addressed to
 * @param {boolean} o.exists  that account exists
 * @param {number} o.sentToday  letters the sender sent in the last DAY_MS
 * @param {number} [o.lastToSame]  when the sender last wrote to that account
 * @param {number} o.boxCount  letters in the recipient's box
 * @param {boolean} [o.blocked]  the recipient blocked the sender
 * @param {number} o.now
 */
export function sendRefusal({ from, to, exists, sentToday, lastToSame, boxCount, blocked, now }) {
  if (!(from >= 0)) return "log in with github to send letters";
  if (!Number.isInteger(to) || to < 0 || !exists) return "there is no such trainer";
  if (to === from) return "you cannot write to yourself";
  if (blocked) return "that trainer does not take your letters";
  if (sentToday >= DAY_MAX) return `you sent ${DAY_MAX} letters today: try again tomorrow`;
  if (lastToSame != null && now - lastToSame < SAME_TO_MS) return "wait a minute before writing to them again";
  if (boxCount >= BOX_MAX) return "their mailbox is full";
  return null;
}

/**
 * What an account may see of a letter: the whole of it, or nothing. The room answers "not found" for
 * a letter that is not yours, so nobody learns that it exists.
 * @param {{ from: number, to: number, toGone?: boolean, fromGone?: boolean }} letter
 * @param {number} n  the account asking (-1: a guest)
 * @returns {"to" | "from" | null} the side of the letter n is on
 */
export function sideOf(letter, n) {
  if (!letter || !(n >= 0)) return null;
  if (letter.to === n && !letter.toGone) return "to";
  if (letter.from === n && !letter.fromGone) return "from";
  return null;
}

/** "new" until the recipient opens it, then "opened" (it stays so: opening does not delete it). */
export const statusOf = (letter) => (letter?.openedAt ? "opened" : "new");

/** How many letters in a box are still new. */
export const unreadIn = (letters) => letters.filter((l) => statusOf(l) === "new").length;

/** A date and time for a letter's header, e.g. "Dec 1, 2026 · 14:05" (in the reader's time zone). */
export function letterDate(at, locale = undefined, timeZone = undefined) {
  const d = new Date(at);
  const day = d.toLocaleDateString(locale || "en-US", { month: "short", day: "numeric", year: "numeric", timeZone });
  const time = d.toLocaleTimeString(locale || "en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone });
  return `${day} · ${time}`;
}
