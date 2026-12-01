// Fish that are kept, and the traveling tailor who trades hats for them (ADR 024): methods of the Room
// (installed by installFishing).
//
// The fishing timer is the player's (src/fishing.js), but what comes out of the water is the room's:
// it notes when a browser's line went out and for how many minutes of focus, and on a pull it checks
// that those minutes really passed (and the fish hasn't gone: PULL_WINDOW), draws the fish from them
// (src/fish-species.js: the longer the focus, the rarer), gives it a key no other fish has and keeps it
// in D1. A fish is the browser's until it logs in, then its account's.
//
// D1 (binding DB, the accounts' database):
//   fish      key        the fish's own key ("KOI-4F7Q-9XKD"): the primary key, so never two alike
//             owner      "a:<n>" (account n) or "k:<hash>" (a browser without an account: SHA-256 of its
//                        player key, which is never sent to anyone)
//             species, size, minutes (how long the line was out), scene, caught_at (ms)
//             gone_at, gone_for   when it was traded and for what (kept, so its key stays taken)
//   wardrobe  owner, item, got_at   the hats the tailor gave (one row per owner and item)
//
// The room's storage:
//   "line:<hash>"  { lid, at, minutes, room }   the line a browser has out: lid is the client's id for that
//                  cast, so a reconnect with the same line keeps `at` and a new cast starts over
//   "tailor"       { day, at, until, offers, told }   today's visit (src/tailor.js planVisit); told: announced
//
// Protocol:
//   client -> server: { t: "fish", on: true, x, z, minutes, lid }   (line out: also seen by the scene)
//                     { t: "fish", on: false }   (line in, no fish: reeled in early, walked away, too slow)
//                     { t: "fish", on: false, pull: true, night, rain }   (pulled on a bite: the catch)
//                     { t: "bag" }   (what I have)
//                     { t: "trade", offer }   (the tailor's offer number, 0..2: next to the stall)
//                     { t: "tailor-now", password }   (admin: the tailor comes now, for an hour)
//   server -> client: { t: "catch", fish: { k, s, z, m, at }, isNew, found } | { t: "catch", none }
//                       none: "early" (the focus isn't over), "late" (it got away), "closed" (no database), "error"
//                     { t: "caught", id, s }   (that player caught a rare fish or better: to the scene)
//                     { t: "bag", fish: [{ k, s, z, m, at }], counts: { s: n }, dex: [s], caps: [cap], account }
//                     { t: "tailor", at, until, offers: [{ item, wants: [{ s, n }] }] }   (the tailor is in the
//                       town: on join and when it comes; it leaves at `until`, room clock)
//                     { t: "trade", item, gave: [k] } | { t: "trade", error }
import { CATCH_MIN, FISH_KEY, fishKey, isSpecies, pickCatch, rollSize } from "../src/fish-species.js";
import { FREE_CAPS, TAILOR_AT, TAILOR_MS, TAILOR_NEAR, capOfItem, dayOf, drawOffers, isExclusiveCap, planVisit, tailorHere } from "../src/tailor.js";
import { HOME } from "./rooms.js";

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS fish (
     key TEXT PRIMARY KEY, owner TEXT NOT NULL, species TEXT NOT NULL, size INTEGER NOT NULL, minutes INTEGER NOT NULL,
     scene TEXT NOT NULL, caught_at INTEGER NOT NULL, gone_at INTEGER, gone_for TEXT)`,
  `CREATE INDEX IF NOT EXISTS fish_owner ON fish (owner, gone_at, caught_at)`,
  `CREATE TABLE IF NOT EXISTS wardrobe (owner TEXT NOT NULL, item TEXT NOT NULL, got_at INTEGER NOT NULL, PRIMARY KEY (owner, item))`,
];
const MAX_MINUTES = 180; // the longest line the client offers
const PULL_MS = 60_000 + 15_000; // the client's PULL_WINDOW, and a little for lag
const LID = /^[a-z0-9]{6,24}$/;
const BAG_SHOWN = 200; // fish listed in the bag, newest first (the counts are of all of them)
const ANNOUNCED = new Set(["rare", "epic", "legendary"]); // caught: the scene sees it
const random = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const shownFish = (r) => ({ k: r.key, s: r.species, z: r.size, m: r.minutes, at: r.caught_at });
const shownVisit = (v) => ({ at: v.at, until: v.until, offers: v.offers });

export function installFishing(Room, { roomOf, number }) {
  Object.assign(Room.prototype, {
    fishDb() {
      return this.env.DB || null;
    },
    fishReady() {
      this.fishSetup ||= this.fishDb().batch(SCHEMA.map((sql) => this.fishDb().prepare(sql))).catch((err) => {
        this.fishSetup = null; // try again next time
        throw err;
      });
      return this.fishSetup;
    },
    // one trade or merge at a time: each reads what an owner has, then changes it
    fishStep(fn) {
      const run = (this.fishQueue || Promise.resolve()).then(fn);
      this.fishQueue = run.catch(() => {});
      return run;
    },
    // a minute of line, in ms (FISH_MINUTE_MS shortens it in .dev.vars, to try things; never under a second)
    fishMinute() {
      return Math.max(1000, Number(this.env.FISH_MINUTE_MS) || 60_000);
    },
    async keyHash(p) {
      if (!p?.key) return null;
      return hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode("fish|" + p.key))).slice(0, 40);
    },
    // whose fish: the account, or the browser
    async fishOwner(p) {
      if (p?.acct != null) return "a:" + p.acct;
      const h = await this.keyHash(p);
      return h ? "k:" + h : null;
    },

    async fishMessage(ws, p, m, say) {
      if (m.t === "fish") return this.fishLine(ws, p, m, say);
      if (m.t === "bag") return this.sendBag(ws);
      if (m.t === "trade") return this.fishTrade(ws, m);
      if (m.t === "tailor-now") {
        if (!(await this.isAdmin(ws, p, m.password))) return;
        return this.tailorNow();
      }
    },

    // The line goes out or comes in. Everyone in the scene sees it either way; coming in, the room
    // draws the fish.
    async fishLine(ws, p, m, say) {
      const lineKey = p.key ? "line:" + (await this.keyHash(p)) : null;
      if (m.on === true) {
        p.fish = [number(m.x), number(m.z)];
        ws.serializeAttachment(p);
        say({ t: "fish", id: p.id, fish: p.fish }, ws);
        if (!lineKey) return;
        const minutes = Number.isInteger(m.minutes) ? Math.min(MAX_MINUTES, Math.max(1, m.minutes)) : 25;
        const lid = typeof m.lid === "string" && LID.test(m.lid) ? m.lid : "";
        const line = await this.state.storage.get(lineKey);
        // the same line again (a reconnect or a reload): it has been out since it was cast
        if (!line || !lid || line.lid !== lid) await this.state.storage.put(lineKey, { lid, at: Date.now(), minutes, room: roomOf(p) });
        return;
      }
      p.fish = null;
      ws.serializeAttachment(p);
      say({ t: "fish", id: p.id, fish: null }, ws);
      if (!lineKey) return;
      const line = await this.state.storage.get(lineKey);
      if (!line) return; // already in (a second "in" for the same line)
      await this.state.storage.delete(lineKey);
      if (m.pull !== true) return; // reeled in without a fish
      // the bite comes when the minutes chosen are over, by the room's own clock, and waits PULL_MS
      const now = Date.now();
      const bite = line.at + line.minutes * this.fishMinute();
      if (now < bite - 2000) return void ws.send(JSON.stringify({ t: "catch", none: "early" }));
      if (now > bite + PULL_MS) return void ws.send(JSON.stringify({ t: "catch", none: "late" }));
      const minutes = line.minutes;
      if (minutes < CATCH_MIN) return void ws.send(JSON.stringify({ t: "catch", none: "early" }));
      if (!this.fishDb()) return void ws.send(JSON.stringify({ t: "catch", none: "closed" }));
      // night and rain are the player's own sky (the day and the weather are drawn by each browser)
      const species = pickCatch({ minutes, night: m.night === true, raining: m.rain === true, scene: line.room === HOME ? "lobby" : line.room }, random);
      const fish = { species: species.id, size: rollSize(species, random), minutes: Math.floor(minutes), caught_at: now };
      try {
        await this.fishReady();
        const current = ws.deserializeAttachment() || p;
        const owner = await this.fishOwner(current);
        for (let tries = 0; !fish.key && tries < 4; tries++) {
          const key = fishKey(species, crypto.getRandomValues(new Uint8Array(8)));
          const { meta } = await this.fishDb()
            .prepare("INSERT OR IGNORE INTO fish (key, owner, species, size, minutes, scene, caught_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
            .bind(key, owner, fish.species, fish.size, fish.minutes, line.room, now)
            .run();
          if (meta.changes) fish.key = key;
        }
        if (!fish.key) throw new Error("no free key");
        const { results } = await this.fishDb().prepare("SELECT species, COUNT(*) AS n FROM fish WHERE owner = ? GROUP BY species").bind(owner).all();
        const isNew = (results.find((r) => r.species === fish.species)?.n | 0) === 1;
        ws.send(JSON.stringify({ t: "catch", fish: shownFish(fish), isNew, found: results.filter((r) => isSpecies(r.species)).length }));
        if (ANNOUNCED.has(species.rarity)) say({ t: "caught", id: p.id, s: species.id }, ws);
      } catch {
        try { ws.send(JSON.stringify({ t: "catch", none: "error" })); } catch {}
      }
    },

    // the exclusive caps an owner has, as cap numbers
    async capsOf(owner) {
      if (!owner || !this.fishDb()) return [];
      await this.fishReady();
      const { results } = await this.fishDb().prepare("SELECT item FROM wardrobe WHERE owner = ?").bind(owner).all();
      return results.map((r) => capOfItem(r.item)).filter((c) => c >= 0);
    },
    // A cap a player may wear: the 5 everyone has, or an exclusive one they own (p.owned, loaded by
    // wearOwnedCap). Anything else: -1, the cap their trainer is drawn with.
    capFor(p, c) {
      if (Number.isInteger(c) && c >= 0 && c < FREE_CAPS) return c;
      return isExclusiveCap(c) && (p.owned || []).includes(c) ? c : -1;
    },
    // After the owner may have changed (hello, a login or logout, a trade): what they own, and the cap they
    // asked for if they own it now (or off, if they no longer do). Everyone in the scene is told.
    async wearOwnedCap(ws) {
      let p = ws.deserializeAttachment();
      if (!p || p.left) return;
      let owned;
      try {
        owned = await this.capsOf(await this.fishOwner(p));
      } catch {
        return; // the database did not answer: whatever they wear stays
      }
      p = ws.deserializeAttachment();
      if (!p || p.left) return;
      p.owned = owned;
      const want = isExclusiveCap(p.wantCap) ? p.wantCap : p.cap;
      const cap = this.capFor(p, want);
      const changed = cap !== (p.cap ?? -1);
      p.cap = cap;
      ws.serializeAttachment(p);
      if (changed) {
        this.broadcast({ t: "gender", id: p.id, gender: p.gender, cap: p.cap }, null, roomOf(p));
        await this.saveLook(p);
      }
    },
    // A browser logged in: the fish and caps it had as a guest become the account's.
    async fishAccount(ws) {
      const p = ws.deserializeAttachment();
      if (!p || p.left || p.acct == null || !this.fishDb()) return;
      const from = "k:" + (await this.keyHash(p));
      const to = "a:" + p.acct;
      if (from === "k:null") return;
      await this.fishStep(async () => {
        await this.fishReady();
        await this.fishDb().batch([
          this.fishDb().prepare("UPDATE fish SET owner = ? WHERE owner = ?").bind(to, from),
          this.fishDb().prepare("INSERT OR IGNORE INTO wardrobe (owner, item, got_at) SELECT ?, item, got_at FROM wardrobe WHERE owner = ?").bind(to, from),
          this.fishDb().prepare("DELETE FROM wardrobe WHERE owner = ?").bind(from),
        ]);
      }).catch(() => {});
      await this.wearOwnedCap(ws);
      await this.sendBag(ws);
    },

    async sendBag(ws) {
      const p = ws.deserializeAttachment();
      if (!p || p.left) return;
      const bag = { t: "bag", fish: [], counts: {}, dex: [], caps: [], account: p.acct != null };
      const owner = await this.fishOwner(p);
      if (owner && this.fishDb()) {
        try {
          await this.fishReady();
          const [list, counts, dex, caps] = await this.fishDb().batch([
            this.fishDb().prepare("SELECT key, species, size, minutes, caught_at FROM fish WHERE owner = ? AND gone_at IS NULL ORDER BY caught_at DESC LIMIT ?").bind(owner, BAG_SHOWN),
            this.fishDb().prepare("SELECT species, COUNT(*) AS n FROM fish WHERE owner = ? AND gone_at IS NULL GROUP BY species").bind(owner),
            this.fishDb().prepare("SELECT DISTINCT species FROM fish WHERE owner = ?").bind(owner),
            this.fishDb().prepare("SELECT item FROM wardrobe WHERE owner = ?").bind(owner),
          ]);
          bag.fish = list.results.map(shownFish);
          for (const r of counts.results) if (isSpecies(r.species)) bag.counts[r.species] = r.n;
          bag.dex = dex.results.map((r) => r.species).filter(isSpecies);
          bag.caps = caps.results.map((r) => capOfItem(r.item)).filter((c) => c >= 0);
        } catch {
          bag.error = true;
        }
      }
      try { ws.send(JSON.stringify(bag)); } catch {}
    },

    // Today's visit: drawn the first time it is asked for each day (Brasília), and kept. A visit the admin
    // called that runs past midnight stays until it ends.
    async tailorVisit(now = Date.now()) {
      const v = await this.state.storage.get("tailor");
      if (v && (v.day === dayOf(now) || tailorHere(v, now))) {
        // offers drawn before a hat was renamed or taken out: drawn again, same visit
        if (v.offers.every((o) => capOfItem(o.item) >= 0)) return v;
        v.offers = drawOffers(random);
        await this.state.storage.put("tailor", v);
        return v;
      }
      const next = planVisit(dayOf(now), random);
      await this.state.storage.put("tailor", next);
      return next;
    },
    // on the heartbeat alarm: tell the town once, when the tailor arrives
    async tailorTick(now = Date.now()) {
      const v = await this.tailorVisit(now);
      if (!tailorHere(v, now) || v.told === v.at) return;
      v.told = v.at;
      await this.state.storage.put("tailor", v);
      this.broadcast({ t: "tailor", ...shownVisit(v) }, null, HOME);
    },
    // to a player who just came into the town
    async tailorJoined(ws) {
      const now = Date.now();
      const v = await this.tailorVisit(now);
      if (tailorHere(v, now)) ws.send(JSON.stringify({ t: "tailor", ...shownVisit(v) }));
    },
    // admin: the tailor comes now (today's own visit, if still to come, stays as it was drawn)
    async tailorNow() {
      const now = Date.now();
      const v = { ...planVisit(dayOf(now), random), at: now, until: now + TAILOR_MS, told: now };
      await this.state.storage.put("tailor", v);
      this.broadcast({ t: "tailor", ...shownVisit(v) }, null, HOME);
    },

    async fishTrade(ws, m) {
      const fail = (error) => ws.send(JSON.stringify({ t: "trade", error }));
      const p = ws.deserializeAttachment();
      if (!p || p.left) return;
      const now = Date.now();
      const v = await this.tailorVisit(now);
      if (roomOf(p) !== HOME || !tailorHere(v, now)) return fail("the tailor has gone");
      if (Math.hypot(p.x - TAILOR_AT[0], p.z - TAILOR_AT[1]) > TAILOR_NEAR + 2) return fail("come closer to the stall");
      const offer = Number.isInteger(m.offer) ? v.offers[m.offer] : null;
      if (!offer) return;
      if (!this.fishDb()) return fail("the tailor can't trade right now");
      const owner = await this.fishOwner(p);
      if (!owner) return fail("the tailor can't trade right now");
      let gave;
      try {
        gave = await this.fishStep(async () => {
          await this.fishReady();
          const has = await this.fishDb().prepare("SELECT 1 FROM wardrobe WHERE owner = ? AND item = ?").bind(owner, offer.item).first();
          if (has) return "you already have that hat";
          const species = offer.wants.map((w) => w.s);
          const { results } = await this.fishDb()
            .prepare(`SELECT key, species FROM fish WHERE owner = ? AND gone_at IS NULL AND species IN (${species.map(() => "?").join(", ")}) ORDER BY caught_at`)
            .bind(owner, ...species)
            .all();
          const keys = [];
          for (const w of offer.wants) {
            const mine = results.filter((r) => r.species === w.s).slice(0, w.n);
            if (mine.length < w.n) return "you don't have the fish for that";
            keys.push(...mine.map((r) => r.key));
          }
          // one transaction; the steps wait for each other (fishStep), so nothing takes these fish in between
          await this.fishDb().batch([
            this.fishDb().prepare(`UPDATE fish SET gone_at = ?, gone_for = ? WHERE owner = ? AND gone_at IS NULL AND key IN (${keys.map(() => "?").join(", ")})`).bind(now, offer.item, owner, ...keys),
            this.fishDb().prepare("INSERT OR IGNORE INTO wardrobe (owner, item, got_at) VALUES (?, ?, ?)").bind(owner, offer.item, now),
          ]);
          return keys;
        });
      } catch {
        return fail("the trade didn't go through: try again");
      }
      if (typeof gave === "string") return fail(gave);
      ws.send(JSON.stringify({ t: "trade", item: offer.item, gave: gave.filter((k) => FISH_KEY.test(k)) }));
      // the new hat goes on at once: everyone in the town sees it
      const now2 = ws.deserializeAttachment();
      if (now2 && !now2.left) (now2.wantCap = capOfItem(offer.item)), ws.serializeAttachment(now2);
      await this.wearOwnedCap(ws);
      await this.sendBag(ws);
    },
  });
}
