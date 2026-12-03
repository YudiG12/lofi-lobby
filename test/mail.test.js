import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { BOX_MAX, DAY_MAX, LETTER_LINES, LETTER_MAX, PAPERS, SAME_TO_MS, cleanLetter, paperOf, sendRefusal, sideOf, statusOf, unreadIn } from "../src/mail-rules.js";
import { MailStore } from "../worker/mail.js";

const now = 1_000_000_000;
const ok = { from: 1, to: 2, exists: true, sentToday: 0, lastToSame: null, boxCount: 0, blocked: false, now };

test("only an account writes, to another account that exists", () => {
  assert.equal(sendRefusal(ok), null);
  assert.match(sendRefusal({ ...ok, from: -1 }), /log in/);
  assert.match(sendRefusal({ ...ok, exists: false }), /no such/);
  assert.match(sendRefusal({ ...ok, to: "2" }), /no such/);
  assert.match(sendRefusal({ ...ok, to: 1 }), /yourself/);
});

test("the limits: blocked, a day's letters, one a minute to the same trainer, a full box", () => {
  assert.match(sendRefusal({ ...ok, blocked: true }), /does not take/);
  assert.match(sendRefusal({ ...ok, sentToday: DAY_MAX }), /tomorrow/);
  assert.equal(sendRefusal({ ...ok, sentToday: DAY_MAX - 1 }), null);
  assert.match(sendRefusal({ ...ok, lastToSame: now - 1000 }), /wait a minute/);
  assert.equal(sendRefusal({ ...ok, lastToSame: now - SAME_TO_MS }), null);
  assert.match(sendRefusal({ ...ok, boxCount: BOX_MAX }), /full/);
});

test("a letter is read only by its recipient (or its sender), whatever their names", () => {
  const letter = { from: 1, to: 2 };
  assert.equal(sideOf(letter, 2), "to");
  assert.equal(sideOf(letter, 1), "from");
  assert.equal(sideOf(letter, 3), null); // someone renamed to the recipient's name is still account 3
  assert.equal(sideOf(letter, -1), null);
  assert.equal(sideOf(null, 2), null);
  assert.equal(sideOf({ ...letter, toGone: true }, 2), null);
  assert.equal(sideOf({ ...letter, fromGone: true }, 1), null);
});

test("new until opened, and opened stays opened", () => {
  assert.equal(statusOf({}), "new");
  assert.equal(statusOf({ openedAt: now }), "opened");
  assert.equal(unreadIn([{}, { openedAt: 1 }, {}]), 2);
});

test("a letter's text: lines kept, blanks around and control characters out, cut to size", () => {
  assert.equal(cleanLetter("\n\n dear you,\r\nhi  \n\n"), " dear you,\nhi");
  assert.equal(cleanLetter("a\u0007b‮c"), "abc");
  assert.equal(cleanLetter(42), "");
  assert.equal(cleanLetter("x".repeat(LETTER_MAX + 50)).length, LETTER_MAX);
  assert.equal(cleanLetter(Array(LETTER_LINES + 10).fill("l").join("\n")).split("\n").length, LETTER_LINES);
});

test("papers: a known id, or the first one", () => {
  assert.equal(paperOf("stars"), "stars");
  assert.equal(paperOf("<script>"), PAPERS[0].id);
});

// D1 over node's sqlite: enough of prepare/bind/first/all/run/batch for MailStore
function fakeD1() {
  const db = new DatabaseSync(":memory:");
  db.exec("CREATE TABLE accounts (n INTEGER PRIMARY KEY, name TEXT, color TEXT, login TEXT)"); // as the real table (worker/accounts.js): a letter checks the login of a deleted account
  const stmt = (sql, args = []) => ({
    bind: (...a) => stmt(sql, a),
    first: async () => db.prepare(sql).get(...args) ?? null,
    all: async () => ({ results: db.prepare(sql).all(...args) }),
    run: async () => db.prepare(sql).run(...args),
    _all: () => ({ results: /^\s*(SELECT|INSERT[\s\S]*RETURNING)/i.test(sql) ? db.prepare(sql).all(...args) : (db.prepare(sql).run(...args), []) }),
  });
  return { prepare: (sql) => stmt(sql), batch: async (list) => list.map((s) => s._all()), raw: db };
}

test("the store keeps letters until the recipient deletes them, and each side only sees its own", async () => {
  const d1 = fakeD1();
  d1.raw.exec("INSERT INTO accounts (n, name, color) VALUES (1, 'ana', ''), (2, 'bia', ''), (3, 'Anabel', '')");
  const mail = new MailStore(d1);
  const id = await mail.add({ from: 1, to: 2, paper: "stars", text: "oi bia", replyTo: null, at: now });
  assert.equal(await mail.unread(2), 1);
  assert.deepEqual((await mail.inbox(2)).map((l) => l.id), [id]);
  assert.deepEqual(await mail.inbox(1), []);
  assert.deepEqual((await mail.sent(1)).map((l) => l.text), ["oi bia"]);

  await mail.markOpened(id, now + 5);
  await mail.markOpened(id, now + 99); // opening again keeps the first time
  assert.equal((await mail.get(id)).openedAt, now + 5);
  assert.equal(await mail.unread(2), 0);
  assert.equal((await mail.inbox(2)).length, 1, "an opened letter stays");

  await mail.remove(id, "from"); // the sender clears "sent": the recipient keeps it
  assert.equal((await mail.inbox(2)).length, 1);
  assert.equal((await mail.sent(1)).length, 0);
  await mail.remove(id, "to", now + 10); // both gone: the text is erased, nobody can open it
  const gone = await mail.get(id);
  assert.equal(gone.text, "");
  assert.equal(sideOf(gone, 1), null);
  assert.equal(sideOf(gone, 2), null);

  const facts = await mail.sendFacts(1, 2, now + 10);
  assert.equal(facts.sentToday, 1);
  assert.equal(facts.lastToSame, now);
  assert.equal(facts.blocked, false);
  await mail.remove(id, "to", now + 2 * 86_400_000); // a day later the row itself goes
  assert.equal(await mail.get(id), null);
  await mail.block(2, 1, true);
  assert.equal((await mail.sendFacts(1, 2, now)).blocked, true);
  assert.deepEqual(await mail.blocked(2), [1]);
  await mail.block(2, 1, false);
  assert.deepEqual(await mail.blocked(2), []);

  // finding someone to write to: names that start with it come first, "%" is a letter like any other
  assert.deepEqual((await mail.find("ana")).map((r) => r.n), [1, 3]);
  assert.deepEqual(await mail.find("%"), []);
});
