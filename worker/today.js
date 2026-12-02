// The café's "hoje estou..." chalkboard: one line per person (what they are working on today), shown
// to everyone in the café and gone at midnight, Brasília time. The rules here are pure, so the tests
// can import them; installToday (below) puts them in the room.
//
// Whose line it is: the account when logged in, else the browser's random key (worker/index.js keeps it
// on the socket and never sends it on); only a hash of the key is stored. A guest who logs in keeps one
// line: their key's line becomes the account's.
//
// Storage (the room's): "today:<AAAA-MM-DD>" { [owner]: { id, name, color, text, at, n?, tag } }
//   id: a public hash of the owner (for the admin's ✕); tag: the IP's tag (never the IP), for the
//   per-network limit. The daily cron deletes the days before today.
import { cleanLines } from "./notes.js";
import { cleanChat, hasLink } from "./moderation.js";
export const CAFE = "cafe"; // the scene (src/scenes.js)

export const TODAY_MAX = 80; // characters in a line
export const TODAY_LINES = 60; // lines on one day's board
export const TODAY_PER_IP = 3; // lines one network can hold on a day's board
const BRASILIA = -3 * 3600_000; // UTC-3, no daylight saving since 2019
const PLAYER_KEY = /^[a-z0-9-]{16,64}$/i; // as worker/index.js accepts it on hello

export const todayKey = (now) => "today:" + new Date(now + BRASILIA).toISOString().slice(0, 10);

// what goes on the board: { text } ("" takes your line off) or { error }
export function cleanToday(raw) {
  const text = cleanLines(raw, TODAY_MAX, 1);
  if (!text) return { text: "" };
  if (hasLink(text)) return { error: "links are not allowed on the board" };
  const clean = cleanChat(text, TODAY_MAX);
  return clean === null ? { error: "message blocked" } : { text: clean };
}

const hex = async (s) =>
  [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");

// everyone a player's line can belong to: [where a new line goes, ...the others that are also theirs]
export async function todayOwners({ acct, key } = {}) {
  const a = Number.isSafeInteger(acct) && acct >= 0 ? "a:" + acct : null;
  const k = typeof key === "string" && PLAYER_KEY.test(key) ? "k:" + (await hex("today|" + key)).slice(0, 24) : null;
  return [a, k].filter(Boolean);
}
export const lineId = async (owner) => (await hex("today-id|" + owner)).slice(0, 10);

// a day's board with one write applied: { day } or { error }
export function writeToday(day, { owners, id, name, color, n, tag, text, now }) {
  const [owner, ...others] = owners;
  const next = { ...day };
  for (const o of others) delete next[o];
  if (!text) {
    delete next[owner];
    return { day: next };
  }
  const had = next[owner];
  // a new line, or yours written now from another network: that network's 3 lines count
  if (!had || had.tag !== tag) {
    if (Object.entries(next).filter(([o, l]) => o !== owner && l.tag === tag).length >= TODAY_PER_IP) return { error: "this network already has 3 lines on today's board" };
    if (!had && Object.keys(next).length >= TODAY_LINES) return { error: "the board is full for today" };
  }
  next[owner] = { id, name, color: color || "", text, at: now, ...(Number.isSafeInteger(n) && n >= 0 && { n }), tag };
  return { day: next };
}

export function removeToday(day, id) {
  return Object.fromEntries(Object.entries(day || {}).filter(([, l]) => l.id !== id));
}
export function forgetToday(day, owners) {
  return Object.fromEntries(Object.entries(day || {}).filter(([o]) => !owners.includes(o)));
}

// the lines as a browser sees them: newest first, no owner or tag; "mine" on the asker's
export function todayLines(day, owners = []) {
  return Object.entries(day || {})
    .sort(([, a], [, b]) => b.at - a.at)
    .map(([o, l]) => ({ id: l.id, name: l.name, color: l.color, text: l.text, at: l.at, ...(l.n != null && { n: l.n }), ...(owners.includes(o) && { mine: true }) }));
}

// The chalkboard in the room (methods of Room, like worker/rps.js). It is only written from the café,
// and only the café's players get it: when they arrive (hello), when their account changes, and
// whenever a line changes.
//   client -> server: { t: "today", text }   (your line; "" takes it off)
//                     { t: "today", action: "remove", id }   (the admin, by their session)
//   server -> client: { t: "today", lines: [{ id, name, color, text, at, n?, mine? }] }
export function installToday(Room, { roomOf }) {
  Object.assign(Room.prototype, {
    async todayDay(now = Date.now()) {
      return (await this.state.storage.get(todayKey(now))) || {};
    },
    async todaySendTo(ws, day) {
      const p = ws.deserializeAttachment();
      if (!p?.joinedAt || p.left || roomOf(p) !== CAFE) return;
      const owners = await todayOwners({ acct: p.acct, key: p.key });
      try { ws.send(JSON.stringify({ t: "today", lines: todayLines(day ?? (await this.todayDay()), owners) })); } catch {}
    },
    async todayBroadcast(day) {
      for (const ws of this.openSockets()) await this.todaySendTo(ws, day);
    },
    async todayMessage(ws, p, m) {
      if (roomOf(p) !== CAFE) return;
      if (m.action !== undefined && m.action !== "remove") return; // nothing else is asked of the board
      if (m.action === undefined && typeof m.text !== "string") return; // a write is text ("" takes yours off)
      const now = Date.now();
      const error = (msg) => ws.send(JSON.stringify({ t: "error", msg }));
      if (m.action === "remove") {
        if (typeof m.id !== "string" || !(await this.isAdmin(ws, p))) return;
        const day = removeToday(await this.todayDay(now), m.id);
        await this.state.storage.put(todayKey(now), day);
        return this.todayBroadcast(day);
      }
      const spam = this.spamOf(p.ip, now);
      if (spam.mutedUntil > now) return this.tellMuted(ws, spam.mutedUntil);
      const owners = await todayOwners({ acct: p.acct, key: p.key });
      if (!owners.length) return error("reload the page to write on the board");
      const clean = cleanToday(m.text);
      if (clean.error) return error(clean.error);
      const [id, tag] = await Promise.all([lineId(owners[0]), this.tagOf(p.ip)]);
      // from reading the day to writing it back nothing awaits but storage: two writes at once can't lose one
      const out = writeToday(await this.todayDay(now), { owners, id, name: p.name, color: p.color, n: p.acct, tag, text: clean.text, now });
      if (out.error) return error(out.error);
      await this.state.storage.put(todayKey(now), out.day);
      await this.todayBroadcast(out.day);
    },
    // banned players' lines come off the board (like their chat history)
    async todayForget(players) {
      const owners = (await Promise.all(players.map((q) => todayOwners({ acct: q.acct, key: q.key })))).flat();
      if (!owners.length) return;
      const now = Date.now();
      const day = forgetToday(await this.todayDay(now), owners);
      await this.state.storage.put(todayKey(now), day);
      await this.todayBroadcast(day);
    },
    async todayCleanup(now = Date.now()) {
      const keep = todayKey(now);
      const old = [...(await this.state.storage.list({ prefix: "today:" })).keys()].filter((k) => k < keep);
      for (let i = 0; i < old.length; i += 128) await this.state.storage.delete(old.slice(i, i + 128));
    },
  });
}
