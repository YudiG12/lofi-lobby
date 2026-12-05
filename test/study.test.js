// The café's study tables: the cycle's phases (src/study.js), and the room keeping one cycle per
// table (worker/index.js), driven with a stand-in for the Durable Object state, as worker-scenes does.
import test from "node:test";
import assert from "node:assert/strict";
import { BREAK_MS, STUDY_MINUTES, studyClock, studyCycle, studyPhase, tableOf } from "../src/study.js";

globalThis.WebSocketRequestResponsePair ??= class {};
const { Room } = await import("../worker/index.js");

test("a cycle is focus, then a short break, then over", () => {
  const c = { at: 1000, min: 25 };
  assert.equal(studyPhase(c, 999), null);
  assert.deepEqual(studyPhase(c, 1000), { phase: "focus", left: 25 * 60_000 });
  assert.deepEqual(studyPhase(c, 1000 + 25 * 60_000), { phase: "break", left: BREAK_MS });
  assert.equal(studyPhase(c, 1000 + 25 * 60_000 + BREAK_MS), null);
  assert.equal(studyPhase(null, 1000), null);
});

test("only the fishing timer's minutes make a cycle", () => {
  for (const min of STUDY_MINUTES) assert.deepEqual(studyCycle(min, 5), { at: 5, min });
  for (const min of [0, -25, 24, 600, "25", 25.5, null]) assert.equal(studyCycle(min, 5), null, String(min));
});

test("two seats to a table, and the clock reads mm:ss", () => {
  assert.deepEqual([0, 1, 2, 3, 15].map(tableOf), [0, 0, 1, 1, 7]);
  assert.equal(tableOf(-1), -1);
  assert.equal(studyClock(25 * 60_000), "25:00");
  assert.equal(studyClock(61_001), "1:02");
});

function cafe() {
  const storage = { async get() {}, async put() {}, async delete() {}, async getAlarm() { return null; }, async setAlarm() {} };
  const sockets = [];
  const r = new Room({ storage, setWebSocketAutoResponse() {}, getWebSockets: () => sockets, waitUntil() {} }, { DB: null, GITHUB_REPO: "" });
  let n = 0;
  const join = async (scene = "cafe") => {
    const ws = {
      readyState: 1,
      sent: [],
      p: { id: `p${++n}`, ip: `10.0.0.${n}`, room: scene, x: 0, z: 0 },
      deserializeAttachment() { return this.p; },
      serializeAttachment(p) { this.p = p; },
      send(s) { this.sent.push(JSON.parse(s)); },
      close() { this.readyState = 3; },
    };
    sockets.push(ws);
    await r.webSocketMessage(ws, JSON.stringify({ t: "hello", v: 1, name: ws.p.id, gender: "male", x: 0, z: 0, dir: "down" }));
    return ws;
  };
  const say = (ws, m) => r.webSocketMessage(ws, JSON.stringify(m));
  const studies = (ws) => ws.sent.filter((m) => m.t === "study");
  return { join, say, studies };
}

test("a sitter starts the table's timer for both, and the room tells everyone in the café", async () => {
  const { join, say, studies } = cafe();
  const a = await join(), b = await join(), c = await join();
  await say(a, { t: "sit", seat: 2 });
  await say(b, { t: "sit", seat: 3 });
  await say(c, { t: "sit", seat: 4 }); // another table
  await say(a, { t: "study", min: 25, table: 1 });
  assert.equal(a.p.study.min, 25);
  assert.deepEqual(b.p.study, a.p.study);
  assert.equal(c.p.study ?? null, null);
  assert.deepEqual(studies(c).map((m) => m.id).sort(), ["p1", "p2"]);
  await say(b, { t: "study", min: 0, table: 1 }); // either of them stops it
  assert.equal(a.p.study, null);
  assert.equal(b.p.study, null);
});

test("whoever sits down later joins the time already running; getting up leaves it", async () => {
  const { join, say } = cafe();
  const a = await join(), b = await join();
  await say(a, { t: "sit", seat: 0 });
  await say(a, { t: "study", min: 50, table: 0 });
  await say(b, { t: "sit", seat: 1 });
  assert.deepEqual(b.p.study, a.p.study);
  await say(b, { t: "sit", seat: -1 });
  assert.equal(b.p.study, null);
  assert.equal(a.p.study.min, 50); // the one still there keeps it
});

test("standing, outside the café or with made-up minutes, nothing starts", async () => {
  const { join, say } = cafe();
  const standing = await join(), town = await join("lobby"), seated = await join();
  await say(standing, { t: "study", min: 25, table: -1 });
  await say(town, { t: "sit", seat: 0 });
  await say(town, { t: "study", min: 25, table: 0 });
  await say(seated, { t: "sit", seat: 6 });
  await say(seated, { t: "study", min: 999, table: 3 });
  for (const ws of [standing, town, seated]) assert.equal(ws.p.study ?? null, null, ws.p.id);
});

test("the same table again keeps the timer; a card sent for another table does nothing", async () => {
  const { join, say } = cafe();
  const a = await join();
  await say(a, { t: "sit", seat: 4 });
  await say(a, { t: "study", min: 15, table: 2 });
  const cycle = a.p.study;
  await say(a, { t: "sit", seat: 4 }); // the same seat asked again
  assert.deepEqual(a.p.study, cycle);
  await say(a, { t: "sit", seat: 5 }); // the other chair at that table
  assert.deepEqual(a.p.study, cycle);
  await say(a, { t: "study", min: 0, table: 3 }); // the card thought they were at table 3
  assert.deepEqual(a.p.study, cycle);
  await say(a, { t: "study", min: 25 }); // no table named
  assert.deepEqual(a.p.study, cycle);
  await say(a, { t: "sit", seat: 6 }); // another table, nobody there
  assert.equal(a.p.study, null);
});

test("sitting again at the same table tells the sitter the timer the room keeps", async () => {
  const { join, say, studies } = cafe();
  const a = await join(), b = await join();
  await say(a, { t: "sit", seat: 0 });
  await say(a, { t: "study", min: 25, table: 0 });
  const cycle = a.p.study;
  const heardBefore = studies(b).length;
  a.sent.length = 0;
  // the tab stood up and dropped its copy, the room never took the stand, and it sits again
  await say(a, { t: "sit", seat: 0 });
  assert.deepEqual(studies(a).map((m) => m.study), [cycle]);
  assert.equal(studies(b).length, heardBefore); // nothing changed: only the sitter is told
});
