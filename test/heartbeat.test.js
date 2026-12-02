import { test } from "node:test";
import assert from "node:assert/strict";
import { HEARTBEAT_CHECK_MS, heartbeatDue, nextAlarm } from "../worker/heartbeat.js";
import { ABSENT_MS } from "../worker/song-queue.js";

// The song queue makes the room's alarm ring more often than once a minute (a song ending, an
// absent owner's 15s grace), and the cat and owl lottery rides on that alarm: it must still run
// once a minute, not once per wake.
test("the once-a-minute work waits for its minute, however often the alarm rings", () => {
  const first = 1_700_000_000_000;
  assert.equal(heartbeatDue(undefined, first), true, "a room that never checked runs it");
  assert.equal(heartbeatDue(first, first + 1_000), false, "a song ending a second later does not");
  assert.equal(heartbeatDue(first, first + HEARTBEAT_CHECK_MS - 1), false, "not before the minute is up");
  assert.equal(heartbeatDue(first, first + HEARTBEAT_CHECK_MS), true, "exactly a minute later it runs");
  assert.equal(HEARTBEAT_CHECK_MS, 60_000, "the room's own heartbeat interval");
});

// Every wake of the room recomputes what to wake for next (worker/index.js, the alarm handler), so
// the grace a departing owner was given must be part of that answer: songQueueGone arms one, but
// any other alarm of the room overwrites it.
test("the absent owner's grace is part of every next wake, not only of its own", () => {
  const now = 1_700_000_000_000;
  assert.equal(nextAlarm(now, Infinity, 0), now + HEARTBEAT_CHECK_MS, "nothing else to wait for: the room's minute");
  assert.equal(nextAlarm(now, now + 5_000, 0), now + 5_000, "the song ending comes first");
  const gone = now - 5_000;
  assert.equal(nextAlarm(now, now + 300_000, gone), gone + ABSENT_MS, "the grace beats both the minute and the song");
  assert.equal(nextAlarm(now, now + 2_000, gone), now + 2_000, "the closest deadline still wins");
});
