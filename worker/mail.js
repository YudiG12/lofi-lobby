// The town's mail: letters between accounts, kept in D1 (ADR 029). Methods of the Room (installMail).
//
// Who a letter is for is an account number, and who is asking is the account of the connection, which
// the room set from the login session (never from anything the browser says). So a trainer renamed to
// someone else's name still only opens their own box. A letter that is not yours is "not found".
//
// D1 tables (made on first use, like the accounts'):
//   letters      id, from_n, to_n, created_at, paper, body, reply_to, opened_at, to_gone, from_gone
//                to_gone: the recipient deleted it; from_gone: the sender cleared it from "sent".
//                The row goes when both did. An opened letter stays until its recipient deletes it.
//   mail_blocks  (n, blocked_n): n takes no letters from blocked_n
//
// Protocol (JSON over the room's WebSocket; a guest is told to log in):
//   client -> server: { t: "mail-box" }                                 my letters, received and sent
//                     { t: "mail-open", id }                            read one (marks it opened, if it is for me)
//                     { t: "mail-send", to, paper, text, replyTo? }     write one
//                     { t: "mail-delete", id }                          delete it from my box (or from "sent")
//                     { t: "mail-block", n, on }                        take no more letters from n (or again)
//                     { t: "mail-find", q }                             trainers by name or "#number", to write to
//   server -> client: { t: "mail-box", inbox: [letter], sent: [letter], blocked: [n], unread }
//                       a letter: { id, from, fromName, fromColor, to, toName, toColor, at, paper, openedAt,
//                                   replyTo, text? }  (a new letter's text comes when it is opened)
//                     { t: "mail-letter", letter }   (the one asked for, with its text)
//                     { t: "mail-sent", id, to, toName }
//                     { t: "mail-new", from, fromName, unread }   (a letter just arrived)
//                     { t: "mail-unread", unread }
//                     { t: "mail-find", q, found: [{ n, name, color }] }
//                     { t: "mail-error", msg }
import { cleanChat, hasLink } from "./moderation.js";
import { BOX_MAX, DAY_MS, LETTER_MAX, cleanLetter, paperOf, sendRefusal, sideOf } from "../src/mail-rules.js";

export const MAIL_TYPES = ["mail-box", "mail-open", "mail-send", "mail-delete", "mail-block", "mail-find"];

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS letters (
     id INTEGER PRIMARY KEY AUTOINCREMENT, from_n INTEGER NOT NULL, to_n INTEGER NOT NULL,
     created_at INTEGER NOT NULL, paper TEXT NOT NULL, body TEXT NOT NULL, reply_to INTEGER,
     opened_at INTEGER, to_gone INTEGER NOT NULL DEFAULT 0, from_gone INTEGER NOT NULL DEFAULT 0)`,
  `CREATE INDEX IF NOT EXISTS letters_to ON letters (to_n, to_gone, created_at)`,
  `CREATE INDEX IF NOT EXISTS letters_from ON letters (from_n, from_gone, created_at)`,
  `CREATE TABLE IF NOT EXISTS mail_blocks (n INTEGER NOT NULL, blocked_n INTEGER NOT NULL, PRIMARY KEY (n, blocked_n))`,
];
const SENT_SHOWN = 100; // letters listed in "sent"
const FIND_MAX = 8;
const ACCOUNT_MAX = 1_000_000_000;
const accountNumber = (v) => (Number.isInteger(v) && v >= 0 && v < ACCOUNT_MAX ? v : -1);
const letterId = (v) => (Number.isSafeInteger(v) && v > 0 ? v : -1);

/** A row as the rules (src/mail-rules.js) see it. */
export const fromRow = (r) => r && {
  id: r.id, from: r.from_n, to: r.to_n, at: r.created_at, paper: r.paper, text: r.body,
  replyTo: r.reply_to ?? null, openedAt: r.opened_at ?? null, toGone: !!r.to_gone, fromGone: !!r.from_gone,
};

/** The D1 side of the mail. `db` is the deploy's D1 binding. */
export class MailStore {
  constructor(db) {
    this.db = db;
    this.setup = null;
  }
  ready() {
    this.setup ||= this.db.batch(SCHEMA.map((sql) => this.db.prepare(sql))).catch((e) => ((this.setup = null), Promise.reject(e)));
    return this.setup;
  }
  async inbox(n) {
    await this.ready();
    const { results } = await this.db.prepare("SELECT * FROM letters WHERE to_n = ? AND to_gone = 0 ORDER BY created_at DESC LIMIT ?").bind(n, BOX_MAX).all();
    return results.map(fromRow);
  }
  async sent(n) {
    await this.ready();
    const { results } = await this.db.prepare("SELECT * FROM letters WHERE from_n = ? AND from_gone = 0 ORDER BY created_at DESC LIMIT ?").bind(n, SENT_SHOWN).all();
    return results.map(fromRow);
  }
  async get(id) {
    await this.ready();
    return fromRow(await this.db.prepare("SELECT * FROM letters WHERE id = ?").bind(id).first());
  }
  async unread(n) {
    await this.ready();
    return (await this.db.prepare("SELECT COUNT(*) AS c FROM letters WHERE to_n = ? AND to_gone = 0 AND opened_at IS NULL").bind(n).first())?.c | 0;
  }
  /** What sendRefusal needs to know about a letter from `from` to `to`. */
  async sendFacts(from, to, now) {
    await this.ready();
    const [day, last, box, block] = await this.db.batch([
      this.db.prepare("SELECT COUNT(*) AS c FROM letters WHERE from_n = ? AND created_at > ?").bind(from, now - DAY_MS),
      this.db.prepare("SELECT MAX(created_at) AS at FROM letters WHERE from_n = ? AND to_n = ?").bind(from, to),
      this.db.prepare("SELECT COUNT(*) AS c FROM letters WHERE to_n = ? AND to_gone = 0").bind(to),
      this.db.prepare("SELECT 1 AS b FROM mail_blocks WHERE n = ? AND blocked_n = ?").bind(to, from),
    ]);
    return {
      sentToday: day.results[0]?.c | 0,
      lastToSame: last.results[0]?.at ?? null,
      boxCount: box.results[0]?.c | 0,
      blocked: block.results.length > 0,
    };
  }
  /** @returns {Promise<number|null>} the new letter's id, or null if either account was erased meanwhile */
  async add({ from, to, paper, text, replyTo, at }) {
    await this.ready();
    // in the same statement as the insert: an account erased while this letter was on its way (ADR 049)
    // gets no letter after its mail was forgotten
    const row = await this.db.prepare(
      "INSERT INTO letters (from_n, to_n, created_at, paper, body, reply_to) SELECT ?, ?, ?, ?, ?, ? " +
      "WHERE NOT EXISTS (SELECT 1 FROM accounts WHERE n IN (?, ?) AND login LIKE '-deleted-%') RETURNING id",
    ).bind(from, to, at, paper, text, replyTo, from, to).first();
    return row?.id ?? null;
  }
  async markOpened(id, at) {
    await this.db.prepare("UPDATE letters SET opened_at = ? WHERE id = ? AND opened_at IS NULL").bind(at, id).run();
  }
  /**
   * `side` deletes it from that box. Once neither side keeps it, its text is erased at once; the row
   * (who wrote to whom, when) stays a day longer, so deleting letters doesn't reset the sending limits.
   */
  async remove(id, side, now = Date.now()) {
    await this.ready();
    await this.db.batch([
      this.db.prepare(`UPDATE letters SET ${side === "to" ? "to_gone" : "from_gone"} = 1 WHERE id = ?`).bind(id),
      this.db.prepare("UPDATE letters SET body = '' WHERE id = ? AND to_gone = 1 AND from_gone = 1").bind(id),
      this.db.prepare("DELETE FROM letters WHERE to_gone = 1 AND from_gone = 1 AND created_at < ?").bind(now - DAY_MS),
    ]);
  }
  /** An account was deleted (ADR 049): every letter it sent or got, and every block by it or of it, go. */
  async forget(n) {
    await this.ready();
    await this.db.batch([
      this.db.prepare("DELETE FROM letters WHERE from_n = ? OR to_n = ?").bind(n, n),
      this.db.prepare("DELETE FROM mail_blocks WHERE n = ? OR blocked_n = ?").bind(n, n),
    ]);
  }
  /**
   * The daily sweep (Room.archive): letters and blocks naming any deleted account (a tombstone, ADR 049)
   * go, for one that slipped past `forget` (the deletion's second sweep failed).
   */
  async forgetDeleted() {
    await this.ready();
    const gone = "(SELECT n FROM accounts WHERE login LIKE '-deleted-%')";
    await this.db.batch([
      this.db.prepare(`DELETE FROM letters WHERE from_n IN ${gone} OR to_n IN ${gone}`),
      this.db.prepare(`DELETE FROM mail_blocks WHERE n IN ${gone} OR blocked_n IN ${gone}`),
    ]);
  }
  async blocked(n) {
    await this.ready();
    const { results } = await this.db.prepare("SELECT blocked_n FROM mail_blocks WHERE n = ?").bind(n).all();
    return results.map((r) => r.blocked_n);
  }
  async block(n, other, on) {
    await this.ready();
    if (on) await this.db.prepare("INSERT OR IGNORE INTO mail_blocks (n, blocked_n) VALUES (?, ?)").bind(n, other).run();
    else await this.db.prepare("DELETE FROM mail_blocks WHERE n = ? AND blocked_n = ?").bind(n, other).run();
  }
  /** Accounts whose trainer name starts with q (or contains it), for the "to" field. */
  async find(q) {
    await this.ready();
    const like = q.replace(/[\\%_]/g, (c) => "\\" + c);
    const { results } = await this.db.prepare(
      "SELECT n, name, color FROM accounts WHERE name LIKE ? ESCAPE '\\' ORDER BY (name LIKE ? ESCAPE '\\') DESC, n LIMIT ?",
    ).bind(`%${like}%`, `${like}%`, FIND_MAX).all();
    return results;
  }
}

export function installMail(Room, { cleanText }) {
  Object.assign(Room.prototype, {
    // an account being deleted: its mail goes with it (deleteAccount in worker/index.js)
    async forgetMail(n) {
      this.mail ||= new MailStore(this.accounts.db);
      await this.mail.forget(n);
    },
    // once a day (archive in worker/index.js): what a deletion's last sweep missed
    async forgetDeletedMail() {
      if (!this.accounts.on) return;
      this.mail ||= new MailStore(this.accounts.db);
      await this.mail.forgetDeleted();
    },
    async mailMessage(ws, p, m) {
      const fail = (msg) => ws.send(JSON.stringify({ t: "mail-error", msg }));
      if (!this.accounts.on) return fail("the mail is closed here");
      if (p.acct == null) return fail("log in with github to use the mail");
      this.mail ||= new MailStore(this.accounts.db);
      try {
        await this.mailDo(ws, p, m, fail);
      } catch {
        fail("the mail did not answer, try again");
      }
    },
    async mailDo(ws, p, m, fail) {
      const me = p.acct;
      if (m.t === "mail-box") return this.sendMailBox(ws, me);
      if (m.t === "mail-find") return this.mailFind(ws, m.q);
      if (m.t === "mail-send") return this.mailSend(ws, p, m, fail);
      if (m.t === "mail-block") {
        const other = accountNumber(m.n);
        if (other < 0 || other === me) return;
        await this.mail.block(me, other, m.on === true);
        return this.sendMailBox(ws, me);
      }
      const id = letterId(m.id);
      if (id < 0) return;
      const letter = await this.mail.get(id);
      const side = sideOf(letter, me);
      if (!side) return fail("letter not found");
      if (m.t === "mail-open") {
        if (side === "to" && !letter.openedAt) {
          letter.openedAt = Date.now();
          await this.mail.markOpened(id, letter.openedAt);
          // every tab of the account: the flag on the mailbox goes down, the letter is opened everywhere
          this.sendTo(me, { t: "mail-unread", unread: await this.mail.unread(me) });
        }
        const [shown] = await this.mailCards([letter], true);
        return ws.send(JSON.stringify({ t: "mail-letter", letter: shown }));
      }
      if (m.t === "mail-delete") {
        await this.mail.remove(id, side);
        for (const s of this.socketsOf(me)) await this.sendMailBox(s, me);
      }
    },

    // letters with the trainers' names as they are now (a rename shows on old letters too)
    async mailCards(letters, withText) {
      const people = await this.accounts.many([...new Set(letters.flatMap((l) => [l.from, l.to]))]);
      const who = (n) => people.get(n);
      return letters.map((l) => ({
        id: l.id, from: l.from, fromName: who(l.from)?.name || "trainer", fromColor: who(l.from)?.color || "",
        to: l.to, toName: who(l.to)?.name || "trainer", toColor: who(l.to)?.color || "",
        at: l.at, paper: l.paper, openedAt: l.openedAt, replyTo: l.replyTo,
        // a new letter's text waits for it to be opened (the box only shows the envelope)
        ...((withText || l.openedAt) && { text: l.text }),
      }));
    },
    async sendMailBox(ws, me) {
      const [inbox, sent, blocked] = await Promise.all([this.mail.inbox(me), this.mail.sent(me), this.mail.blocked(me)]);
      const cards = await this.mailCards([...inbox, ...sent], false);
      // the sender sees what they wrote, opened or not
      for (const c of cards.slice(inbox.length)) c.text = sent.find((l) => l.id === c.id).text;
      ws.send(JSON.stringify({
        t: "mail-box", inbox: cards.slice(0, inbox.length), sent: cards.slice(inbox.length), blocked,
        unread: inbox.filter((l) => !l.openedAt).length,
      }));
    },
    async mailFind(ws, raw) {
      const text = cleanText(raw, 20).replace(/^@/, "");
      let found = [];
      const number = /^#?(\d{1,9})$/.exec(text);
      if (number) {
        const a = await this.accounts.get(Number(number[1]));
        if (a) found = [{ n: a.n, name: a.name || "trainer", color: a.color || "" }];
      } else if (text.length >= 2) found = (await this.mail.find(text)).map((r) => ({ n: r.n, name: r.name || "trainer", color: r.color || "" }));
      ws.send(JSON.stringify({ t: "mail-find", q: typeof raw === "string" ? raw : "", found }));
    },
    async mailSend(ws, p, m, fail) {
      const me = p.acct;
      const to = accountNumber(m.to);
      // the room's word filter, line by line, and no links: a letter can't be spam or a phishing page
      const cleaned = cleanLetter(m.text);
      if (!cleaned.trim()) return fail("write something first");
      const text = cleanChat(cleaned, LETTER_MAX);
      if (text === null) return fail("that letter is not allowed");
      if (hasLink(text)) return fail("letters can't carry links");
      const now = Date.now();
      const spam = this.spamOf(p.ip, now);
      if (spam.mutedUntil > now) return this.tellMuted(ws, spam.mutedUntil);
      const them = to >= 0 ? await this.accounts.get(to) : null;
      const facts = them ? await this.mail.sendFacts(me, to, now) : {};
      const refusal = sendRefusal({ from: me, to, exists: !!them, now, ...facts });
      if (refusal) return fail(refusal);
      // a reply names a letter that was written to me
      let replyTo = letterId(m.replyTo);
      if (replyTo > 0 && sideOf(await this.mail.get(replyTo), me) !== "to") replyTo = -1;
      const id = await this.mail.add({ from: me, to, paper: paperOf(m.paper), text, replyTo: replyTo > 0 ? replyTo : null, at: now });
      if (id == null) return fail("that account is gone");
      ws.send(JSON.stringify({ t: "mail-sent", id, to, toName: them.name || "trainer" }));
      for (const s of this.socketsOf(me)) if (s !== ws) await this.sendMailBox(s, me);
      if (this.socketsOf(to).length) {
        const unread = await this.mail.unread(to);
        this.sendTo(to, { t: "mail-new", from: me, fromName: p.name, unread });
      }
    },
    // a connection that has an account learns how many letters wait for it (the flag on the mailbox)
    async mailOnLogin(ws, n) {
      if (!this.accounts.on) return;
      this.mail ||= new MailStore(this.accounts.db);
      try { ws.send(JSON.stringify({ t: "mail-unread", unread: await this.mail.unread(n) })); } catch {}
    },
  });
}
