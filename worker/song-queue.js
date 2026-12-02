// The song queue: a player pastes a YouTube link, it joins a list the whole room sees, and it plays
// over the radio for everyone at the same second (ADR 024). The room decides everything: the link,
// the 2-songs-per-account limit, the rate limit, who may remove what, and when a song is over (a
// fixed slot the room counts itself, never a length the client claims).
//
// Protocol:
//   client -> server: { t: "song-queue", action: "add", url }            (a logged-in player only)
//                     { t: "song-queue", action: "remove", id, password? }  (your own song, or the admin's)
//                     { t: "song-queue", action: "duration", id, seconds }   (the requester's browser: the length it loaded)
//                     { t: "song-queue", action: "ended" | "error", id }     (the requester's browser, after 10s)
//                     { t: "song-queue", action: "get" }                      (your own snapshot again)
//   server -> client: { t: "song-queue", now, current, waiting, limits }   to everyone (mine differs per socket)
//                     { t: "song-queue", kind: "error", code, msg, action } to the player who asked, alone
//                     (`action` is the one that failed, so a rejected removal never clears the form
//                     the player is filling in for a request)
//   codes: login-required | invalid-link | limit-reached | queue-full | rate-limited | gone | not-admin
//          | unavailable
//   Everything is refused silently instead of with a code when it is somebody else's business: a
//   duration, an "ended" or an "error" report from anyone but the requester changes nothing.
//
// The title is never the client's: the room asks YouTube's public oEmbed for the video id it just
// validated itself (no key, no secret), and an answer that says the video is not there (400, 401,
// 403, 404) is refused as `unavailable`. Anything else — a timeout, 429, a 5xx — leaves
// `youtu.be/<id>` instead, because YouTube being unreachable is no reason to refuse a request.
// The lookup happens outside the chain (songQueueAdd), so a slow YouTube never holds up a join or
// an alarm while it runs.
//
// The clock is the same one the radio uses (ADR 002): a song has `at` (when the room started it) and
// `seconds`, so position = now − at, and the room itself ends it at at + seconds * 1000 with an alarm.
// `seconds` starts at the ceiling and only the requester's own browser may shorten it (10..ceiling).
import { parseYoutubeId } from "../src/song-queue-url.js";
import { cleanChat } from "./moderation.js";

const KEY = "song-queue";
// The per-IP buckets live under their own key, never inside the "song-queue" value: an address
// that only ever asks once still gets a bucket, and a room with many addresses must not be able
// to push the queue's own value past the 128 KiB a Durable Object value may hold.
const IP_KEY = "song-queue-ip";
export const MAX_SECONDS = 480; // the slot a song gets, whatever the video really has (8 min)
export const MIN_SECONDS = 10; // a reported length below this is read as 10s
export const MIN_PLAY_MS = 10_000; // "it ended"/"it broke" is ignored before the song has played this long
export const PER_ACCOUNT = 2; // waiting songs one account may have
export const MAX_WAITING = 20; // the whole queue, whatever asks
export const REQUEST_MS = 15_000; // one request per account, this far apart
export const IP_WINDOW_MS = 60_000;
export const IP_MAX = 6; // one IP (up to 3 tabs, a whole flat behind NAT) may ask this often per minute
export const ABSENT_MS = 15_000; // the requester's account gone this long: its turn is over
const TITLE_MAX = 100;
export const MAX_TRACKED = 256; // most accounts the rate limit may remember at once (the stored value is capped)
export const MAX_TRACKED_IPS = 64; // most per-IP buckets kept at once, keyed by their HMAC tag (also capped)
const OEMBED_MS = 3_000; // how long the room waits for YouTube's title before giving up on it
// oEmbed answers that really mean "no such video" (invalid, embed off, private, gone): everything
// else that is not a 200 — 429 from YouTube's limit on shared IPs, any 5xx — is a failure to reach
// the title, not a missing video, so it falls back instead of refusing everybody's requests.
const OEMBED_MISSING = new Set([400, 401, 403, 404]);
const fallbackTitle = (videoId) => `youtu.be/${videoId}`;

// The title is text only: control characters, bidi overrides and zero-width marks are dropped and
// spaces are collapsed, so what a client sees cannot be flipped or hidden by a title; then the
// room's own word filter and 100 character cut, like any other stored text. Never drawn as HTML.
const cleanTitle = (raw) => {
  const text = String(raw).replace(/\s+/g, " ").replace(/[\p{Cc}\p{Cf}\p{Co}\p{Cn}]/gu, "").trim();
  return cleanChat(text, TITLE_MAX) || "";
};

// keep the newest `max` entries of a map keyed by a timestamp (or by a list of timestamps)
const cap = (obj, max, stamp) => {
  const keys = Object.keys(obj);
  if (keys.length <= max) return;
  keys.sort((a, b) => stamp(obj[b]) - stamp(obj[a]));
  for (const k of keys.slice(max)) delete obj[k];
};

const emptyState = () => ({ current: null, waiting: [], last: {}, absentSince: 0 });
const idOf = (v) => (typeof v === "string" && v.length > 0 && v.length <= 64 ? v : "");

export function installSongQueue(Room) {
  Object.assign(Room.prototype, {
    // Every step reads the queue, changes it and writes it back; the steps wait for each other so a
    // request and an alarm firing together can't both take the same song (same as the rps matches).
    songQueueStep(fn) {
      const run = (this.songQueueRun || Promise.resolve()).then(fn);
      this.songQueueRun = run.catch(() => {});
      return run;
    },
    async songQueueLoad() {
      const s = await this.state.storage.get(KEY);
      return s && Array.isArray(s.waiting) && s.current !== undefined ? { last: {}, absentSince: 0, ...s } : emptyState();
    },
    async songQueueSave(before, after) {
      this.songQueuePrune(after, Date.now());
      if (JSON.stringify(before) !== JSON.stringify(after)) await this.state.storage.put(KEY, after);
    },

    // The per-IP buckets, under their own storage key (`IP_KEY`) and keyed by a short HMAC tag of
    // the address (`tagOf`), never the address itself — SECURITY.md keeps no raw IP in a stored
    // value. Their own key, separate from the queue's, means an address that only ever asked once
    // still gets tracked (trimmed on the next write, same as the accounts) without ever pushing the
    // queue's own value — or this one — towards the 128 KiB a Durable Object value may hold. Kept in
    // storage, not memory, so the limit survives the room sleeping.
    async songQueueIpLoad() {
      return (await this.state.storage.get(IP_KEY)) || {};
    },
    songQueueIpList(ipts, tag, now) {
      return (ipts[tag] || []).filter((t) => now - t < IP_WINDOW_MS);
    },
    // Trimmed and capped before every write, exactly like `last`: a tag that asked once and never
    // came back does not stay forever, and the map cannot grow without bound.
    async songQueueIpSave(before, after) {
      const now = Date.now();
      for (const tag of Object.keys(after)) {
        const keep = after[tag].filter((t) => now - t < IP_WINDOW_MS).slice(-IP_MAX);
        if (keep.length) after[tag] = keep;
        else delete after[tag];
      }
      cap(after, MAX_TRACKED_IPS, (list) => list[list.length - 1] || 0);
      if (JSON.stringify(before) !== JSON.stringify(after)) await this.state.storage.put(IP_KEY, after);
    },
    // What the account rate limit remembers is trimmed before every write: an account that asked
    // once and never came back must not pile up for ever. Any `ips` an older deploy left inside this
    // value goes away with this (raw IPs are not kept at all, only their tags, and only under IP_KEY).
    songQueuePrune(s, now) {
      delete s.ips;
      delete s.ipts;
      for (const k of Object.keys(s.last)) if (now - s.last[k] >= REQUEST_MS) delete s.last[k];
      cap(s.last, MAX_TRACKED, (t) => t);
    },

    // One snapshot, built for one connection: `mine` is that player's own requests (never broadcast
    // as-is, since "mine" means something different to everybody in the room).
    songQueueMsg(p, now, s) {
      const acct = p?.acct;
      const base = (x) => ({ id: x.id, videoId: x.videoId, title: x.title, name: x.name });
      const current = s.current && { ...base(s.current), at: s.current.at, seconds: s.current.seconds, mine: s.current.by === acct };
      return {
        t: "song-queue",
        now,
        current,
        waiting: s.waiting.map((x) => ({ ...base(x), mine: x.by === acct })),
        limits: { perAccount: PER_ACCOUNT, maxWaiting: MAX_WAITING, maxSeconds: MAX_SECONDS, everySeconds: REQUEST_MS / 1000 },
      };
    },
    songQueueBroadcast(s, now, except) {
      const msgs = new Map();
      for (const ws of this.openSockets()) {
        if (ws === except) continue;
        const p = ws.deserializeAttachment();
        if (!msgs.has(p)) msgs.set(p, JSON.stringify(this.songQueueMsg(p, now, s)));
        try { ws.send(msgs.get(p)); } catch {}
      }
    },
    songQueueTell(ws, code, msg, action) {
      try { ws.send(JSON.stringify({ t: "song-queue", kind: "error", code, msg, action })); } catch {}
    },

    // When the room must look at the queue again: the end of the song it is playing, else Infinity
    // (the heartbeat alarm is the only other reason to wake up).
    songQueueEndsAt(s) {
      return s.current ? s.current.at + s.current.seconds * 1000 : Infinity;
    },
    // bring the room's alarm to `when` (never later than what is already set, never cancelled)
    songQueueArmAt(when) {
      if (!Number.isFinite(when) || this.openSockets().length === 0) return Promise.resolve();
      return this.state.storage.getAlarm().then((at) => (at == null || at > when ? this.state.storage.setAlarm(when) : null));
    },
    // bring the room's alarm to the end of the song (never later than the heartbeat, never cancelled)
    songQueueArm(s) {
      return this.songQueueArmAt(this.songQueueEndsAt(s));
    },

    // The title, asked of YouTube's public oEmbed for the id the room itself just validated: no key,
    // no secret, and nothing a client can claim. An answer that says the video is not there (400,
    // 401, 403, 404) refuses the request (`unavailable`); any other failure to reach the title —
    // timeout, 429, 5xx — only leaves the fallback, since YouTube being unreachable is not a
    // reason to refuse. Runs outside the chain: see songQueueAdd.
    async songQueueTitle(videoId) {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), OEMBED_MS);
      try {
        const watch = encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`);
        const res = await fetch(`https://www.youtube.com/oembed?format=json&url=${watch}`, { signal: ctrl.signal });
        // only the answers that really mean "no such video" refuse the request: a 429 (YouTube's
        // limit on shared IPs) or a 5xx is a failure to reach the title, and nobody's requests are
        // refused because YouTube is rate limiting or having a bad day
        if (!res.ok) return OEMBED_MISSING.has(res.status) ? { refuse: true } : { title: fallbackTitle(videoId) };
        const data = await res.json();
        const title = data && typeof data.title === "string" ? cleanTitle(data.title) : "";
        return { title: title || fallbackTitle(videoId) };
      } catch {
        return { title: fallbackTitle(videoId) };
      } finally {
        clearTimeout(timer);
      }
    },

    // The last connection of an account just closed (Room.leave, next to the cat and the friends'
    // presence). If that account owns the song, its 15s grace starts now instead of whenever the
    // room happens to sweep next — so "the owner left" really ends the turn in 15s, and a page
    // refresh or a second tab still cancels it, because the sweep below only drops what is still
    // absent when the alarm rings.
    async songQueueGone(acct) {
      if (acct == null) return;
      return this.songQueueStep(async () => {
        const now = Date.now();
        const before = await this.songQueueLoad();
        if (!before.current || before.current.by !== acct || this.socketsOf(acct).length) return;
        const s = structuredClone(before);
        if (!s.absentSince) s.absentSince = now;
        await this.songQueueSave(before, s);
        await this.songQueueArmAt(now + ABSENT_MS);
      });
    },

    // Time passing: a song that ran out ends, the next one starts. Also the requester's account being
    // gone (no connection with it open for ABSENT_MS): its turn ends instead of holding the room for
    // the rest of a slot nobody can report on, and anything it had waiting goes with it.
    songQueueAdvance(s, now) {
      let changed = false;
      const drop = () => {
        s.current = null;
        s.absentSince = 0;
        changed = true;
      };
      if (s.current && now >= this.songQueueEndsAt(s)) drop();
      if (s.current) {
        const here = this.socketsOf(s.current.by).length > 0;
        if (here) {
          if (s.absentSince) { s.absentSince = 0; changed = true; }
        } else if (!s.absentSince) { s.absentSince = now; changed = true; }
        else if (now - s.absentSince >= ABSENT_MS) {
          const by = s.current.by;
          const kept = s.waiting.filter((x) => x.by !== by);
          if (kept.length !== s.waiting.length) { s.waiting = kept; changed = true; }
          drop();
        }
      } else if (s.absentSince) { s.absentSince = 0; changed = true; }
      if (!s.current && s.waiting.length) {
        const next = s.waiting.shift();
        s.current = { ...next, at: now, seconds: MAX_SECONDS };
        s.absentSince = 0;
        changed = true;
      }
      return changed;
    },

    // What the room calls as a player connects: the queue catching up must never be what keeps the
    // room from accepting a connection, nor what the player waits for — a step can be busy for up
    // to the oEmbed timeout. The join goes into the chain and answers this socket when it gets
    // there; the snapshot the player sees right now comes from a plain read (songQueueSend), which
    // changes nothing, and the join sends a fresher one afterwards.
    songQueueWelcome(ws, now) {
      this.songQueueJoin(ws, now).catch(() => {});
      return this.songQueueSend(ws).catch(() => {});
    },

    // Join, sweep and a message are all steps of one chain (songQueueStep above): a step may await
    // something between reading the queue and writing it back — the admin password check, YouTube's
    // title — without a join or a sweep landing in between and being overwritten.
    // Called when a connection joins: catch up on the time that passed, answer only this socket.
    songQueueJoin(ws, now, except = ws) {
      return this.songQueueStep(async () => {
        const before = await this.songQueueLoad();
        const s = structuredClone(before);
        const changed = this.songQueueAdvance(s, now);
        await this.songQueueSave(before, s);
        if (changed) this.songQueueBroadcast(s, now, except);
        try { ws.send(JSON.stringify(this.songQueueMsg(ws.deserializeAttachment(), now, s))); } catch {}
        await this.songQueueArm(s);
        return s;
      });
    },

    // This connection just learned who it is (a login): its own view of the queue (mine, the request
    // button) changed with it, so it gets a fresh snapshot without waiting for the next change.
    async songQueueSend(ws) {
      const s = await this.songQueueLoad();
      try { ws.send(JSON.stringify(this.songQueueMsg(ws.deserializeAttachment(), Date.now(), s))); } catch {}
    },

    // From the room's alarm: the song that ran out, told to everyone. Also where the IP buckets get
    // pruned on a quiet room — an `add` prunes them too, but a room with nobody asking for songs
    // still wakes up here (the radio's own heartbeat), so a stale bucket cannot sit forever either.
    songQueueSweep(now, except = null) {
      return this.songQueueStep(async () => {
        const before = await this.songQueueLoad();
        const s = structuredClone(before);
        const changed = this.songQueueAdvance(s, now);
        await this.songQueueSave(before, s);
        const beforeIps = await this.songQueueIpLoad();
        await this.songQueueIpSave(beforeIps, structuredClone(beforeIps));
        if (changed) this.songQueueBroadcast(s, now, except);
        await this.songQueueArm(s);
        return s;
      });
    },

    songQueueMessage(ws, p, m) {
      if (m.action === "add") return this.songQueueAdd(ws, p, m);
      return this.songQueueStep(() => this.songQueueMessageNow(ws, p, m));
    },
    // What an `add` can say without the queue having changed: who is asking, what the link is, and
    // what the queue and the rate limits say right now. The step makes the same checks again on its
    // own read before it writes; this copy only decides whether looking the title up is worth it.
    async songQueueAsk(s, ipts, p, m, now) {
      if (p.acct == null) return { code: "login-required", msg: "log in with GitHub to ask for a song" };
      if (!parseYoutubeId(m.url ?? m.link ?? "")) return { code: "invalid-link", msg: "that is not a YouTube video link" };
      // only what is still waiting counts: the song already playing is not a slot to fill
      if (s.waiting.filter((x) => x.by === p.acct).length >= PER_ACCOUNT)
        return { code: "limit-reached", msg: `you already have ${PER_ACCOUNT} songs waiting` };
      if (s.waiting.length >= MAX_WAITING) return { code: "queue-full", msg: "the queue is full, wait for a song to play" };
      if (now - (s.last[p.acct] || 0) < REQUEST_MS) return { code: "rate-limited", msg: "wait a moment before asking for another song" };
      // the second barrier, by the tag of the address and stored, so it does not reset when the room sleeps
      const tag = await this.tagOf(p.ip);
      if (this.songQueueIpList(ipts, tag, now).length >= IP_MAX)
        return { code: "rate-limited", msg: "too many songs asked for here, wait a minute" };
      return null;
    },
    // Everything an `add` waits for happens outside the chain, so a slow YouTube never holds up the
    // other steps (a join, a sweep, the owner's grace): parse the link, ask for the title (up to
    // OEMBED_MS), then hand both to one step, which re-checks the request on its own read of the
    // queue. A request that cannot pass the checks above never reaches YouTube.
    async songQueueAdd(ws, p, m) {
      const now = Date.now();
      const pre = await this.songQueueLoad();
      const preIps = await this.songQueueIpLoad();
      const ask = await this.songQueueAsk(pre, preIps, p, m, now);
      if (ask) { this.songQueueTell(ws, ask.code, ask.msg, "add"); return; }
      // One oEmbed fetch in flight per account: several `add`s from the same account, back to back,
      // would otherwise each fire their own fetch before any of them is charged (the charge only
      // happens inside the step, once the fetch resolves). The rest wait instead of asking YouTube.
      this.songAdding ||= new Set();
      if (p.acct != null && this.songAdding.has(p.acct)) {
        this.songQueueTell(ws, "rate-limited", "wait a moment before asking for another song", "add");
        return;
      }
      if (p.acct != null) this.songAdding.add(p.acct);
      let added;
      try {
        const videoId = parseYoutubeId(m.url ?? m.link ?? "");
        const got = await this.songQueueTitle(videoId);
        added = { videoId, title: got.title || fallbackTitle(videoId), refused: !!got.refuse };
      } finally {
        if (p.acct != null) this.songAdding.delete(p.acct);
      }
      return this.songQueueStep(() => this.songQueueMessageNow(ws, p, m, added));
    },
    async songQueueMessageNow(ws, p, m, added = null) {
      const now = Date.now();
      const before = await this.songQueueLoad();
      const beforeIps = await this.songQueueIpLoad();
      const s = structuredClone(before);
      const ipts = structuredClone(beforeIps);
      let changed = this.songQueueAdvance(s, now); // whatever ran out goes first, like the rps matches
      const action = m.action;
      const err = (code, msg) => this.songQueueTell(ws, code, msg, action);
      const touched = await this.songQueueAct(ws, p, m, s, ipts, now, err, added);
      if (touched) {
        // a remove, an "ended" or an "error" can end the song right here: the next one starts now,
        // not at the next alarm, so nobody sees a null current and a flicker back to the playlist
        this.songQueueAdvance(s, now);
        changed = true;
      }
      await this.songQueueSave(before, s);
      await this.songQueueIpSave(beforeIps, ipts);
      if (changed) this.songQueueBroadcast(s, now);
      if (action === "get") { try { ws.send(JSON.stringify(this.songQueueMsg(p, now, s))); } catch {} }
      await this.songQueueArm(s);
    },
    // One message against the queue in `s`; true when it changed something (the caller saves and sends)
    async songQueueAct(ws, p, m, s, ipts, now, err, added = null) {
      const action = m.action;
      if (action === "get") return false; // just this connection's view, sent by the caller
      if (action === "add") {
        // asked for outside the chain in songQueueAdd; these are the same checks again, on the read
        // this step owns, and only what passes here is written. Everything hangs on the account: a
        // guest still watches and listens to everything (ADR 024), it just cannot ask.
        const ask = await this.songQueueAsk(s, ipts, p, m, now);
        if (ask) return void err(ask.code, ask.msg);
        const videoId = added?.videoId || parseYoutubeId(m.url ?? m.link ?? "");
        if (!videoId) return void err("invalid-link", "that is not a YouTube video link");
        // charged before anything else: even a refused video cost a request, so nobody can spin
        // YouTube (or this room) by asking again the moment an answer comes back. The bucket is the
        // tag of the address, stored under IP_KEY and trimmed by songQueueIpSave — never the address
        // itself.
        const tag = await this.tagOf(p.ip);
        const list = this.songQueueIpList(ipts, tag, now);
        s.last[p.acct] = now;
        ipts[tag] = [...list, now];
        if (added?.refused) return void err("unavailable", "that video is not available");
        // the title is YouTube's own answer for this id, never what the client sends along
        s.waiting.push({ id: crypto.randomUUID(), videoId, title: added?.title || fallbackTitle(videoId), by: p.acct, name: p.name });
        return true;
      }
      if (action === "remove") {
        const id = idOf(m.id);
        const at = s.waiting.findIndex((x) => x.id === id);
        const by = at >= 0 ? s.waiting[at].by : s.current && s.current.id === id ? s.current.by : null;
        if (by == null) return void err("gone", "that song is not in the queue any more");
        let admin = p.admin === true;
        if (!admin && typeof m.password === "string") {
          // the admin's own password check (lockout and all), answered as a queue error so the
          // player's form knows which action was refused
          const check = await this.checkAdmin(p.ip, m.password);
          if (!check.ok) return void err("not-admin", check.msg);
          admin = true;
        }
        if (!admin && by !== p.acct) return void err("gone", "you can only remove your own songs");
        if (at >= 0) s.waiting.splice(at, 1);
        else s.current = null;
        return true;
      }
      if (action !== "duration" && action !== "ended" && action !== "error") return false;
      // only the requester's own browser may say anything about a song, and only while it is the one
      // playing: nobody else's report can shorten somebody else's music (ADR 024). Silent when it is
      // not theirs: a report about somebody else's song is nobody's business to complain about.
      const cur = s.current;
      if (!cur || cur.id !== idOf(m.id) || cur.by !== p.acct) return false;
      if (action === "duration") {
        const secs = Number(m.seconds);
        if (!Number.isFinite(secs) || secs <= 0) return false;
        const seconds = Math.max(MIN_SECONDS, Math.min(MAX_SECONDS, Math.round(secs)));
        if (seconds === cur.seconds) return false;
        cur.seconds = seconds; // always inside the room's own slot: a report can only shorten it
        return true;
      }
      if (now - cur.at < MIN_PLAY_MS) return false; // a song can't be skipped the moment it starts
      cur.seconds = Math.max(MIN_SECONDS, Math.floor((now - cur.at) / 1000)); // already played: the advance ends it
      return true;
    },
  });
}
