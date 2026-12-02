// Where a friend is: the friends list and "came online" say which scene an online friend is in.
// Drives worker/index.js's Room with a stand-in for the Durable Object state, accounts and friends.
import test from "node:test";
import assert from "node:assert/strict";

globalThis.WebSocketRequestResponsePair ??= class {};
const { Room } = await import("../worker/index.js");

function room() {
  const sockets = [];
  const state = { storage: { async get() {}, async put() {} }, setWebSocketAutoResponse() {}, getWebSockets: () => sockets };
  const r = new Room(state, { DB: null, GITHUB_REPO: "" });
  // accounts 1 and 2 are friends; 3 has a private chat with 1
  const FRIENDS = { 1: { f: [2], c: [3] }, 2: { f: [1], c: [] }, 3: { f: [], c: [1] } };
  r.friendsOf = async (n) => ({ f: FRIENDS[n].f, c: FRIENDS[n].c, in: [], out: [], unread: {} });
  r.accounts = { many: async (ids) => new Map(ids.map((n) => [n, { name: `trainer${n}`, color: "" }])) };
  const join = (acct, scene) => {
    const ws = {
      readyState: 1,
      sent: [],
      p: { id: `p${sockets.length}`, acct, room: scene, joinedAt: 1 },
      deserializeAttachment() { return this.p; },
      send(s) { this.sent.push(JSON.parse(s)); },
    };
    sockets.push(ws);
    return ws;
  };
  const leave = (ws) => sockets.splice(sockets.indexOf(ws), 1);
  return { r, join, leave };
}

test("the friends list says where each online friend is", async () => {
  const { r, join } = room();
  const me = join(1, "lobby");
  join(2, "lago");
  await r.sendFriends(1);
  const list = me.sent.find((m) => m.t === "friends");
  assert.deepEqual(list.friends.map(({ n, online, scene }) => ({ n, online, scene })), [{ n: 2, online: true, scene: "lago" }]);
  assert.deepEqual(list.chats.map(({ n, online, scene }) => ({ n, online, scene })), [{ n: 3, online: false, scene: undefined }]);
});

test("coming online says in which scene; going offline says none", async () => {
  const { r, join, leave } = room();
  const friend = join(2, "lobby");
  const chat = join(3, "lobby");
  const me = join(1, "lago");
  await r.presence(1, true);
  assert.deepEqual(friend.sent.at(-1), { t: "friend-online", n: 1, online: true, scene: "lago" });
  assert.deepEqual(chat.sent.at(-1), { t: "friend-online", n: 1, online: true, scene: "lago" });
  leave(me);
  await r.presence(1, false);
  assert.deepEqual(friend.sent.at(-1), { t: "friend-online", n: 1, online: false });
});

test("a friend who walks to the other scene shows there (their newest connection)", async () => {
  const { r, join } = room();
  join(2, "lobby");
  join(2, "lago"); // the new scene's connection, while the old one closes
  assert.equal(r.sceneOf(2), "lago");
  assert.equal(r.sceneOf(9), null);
});
