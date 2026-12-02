# ADR 024: Song queue, requested by GitHub account, synced like the radio

| | |
|---|---|
| **Status** | Proposed |
| **Date** | 2026-12-01 |
| **Deciders** | Dev front end, Dev back end 2 |

## Context

The radio (ADR 002) plays the same looping playlist for everyone, with nobody but an admin able to
change it. Issue #105 asks for a first slice of player-picked music: paste a YouTube link, it joins
a shared queue, everyone hears it at the same second. Spotify and a vote-to-skip are explicitly out
of this slice (two follow-up PRs are planned: vote-to-skip, and likes + a "DJ" medal).

Two constraints shaped the design:

- **The room trusts nothing from the client** (`AGENTS.md`), so a requested video's real duration
  can't come from whoever pasted the link — but asking YouTube's Data API for it needs an API key
  (`YOUTUBE_API_KEY`), a new secret and quota to manage, for a self-hostable project whose only secret
  today is `ADMIN_PASSWORD`.
- **A limit of 2 pending songs per person must hold per GitHub account**, not per browser tab or
  connection: an early review round found 3 tabs of the same account could otherwise queue 6 songs.

## Decision

- **No API key.** A request is capped at a fixed playback slot (`maxSeconds`, 480s) the room
  enforces from the start; the *requester's own browser* — the one playing the embedded YouTube
  player, exactly like the radio already does (ADR 002) — reports the learned duration
  (`{ action: "duration", id, seconds }`, only ever shortening the slot, 10..480s) and the natural end
  or a playback error (`{ action: "ended" | "error", id }`, ignored before 10s). Nobody else's report
  is trusted for someone else's request. This is the same trust level the radio already has for its
  fixed playlist (ADR 002: "durations are learned from the player as each video loads"), extended to
  arbitrary links with an owner check and a ceiling instead of a 1-hour guess.
- **Reusing the radio's sync, not a second player.** `src/radio.js` exports `setQueueTrack(track, callbacks)`:
  while the room's queue has a `current` song, it wins over the admin command and the looping
  playlist in the same `now − at` position math (ADR 002); `callbacks` (duration/ended/error) are only
  passed by the requester's own client. The queue hands control back to the radio the moment
  `current` is `null`.
- **The title comes from YouTube, not from the client.** On a request the room asks the *public*
  oEmbed endpoint for the video id it just validated itself (`https://www.youtube.com/oembed` with
  `url=https://www.youtube.com/watch?v=<id>`), with a ~3s timeout and no key or secret — so the title
  the room shows is YouTube's own, never something a client can claim (any client may send one).
  Only the answers that really mean "no such video" (400/401/403/404) refuse the request with
  `unavailable`, which is also what closes "a well-formed id for a video that does not exist" below;
  a 429 (YouTube's limit on shared Worker IPs) or any 5xx, a network error or a timeout only leave
  `youtu.be/<id>` as the title, because YouTube rate limiting or being unreachable is not a reason
  to refuse everybody's requests. The lookup runs *outside* the queue's step chain (`songQueueAdd`:
  parse, check, fetch, then one step that re-checks and writes), so waiting up to 3s for YouTube
  never holds up a join, a sweep or the owner's grace behind it — and a connecting player is
  answered from a plain read (`songQueueWelcome`) without waiting for the chain at all. Whatever
  arrives is cleaned like
  every other stored text (word filter, 100 characters) with control characters, bidi overrides and
  zero-width marks dropped and spaces collapsed, so a title cannot flip or hide text in the panel;
  it is still drawn with `textContent`, never as HTML. oEmbed reports no length, so the slot stays
  what the room gives it: its own ceiling, shortened only by the requester's own `duration` report.
- **Per-account limits and ownership.** Requesting a song requires being logged in with GitHub
  (`worker/accounts.js`, ADR 015); a guest sees and hears the queue but the request button prompts a
  login instead of failing. The limit (2 pending), the rate limit, and who may remove a request are
  all keyed by the account id already tracked per connection (`p.acct`), never by the connection or
  tab; an account with several tabs open shares its 2-song budget. Removing your own request needs no
  password; removing anyone else's is the existing admin action (admin password, like the radio's
  `previous`/`restart`/`next`).
- **An absent requester's turn doesn't freeze the room.** If the last open connection of the
  requester's account disconnects, `Room.leave()` calls `songQueueGone(acct)` right next to the
  per-account presence signal already there for the friends list (`presence(acct, false)`,
  `worker/social.js`): the 15s grace period starts at that moment and the room's alarm is armed for
  the end of it, so the turn really ends 15s after the tab closed (no waiting for the next heartbeat
  sweep). Reconnecting or a second tab staying open cancels it, because the sweep only drops what is
  still absent when the alarm rings. If the account is still gone
  after that, its `current` request advances the queue and its still-`waiting` requests are dropped,
  instead of either (a) waiting out the full 480s slot in silence, or (b) trusting another listener's
  report for a song that isn't theirs.
- **Validation and ids.** The server parses the link itself and only ever accepts an 11-character
  YouTube video id; every request gets a server-generated id, not one the client makes up. Such an
  id can still name a video that does not exist (the parse only knows the shape): that is caught
  by the oEmbed answer above — `unavailable` — and the only residue is a network failure on a dead
  id, which plays up to the 480s slot until the owner or the admin ends it (a YouTube hiccup is not
  worth refusing a good request over; the vote-to-skip PR lets the room end it).
  `src/song-queue-url.js` does the same parse on the client, pure and tested, only for instant
  feedback before the round trip. Accepted: a bare id, `youtu.be/<id>` (with or without a trailing
  slash), `youtube.com/watch?v=<id>`, and `youtube.com/<shorts|embed|live>/<id>`, each with or
  without its `https://` (a link copied from the address bar often drops it), `www.`/`m.` and
  `music.youtube.com`; only `http:`/`https:`, and a userinfo in the URL (`https://evil.com@youtube.com/…`)
  is rejected rather than read as that host. Not accepted on purpose: `youtube-nocookie.com` and the
  old `/v/<id>` form.
- **Left open on purpose for the planned follow-ups** (not implemented here): every queued item
  already carries a stable id and its requester's account id, and the room already knows who is
  online in the scene — what a vote-to-skip (one per account) or a like/medal count would both need.

## Alternatives considered

| Alternative | Why not |
|---|---|
| **YouTube Data API v3 for the real duration** | A new secret and quota for every self-hosted deploy (`AGENTS.md`'s `deploy-your-own`), to replace a guess the radio already lives with; the playback-slot ceiling plus an owner-reported, only-shortening duration gets the same abuse protection (nobody can claim a 2-hour video is 8 minutes) without it. |
| **Limit by connection/socket** | What an earlier review round found broken: the same account in 3 tabs queued 6 songs. |
| **Trust any listener's "it ended" report** (quorum of 2 accounts, or half the room) | Reopens exactly the client trust the per-request owner check exists to close; a disconnect is already a clean, server-known signal that doesn't need a quorum, and letting strangers end a song is the abuse the owner check exists to prevent. |
| **Accept the first listener's `duration` while the owner is offline** | Same trust problem with a smaller door: still a stranger's number deciding when somebody else's turn ends, and "offline" needs a judgment call the presence rule already makes better (15s, then the queue just advances). |
| **Advance the queue the instant a socket closes, no grace** | A page refresh, a flaky mobile network or the DO waking from hibernation would cut the song for everyone. What was kept from this idea is the *trigger*: `Room.leave()` now starts the 15s grace immediately (see above), so the owner leaving really ends the turn in 15s instead of whenever the room next sweeps, while a reconnect still cancels it. |
| **A full vote-to-skip in this PR** | Explicitly a separate, later PR of its own; quorum, who it excludes (the requester never needs to vote to remove their own) and double-vote rules deserve their own review. |
| **Take the title from the client** | Whatever the browser sends is unverified text about somebody else's song; a title also has to be right for everybody in the room, so the room asks YouTube itself (public oEmbed, no key) and only ever draws what comes back. |
| **Keep raw IPs in the stored queue, pruned** | Pruning fixes the size but still leaves a raw IP in a stored value, which `SECURITY.md` forbids. The buckets are stored under the room's own HMAC tag of the address (`tagOf`, two bytes, the same one names use) — no address can be turned back out of the value — and are trimmed on every write like the accounts. Memory-only was the first version; it loses the second barrier whenever the room sleeps or hibernates, which quietly lets one address ask at one song per 15s (QA's burst-vs-paced finding). |
| **Keep the (now storage-backed) per-IP buckets inside the "song-queue" value, next to `last`** | Works today, but ties the buckets' growth to the same 128 KiB Durable Object value as the queue itself: a room with many distinct addresses pushes both towards the limit together, and a write that trims one still has to rewrite the whole other. A storage key of their own (`song-queue-ip`) isolates that growth, and a sweep or an `add` only ever rewrites the smaller of the two. |

## Consequences

- One new message type, `song-queue`, documented in `worker/song-queue.js`; errors come back as
  `{ t: "song-queue", kind: "error", action, code, msg }` to the requester only, so a rejected paste
  can be fixed instead of retyped (`action` is the one that failed — `add | remove | duration | ended
  | error` — so a refused removal never clears a filled-in request form). Codes: `login-required`,
  `invalid-link`, `limit-reached`, `queue-full`, `rate-limited`, `gone`, `not-admin`, `unavailable`.
- **What the rate limit remembers stays small and private.** The per-account stamp lives in the
  "song-queue" value itself (one Durable Object value is limited to 128 KiB), so it is trimmed on
  every write — past its 15s gap, and hard-capped — instead of growing for ever. The per-IP buckets
  live under their own storage key (`song-queue-ip`), keyed by a short HMAC tag of the address
  (`tagOf`), never under the address itself, as `SECURITY.md` asks ("never the IP"); their own key
  means an address that only ever asks once still gets a bucket without either value growing
  towards the other's share of the 128 KiB. They survive the room sleeping (storage, not memory, so
  a paced abuser one request every ~15s does not quietly reset the barrier — QA's burst-vs-paced
  finding) and are trimmed to their 60s window and capped on every write, from an `add` or from the
  room's own sweep (so a quiet room with nobody asking still gets its stale buckets pruned).
- **Known limitation, accepted on purpose (product decision, option "keep it as is"):** a request
  nobody ever reports a duration for, whose owner stays online the whole time, occupies its slot for
  the full `maxSeconds` (480s) even once the real video is shorter — a frozen background tab, a dead
  connection that never closed, or a player that never fires `ended`. The owner *offline* is not part
  of this: that case is caught by the 15s presence rule above. Nobody can trigger it on purpose
  (only the owner's account may shorten or end their own song), so it costs silence, never abuse;
  it is the same shape of limitation the radio already has for a video whose length it hasn't
  learned yet (ADR 002: guessed at one hour until the player reports otherwise). The planned
  vote-to-skip PR closes it from the room's side: any listener can end a song then, which is
  exactly why quorum rules need their own review instead of being smuggled in here.
- The admin radio controls (`previous`/`restart`/`next`) are not disabled while a queued song is
  playing; using them mid-song is an unlikely, pre-existing edge case left for a later pass.
