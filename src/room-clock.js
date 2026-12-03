// The room's clock on this device: what everyone must see at the same moment (the capybara's walk,
// the rides, the pond's duck) is worked out from it, with nothing sent. The "you" message brings the
// room's time, but a tab still busy (loading the town, on a slow device) can read it seconds late,
// and its clock would start behind everyone else's. So once in, the tab asks the room the time a few
// times (main.js) and keeps the answer that came back quickest: the one read least late, half its
// trip added for the way back (the idea of NTP). No three.js here, so the tests read the same clock.

/**
 * @param {() => number} [deviceNow] this device's clock (ms)
 * @returns {{ now(): number, first(roomNow: number): void, sample(roomNow: number, askedAt: number, answeredAt: number): boolean, best(): number }}
 *   now: the room's time; first: the time in the "you" message (a first guess, replaced by any answer);
 *   sample: an answer to an ask (askedAt, answeredAt: this device's clock), true if it is kept;
 *   best: the round trip of the answer the clock comes from (Infinity: only the first guess)
 */
export function createRoomClock(deviceNow = () => Date.now()) {
  let offset = 0;
  let best = Infinity;
  return {
    now: () => deviceNow() + offset,
    first(roomNow) {
      if (!Number.isFinite(roomNow)) return;
      offset = roomNow - deviceNow();
      best = Infinity; // a new connection: its answers start over
    },
    sample(roomNow, askedAt, answeredAt) {
      const trip = answeredAt - askedAt;
      if (!Number.isFinite(roomNow) || !Number.isFinite(trip) || trip < 0 || trip >= best) return false;
      best = trip;
      offset = roomNow + trip / 2 - answeredAt;
      return true;
    },
    best: () => best,
  };
}

// when to ask, after "you" (ms): a few early, and a couple later in case the tab was still loading
export const TIME_ASKS_MS = [1000, 2500, 4000, 8000, 15000, 30000];
