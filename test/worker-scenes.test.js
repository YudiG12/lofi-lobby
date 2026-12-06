// The room tells every player how many people each scene has, on every join and leave.
// Drives worker/index.js's Room with a stand-in for the Durable Object state and a few sockets.
import { ROOM_IDS } from "../src/scenes.js";
import test from "node:test";
import assert from "node:assert/strict";

globalThis.WebSocketRequestResponsePair ??= class {};
const { Room } = await import("../worker/index.js");

function room() {
  const kept = new Map();
  const storage = {
    async get(k) { return structuredClone(kept.get(k)); },
    async put(k, v) {
      if (typeof k === "string") return void kept.set(k, structuredClone(v));
      for (const [key, value] of Object.entries(k)) kept.set(key, structuredClone(value));
    },
    async delete(k) { kept.delete(k); },
    async getAlarm() { return null; },
    async setAlarm() {},
  };
  const sockets = [];
  const state = { storage, setWebSocketAutoResponse() {}, getWebSockets: () => sockets, waitUntil() {} };
  const r = new Room(state, { DB: null, GITHUB_REPO: "" });
  let n = 0;
  // a player in that scene, connected but not in yet (no hello)
  const connect = (scene) => {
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
    return ws;
  };
  const hello = (ws) => r.webSocketMessage(ws, JSON.stringify({ t: "hello", v: 1, name: ws.p.id, gender: "male", x: 0, z: 0, dir: "down" }));
  const lastCounts = (ws) => ws.sent.filter((m) => m.t === "scenes").at(-1)?.counts;
  return { r, connect, hello, lastCounts };
}

const none = Object.fromEntries(ROOM_IDS.map((id) => [id, 0])); // every scene is counted

test("a join tells every scene how many people each one has", async () => {
  const { connect, hello, lastCounts } = room();
  const a = connect("lobby"), b = connect("lobby"), c = connect("lago");
  await hello(a);
  assert.deepEqual(lastCounts(a), { ...none, lobby: 1 });
  await hello(b);
  await hello(c);
  for (const ws of [a, b, c]) assert.deepEqual(lastCounts(ws), { ...none, lobby: 2, lago: 1 }, ws.p.id);
});

test("a leave is counted out, and the one who left hears nothing more", async () => {
  const { r, connect, hello, lastCounts } = room();
  const a = connect("lobby"), c = connect("lago");
  await hello(a);
  await hello(c);
  const heard = c.sent.length;
  r.leave(c);
  assert.deepEqual(lastCounts(a), { ...none, lobby: 1 });
  assert.equal(c.sent.length, heard);
});

test("someone who never said hello (still on the start screen) is not counted", async () => {
  const { connect, hello, lastCounts } = room();
  const a = connect("lobby");
  connect("lago");
  await hello(a);
  assert.deepEqual(lastCounts(a), { ...none, lobby: 1 });
});

test("cabin Pong relays only while both current cushion players are ready", async () => {
  const { r, connect, hello } = room();
  const a = connect("cabana"), b = connect("cabana");
  await hello(a);
  await hello(b);
  a.serializeAttachment({ ...a.p, seat: 5 });
  b.serializeAttachment({ ...b.p, seat: 6 });
  const msg = (ws, data) => r.webSocketMessage(ws, JSON.stringify({ t: "pong", ...data }));
  const aSession = "a".repeat(32), bSession = "b".repeat(32), nextASession = "c".repeat(32);
  const snapshot = { bx: 320, by: 200, vx: 300, vy: 0, p1y: 163 };

  await msg(a, { kind: "state", session: aSession, snap: snapshot });
  assert.equal(b.sent.some((m) => m.t === "pong" && m.kind === "state"), false, "no relay before ready");

  await msg(a, { kind: "ready", session: aSession });
  await msg(b, { kind: "ready", session: bSession });
  await msg(a, { kind: "state", session: aSession, snap: snapshot });
  assert.equal(b.sent.some((m) => m.t === "pong" && m.kind === "state"), true, "relay after both players are ready");

  await msg(a, { kind: "leave", session: aSession });
  assert.equal(b.p.pongReady, false, "leaving invalidates the other player's old ready flag");
  b.sent.length = 0;
  await msg(a, { kind: "ready", session: nextASession });
  await msg(a, { kind: "state", session: nextASession, snap: snapshot });
  assert.equal(b.sent.some((m) => m.t === "pong" && m.kind === "state"), false, "a stale opponent cannot relay into a new match");

  await msg(b, { kind: "ready", session: bSession });
  await msg(a, { kind: "state", session: nextASession, snap: snapshot });
  assert.equal(b.sent.some((m) => m.t === "pong" && m.kind === "state"), true, "both players must ready the new match");
});

test("a duplicate Pong leave cannot revoke a later readiness transition", async () => {
  const { r, connect, hello } = room();
  const a = connect("cabana"), b = connect("cabana");
  await hello(a);
  await hello(b);
  a.serializeAttachment({ ...a.p, seat: 5 });
  b.serializeAttachment({ ...b.p, seat: 6 });
  const msg = (ws, data) => r.webSocketMessage(ws, JSON.stringify({ t: "pong", ...data }));
  const aSession = "a".repeat(32), nextASession = "c".repeat(32), bSession = "b".repeat(32);

  await msg(a, { kind: "ready", session: aSession });
  await msg(b, { kind: "ready", session: bSession });
  await msg(a, { kind: "leave", session: aSession });
  await msg(b, { kind: "ready", session: bSession });
  assert.equal(b.p.pongReady, true);

  await msg(a, { kind: "leave", session: aSession }); // delayed duplicate from the old match
  assert.equal(b.p.pongReady, true, "a stale withdrawal cannot clear the peer's new readiness");

  await msg(a, { kind: "ready", session: nextASession });
  assert.equal(a.sent.at(-1).peerReady, true);
});

test("cabin Pong control messages still reconcile after gameplay traffic is rate limited", async () => {
  const { r, connect, hello } = room();
  const a = connect("cabana"), b = connect("cabana");
  await hello(a);
  await hello(b);
  a.serializeAttachment({ ...a.p, seat: 5 });
  b.serializeAttachment({ ...b.p, seat: 6 });
  const msg = (ws, data) => r.webSocketMessage(ws, JSON.stringify({ t: "pong", ...data }));
  const aSession = "a".repeat(32), bSession = "b".repeat(32);

  await msg(a, { kind: "ready", session: aSession });
  await msg(b, { kind: "ready", session: bSession });
  for (let i = 0; i < 50; i++) await msg(a, { kind: "paddle", y: i });
  await msg(a, { kind: "leave", session: aSession });
  assert.equal(a.p.pongReady, false);
  assert.equal(b.p.pongReady, false);
  assert.equal(a.sent.at(-1).kind, "leave-ack");
  assert.equal(a.sent.at(-1).accepted, true);

  await msg(a, { kind: "ready", session: aSession });
  assert.equal(a.p.pongReady, true);
  assert.equal(a.sent.at(-1).kind, "ready-ack");
  assert.equal(a.sent.at(-1).ready, true);
});

test("Pong leave has its own rate bucket and asks the client to retry when that bucket is empty", async () => {
  const { r, connect, hello } = room();
  const a = connect("cabana"), b = connect("cabana");
  await hello(a);
  await hello(b);
  a.serializeAttachment({ ...a.p, seat: 5 });
  b.serializeAttachment({ ...b.p, seat: 6 });
  const msg = (ws, data) => r.webSocketMessage(ws, JSON.stringify({ t: "pong", ...data }));
  const aSession = "a".repeat(32), bSession = "b".repeat(32);
  await msg(a, { kind: "ready", session: aSession });
  await msg(b, { kind: "ready", session: bSession });

  r.buckets.set(`${a.p.id}|pong-leave`, { tokens: 0, at: Date.now() / 1000 });
  await msg(a, { kind: "leave", session: aSession });
  assert.equal(a.p.pongReady, true, "a rate-limited leave has not changed state");
  assert.equal(a.sent.at(-1).kind, "leave-ack");
  assert.equal(a.sent.at(-1).retry, true);

  r.buckets.set(`${a.p.id}|pong-leave`, { tokens: 1, at: Date.now() / 1000 });
  await msg(a, { kind: "leave", session: aSession });
  assert.equal(a.p.pongReady, false);
  assert.equal(b.p.pongReady, false);
});

test("cabin Pong can resume after a cushion player reconnects", async () => {
  const { r, connect, hello } = room();
  const a = connect("cabana"), b = connect("cabana");
  await hello(a);
  await hello(b);
  a.serializeAttachment({ ...a.p, seat: 5 });
  b.serializeAttachment({ ...b.p, seat: 6 });
  const msg = (ws, data) => r.webSocketMessage(ws, JSON.stringify({ t: "pong", ...data }));
  const snapshot = { bx: 320, by: 200, vx: 300, vy: 0, p1y: 163 };
  await msg(a, { kind: "ready" });
  await msg(b, { kind: "ready" });

  r.leave(a, 1000, "reconnect");
  assert.equal(b.p.pongReady, false, "the old connection revokes the peer's readiness");

  const reconnected = connect("cabana");
  await hello(reconnected);
  await r.webSocketMessage(reconnected, JSON.stringify({ t: "sit", seat: 5 }));
  await msg(b, { kind: "ready" }); // client's retry after receiving the peer leave
  await msg(reconnected, { kind: "ready" }); // client's onSocketOpen handshake
  assert.equal(reconnected.sent.at(-1).peerReady, true);

  await msg(reconnected, { kind: "state", snap: snapshot });
  assert.equal(b.sent.some((m) => m.t === "pong" && m.kind === "state"), true);
});

test("a pending Tetris leaderboard read does not block cabin seat changes", async () => {
  const { r, connect, hello } = room();
  const a = connect("cabana");
  await hello(a);

  let releaseRead;
  const delayedRead = new Promise((resolve) => { releaseRead = resolve; });
  const pendingLeaderboard = r.queueTetris(() => delayedRead);
  const seatChange = r.webSocketMessage(a, JSON.stringify({ t: "sit", seat: 0 }));
  const result = await Promise.race([
    seatChange.then(() => "seat-change"),
    new Promise((resolve) => setTimeout(() => resolve("blocked"), 50)),
  ]);

  releaseRead();
  await Promise.all([pendingLeaderboard, seatChange]);
  assert.equal(result, "seat-change");
  assert.equal(a.p.seat, 0);
});

test("cabin Tetris reads use a separate rate bucket from hello", async () => {
  const { r, connect, hello } = room();
  const a = connect("cabana");
  await hello(a);
  const helloBucket = `${a.p.ip}|other`;
  r.buckets.set(helloBucket, { tokens: 0, at: Date.now() / 1000 });

  await r.webSocketMessage(a, JSON.stringify({ t: "tetris-top" }));
  assert.equal(a.sent.at(-1).t, "tetris-top");
  assert.equal(r.buckets.get(helloBucket).tokens, 0, "a leaderboard read does not spend the hello budget");
  assert.ok(r.buckets.has(`${a.p.ip}|tetris-top`), "reads still use their own rate limit");
});

test("Tetris results have idempotent acknowledgements and same-name players keep separate entries", async () => {
  const { r, connect, hello } = room();
  const a = connect("cabana"), b = connect("cabana");
  await hello(a);
  await hello(b);
  const aKey = "1".repeat(32), bKey = "2".repeat(32);
  a.serializeAttachment({ ...a.p, key: aKey, name: "Ash" });
  b.serializeAttachment({ ...b.p, key: bKey, name: "Ash" });
  const score = (submissionId) => JSON.stringify({
    t: "tetris-score", submissionId, score: 2_000, lines: 1, level: 1, durationMs: 3_000,
  });
  const aSubmission = "a".repeat(32), bSubmission = "b".repeat(32);

  const originalSend = a.send.bind(a);
  let loseAck = true;
  a.send = (raw) => {
    const message = JSON.parse(raw);
    if (loseAck && message.t === "tetris-result") {
      loseAck = false;
      return;
    }
    originalSend(raw);
  };
  await r.webSocketMessage(a, score(aSubmission));
  assert.equal(a.sent.some((message) => message.t === "tetris-result"), false, "simulate a committed result with a lost reply");

  await r.webSocketMessage(b, score(bSubmission));
  await r.webSocketMessage(a, score(aSubmission)); // retry the same submission after its outcome was unknown
  const result = a.sent.filter((message) => message.t === "tetris-result").at(-1);
  assert.equal(result.status, "ranked");
  assert.equal(result.submissionId, aSubmission);
  assert.equal(result.top.filter((entry) => entry.name === "Ash").length, 2);
  assert.ok(result.top.every((entry) => !Object.hasOwn(entry, "identity")), "private identities never leave the worker");
});

test("Tetris leaderboard broadcasts committed top even when receipt storage fails before retry", async () => {
  const { r, connect, hello } = room();
  const a = connect("cabana"), b = connect("cabana");
  await hello(a);
  await hello(b);
  a.serializeAttachment({ ...a.p, key: "3".repeat(32), name: "Red" });
  const submissionId = "c".repeat(32);
  const scoreMsg = JSON.stringify({
    t: "tetris-score", submissionId, score: 2_500, lines: 2, level: 1, durationMs: 4_000,
  });

  const originalPut = r.state.storage.put.bind(r.state.storage);
  let failReceiptOnce = true;
  r.state.storage.put = async (key, value) => {
    if (failReceiptOnce && key === "tetris:receipts") {
      failReceiptOnce = false;
      throw new Error("simulated receipt storage failure");
    }
    return originalPut(key, value);
  };

  await r.webSocketMessage(a, scoreMsg);
  const firstReply = a.sent.filter((m) => m.t === "tetris-result").at(-1);
  assert.equal(firstReply?.status, "retry");
  const peerUpdate = b.sent.filter((m) => m.t === "tetris-top").at(-1);
  assert.ok(peerUpdate?.top?.some((entry) => entry.name === "Red" && entry.score === 2_500), "cabana peers receive committed top before receipt write");

  await r.webSocketMessage(a, scoreMsg);
  const retryReply = a.sent.filter((m) => m.t === "tetris-result").at(-1);
  assert.equal(retryReply?.status, "ranked");
  assert.equal(retryReply?.top?.length, 1);
});

test("Tetris submission outside cabana returns wrong-room reason without saving", async () => {
  const { r, connect, hello } = room();
  const a = connect("lobby");
  await hello(a);
  const submissionId = "d".repeat(32);
  await r.webSocketMessage(a, JSON.stringify({
    t: "tetris-score", submissionId, score: 3_000, lines: 3, level: 1, durationMs: 5_000,
  }));
  const reply = a.sent.filter((m) => m.t === "tetris-result").at(-1);
  assert.equal(reply?.status, "rejected");
  assert.equal(reply?.reason, "wrong-room");
  assert.equal(await r.state.storage.get("tetris:top"), undefined);
});

test("stale Pong leave after standing up or outside cabana terminates cleanly without revoking newer readiness", async () => {
  const { r, connect, hello } = room();
  const a = connect("cabana"), b = connect("cabana"), c = connect("lobby");
  await hello(a);
  await hello(b);
  await hello(c);
  const msg = (ws, data) => r.webSocketMessage(ws, JSON.stringify({ t: "pong", ...data }));

  await r.webSocketMessage(a, JSON.stringify({ t: "sit", seat: 5, n: 1 }));
  await r.webSocketMessage(b, JSON.stringify({ t: "sit", seat: 6, n: 1 }));
  await msg(a, { kind: "ready", session: "1".repeat(32) });
  await msg(b, { kind: "ready", session: "2".repeat(32) });

  // a stands up, re-sits, and readies under a fresh session while b re-readies
  await r.webSocketMessage(a, JSON.stringify({ t: "sit", seat: -1, n: 2 }));
  await r.webSocketMessage(a, JSON.stringify({ t: "sit", seat: 5, n: 3 }));
  await msg(a, { kind: "ready", session: "3".repeat(32) });
  await msg(b, { kind: "ready", session: "4".repeat(32) });

  // Delayed leave from old session 1 must ack without clearing session 3 or b's readiness
  await msg(a, { kind: "leave", session: "1".repeat(32) });
  assert.equal(a.sent.at(-1)?.kind, "leave-ack");
  assert.equal(a.sent.at(-1)?.accepted, true);
  assert.equal(a.p.pongReady, true);
  assert.equal(a.p.pongSession, "3".repeat(32));
  assert.equal(b.p.pongReady, true);

  // Leave sent after standing up still gets a terminal leave-ack
  await r.webSocketMessage(a, JSON.stringify({ t: "sit", seat: -1, n: 4 }));
  await msg(a, { kind: "leave", session: "3".repeat(32) });
  assert.equal(a.sent.at(-1)?.kind, "leave-ack");
  assert.equal(a.sent.at(-1)?.accepted, true);

  // Leave sent from another room also terminates cleanly
  await msg(c, { kind: "leave", session: "5".repeat(32) });
  assert.equal(c.sent.at(-1)?.kind, "leave-ack");
  assert.equal(c.sent.at(-1)?.accepted, true);
});

test("github session resume confirms guest or expired state instead of stalling socket identity", async () => {
  const { r, connect, hello } = room();
  const a = connect("cabana");
  await hello(a);

  // Malformed session resolves via github-out
  await r.webSocketMessage(a, JSON.stringify({ t: "github", session: "bad-token" }));
  assert.equal(a.sent.at(-1)?.t, "github-out");

  // Accounts DB off resolves socket explicitly to guest (n: -1)
  await r.webSocketMessage(a, JSON.stringify({ t: "github", session: "a".repeat(48) }));
  assert.deepEqual(a.sent.at(-1), { t: "account", n: -1 });
});

test("Tetris rejects origin identity mismatches and mid-queue account attachments", async () => {
  const { r, connect, hello } = room();
  const a = connect("cabana");
  await hello(a);
  a.serializeAttachment({ ...a.p, key: "4".repeat(32), name: "Misty" });

  // Arrival mismatch rejected cleanly without writing leaderboard
  const mismatchId = "e".repeat(32);
  await r.webSocketMessage(a, JSON.stringify({
    t: "tetris-score",
    submissionId: mismatchId,
    identity: "account:99",
    score: 2_500,
    lines: 2,
    level: 1,
    durationMs: 4_000,
  }));
  assert.equal(a.sent.at(-1)?.status, "rejected");
  assert.equal(a.sent.at(-1)?.reason, "identity-mismatch");

  // Hold queueTetris open while an account attaches concurrently on the same socket
  let releaseQueue;
  const gate = r.queueTetris(() => new Promise((resolve) => { releaseQueue = resolve; }));
  const raceId = "f".repeat(32);
  const pendingScore = r.webSocketMessage(a, JSON.stringify({
    t: "tetris-score",
    submissionId: raceId,
    identity: `browser:${"4".repeat(32)}`,
    score: 3_000,
    lines: 3,
    level: 1,
    durationMs: 5_000,
  }));
  await Promise.resolve();
  a.serializeAttachment({ ...a.p, acct: 77 });
  releaseQueue();
  await gate;
  await pendingScore;

  const raceReply = a.sent.filter((m) => m.submissionId === raceId).at(-1);
  assert.equal(raceReply?.status, "rejected");
  assert.equal(raceReply?.reason, "identity-mismatch");
  assert.equal(await r.state.storage.get("tetris:top"), undefined);
});

test("github lookup error clears retained account before guest confirmation and rate limit returns github-retry", async () => {
  const { r, connect, hello } = room();
  const a = connect("cabana");
  await hello(a);
  a.serializeAttachment({ ...a.p, acct: 42, gh: "ash" });
  r.accounts = {
    on: true,
    async session() {
      throw new Error("DB unreachable");
    },
  };

  await r.webSocketMessage(a, JSON.stringify({ t: "github", session: "b".repeat(48) }));
  assert.equal(a.p.acct, undefined, "retained acct cleared before confirming guest state");
  assert.deepEqual(a.sent.filter((m) => m.t === "account").at(-1), { t: "account", n: -1 });

  // Rate-limited resume emits github-retry instead of silently dropping
  r.buckets.set(`${a.p.ip}|other`, { tokens: 0, at: Date.now() / 1000 });
  await r.webSocketMessage(a, JSON.stringify({ t: "github", session: "b".repeat(48) }));
  assert.deepEqual(a.sent.at(-1), { t: "github-retry", retryAfterMs: 1_500 });
});
