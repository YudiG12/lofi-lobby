import test from "node:test";
import assert from "node:assert/strict";
import { displayTitle, errorText, limitStatus, secondsLabel } from "../src/song-queue-state.js";
import { PER_ACCOUNT, MAX_WAITING, MAX_SECONDS, REQUEST_MS, installSongQueue } from "../worker/song-queue.js";

test("limitStatus reads the field the room actually sends (perAccount, not perPerson)", () => {
  // the exact limits shape songQueueMsg() builds, from the room's own constants
  const limits = { perAccount: PER_ACCOUNT, maxWaiting: MAX_WAITING, maxSeconds: MAX_SECONDS, everySeconds: REQUEST_MS / 1000 };
  assert.equal(limitStatus(limits, 0).atLimit, false);
  assert.equal(limitStatus(limits, PER_ACCOUNT - 1).atLimit, false);
  assert.equal(limitStatus(limits, PER_ACCOUNT).atLimit, true);
  assert.equal(limitStatus(limits, PER_ACCOUNT).hint, `${PER_ACCOUNT}/${PER_ACCOUNT} of your songs waiting · up to 8:00 each`);
});

test("secondsLabel formats m:ss and is blank for a non-positive length", () => {
  assert.equal(secondsLabel(MAX_SECONDS), "8:00");
  assert.equal(secondsLabel(65), "1:05");
  assert.equal(secondsLabel(0), "");
  assert.equal(secondsLabel(-1), "");
});

// installSongQueue is imported above only so a change to the room's exported constants (or their
// removal) breaks this test file loudly, instead of the client silently drifting from the server
test("the room still exports installSongQueue (the client's limits shape depends on these constants)", () => {
  assert.equal(typeof installSongQueue, "function");
});

test("errorText covers every code worker/song-queue.js's err() calls actually use", () => {
  // kept in sync with the codes listed in worker/song-queue.js's own header comment, including
  // "unavailable" (the oEmbed lookup on add: 404/401/400 means the video doesn't exist, is private,
  // or can't be embedded)
  for (const code of ["login-required", "invalid-link", "limit-reached", "queue-full", "rate-limited", "gone", "not-admin", "unavailable"]) {
    const text = errorText(code);
    assert.notEqual(text, "couldn't request that song", `${code} should have its own message`);
  }
});

test("errorText falls back to the room's own message, then a generic one", () => {
  assert.equal(errorText("some-new-code", "a message from the room"), "a message from the room");
  assert.equal(errorText("some-new-code"), "couldn't request that song");
});

test("displayTitle falls back to the video id when the room hasn't learned a title yet", () => {
  assert.equal(displayTitle({ title: "Lofi hip hop radio", videoId: "x6ujm9B-vAc" }), "Lofi hip hop radio");
  assert.equal(displayTitle({ title: "", videoId: "x6ujm9B-vAc" }), "youtu.be/x6ujm9B-vAc");
});
