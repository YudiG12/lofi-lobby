# ADR 046: Spam mutes outlive the room's hibernation

|              |                 |
| ------------ | --------------- |
| **Status**   | Proposed        |
| **Date**     | 2026-12-02      |
| **Deciders** | Yudi Ganeko     |

## Context

Chat spam (the same line again and again, or the chat's rate limit) earns a strike, and each strike mutes for longer: a warning, 15 s, 1 min, 5 min, 30 min, forgotten after 30 quiet minutes. The strikes and the mute lived only in the room's memory (`this.spam`). The room is a Durable Object with hibernating WebSockets: a few seconds after its last message it may be evicted from memory and wake again for the next one, with `this.spam` empty ([security hardening guide](../security-hardening.md), item 7).

Measured on `wrangler dev`: a spammer muted for 15 s waited 12 s without a word and their next message reached everyone; and the steps never went past the first, three offences in a row were each "a warning, then 15 s", so the 1, 5 and 30 minute mutes never happened.

## Decision

- At each strike the room keeps `mute:<ip>` → `{ strikes, mutedUntil, lastStrike }` in its storage (a strike is rare, so the writes are few; nobody who doesn't spam costs one).
- Every place that asks whether an IP is muted loads the mute first: the chat, typing, the chat's rate limit, reactions, private messages and letters. The first time after the room woke, `loadSpam` reads it back into `this.spam`; an IP the room already knows this run is never overwritten from storage. A test fails if a new `spamOf` check comes without `loadSpam` before it.
- `strike` reads it first too, so the steps go on from where they were.
- The daily archive deletes the kept mutes that are of no more use (`muteOver`): over, and their strikes forgotten (30 minutes after the last one). Keys are by IP like the room's other per-IP records (`ban:`, `note-at:`), and like them never leave the server.

## Alternatives considered

| Alternative | Why not |
| --- | --- |
| Keep the room from hibernating | Hibernation is what keeps an idle room free; a mute should not depend on it. |
| Read storage on every chat line | A read per message for everyone; the memory map stays the fast path and storage is read once per IP per wake. |
| Mutes per account | Guests chat too, and a new tab is a new connection: the IP is what the room has (as for bans). |

## Consequences

- The same test: the spammer's message 14 s into a 15 s mute no longer reaches anyone, and offences go up the steps (15 s, 1 min, 5 min) across hibernations.
- People sharing an IP share a mute, as they already did while the room stayed awake.
