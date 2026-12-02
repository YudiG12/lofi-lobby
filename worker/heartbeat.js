import { ABSENT_MS } from "./song-queue.js";

// The room's alarm rings once a minute — and, with the song queue, also when a queued song ends or
// an absent owner's 15s grace runs out. Anything the room does only once a minute is asked through
// here first, so those extra wakes don't make it run more often than once a minute.
export const HEARTBEAT_CHECK_MS = 60_000;

// lastAt is undefined for a room that has never checked: the first alarm always runs
export const heartbeatDue = (lastAt, now) => now - (lastAt ?? 0) >= HEARTBEAT_CHECK_MS;

// What the room's alarm rings for next: its own minute, the end of the song the queue is playing,
// or the end of an absent owner's grace (songQueueGone arms one, but any other alarm of the room
// overwrites it, so it has to be part of every next wake, not only of its own).
export const nextAlarm = (now, songEndsAt, absentSince) =>
  Math.min(now + HEARTBEAT_CHECK_MS, songEndsAt, absentSince ? absentSince + ABSENT_MS : Infinity);
