# ADR 047: Security events, and the queries that find attacks

|              |                 |
| ------------ | --------------- |
| **Status**   | Proposed        |
| **Date**     | 2026-12-02      |
| **Deciders** | Yudi Ganeko     |

## Context

The room kept three events in Workers Analytics Engine: `join`, `leave` and `chat`, for the stats page. Nothing an attacker does left a trace: wrong admin passwords and the lock they lead to, a right one (who became admin, and from where), kicks and bans, floods past the rate limits, spam strikes, a banned IP knocking again, sites trying to connect their visitors, calls to the webhook that GitHub didn't sign. An attack could only be seen while it happened, by someone in the game; afterwards, there was nothing to look at (OWASP A09, security logging and monitoring failures).

## Decision

- **`worker/security-log.js`**: `securityEvent(stats, kind, …)` writes one data point to the same dataset, with `index1 = "sec"` and `blob1 = "sec:<kind>"`, so the stats queries (which filter on their own events) don't change and no new binding is needed. Ten kinds: `admin_ok`, `admin_fail`, `admin_lock`, `moderation`, `rate_limited`, `spam_strike`, `banned_refused`, `too_many_connections`, `origin_refused`, `webhook_bad_signature`.
- **Nothing personal**: never an IP, a name, a password, a token or a message. Who is the IP's HMAC tag (`Room.tagOf`, keyed with a secret the room keeps; the same 4 characters the admin sees in the kick/ban menu), or, for refusals before the room (origin, webhook), the network's number (`as<asn>`). Every value is cut to a few plain characters, so nothing a client sends can be written there as it was sent.
- **Volume**: a flood past a rate limit is one event a minute per connection and type, not one per dropped message; the other kinds are rare by nature.
- **Never in the way**: a failing write is ignored; the game doesn't wait on it.
- **Finding attacks**: [docs/security-detections.md](../security-detections.md) has a query and what to do for each: brute force on the admin password (from one source, and spread over many to stay under the per-IP lock), an `admin_ok` nobody expected, the moderation audit trail, spam and bot waves, ban evasion, other sites using the game, the webhook probed. `/api/stats` also answers the last day by kind (`security`), for the admin.

## Alternatives considered

| Alternative | Why not |
| --- | --- |
| `console.log` (Workers Logs) | Kept for days and only searched by text; Analytics Engine keeps months and answers SQL, which is what detections need. Both can be used. |
| The IP, or a hash of it | The IP is personal data, and an unkeyed hash of an IPv4 address can be reversed by trying them all; a keyed tag correlates without identifying. |
| A dataset of its own | One more binding for everyone deploying their own copy; an index of its own in the same dataset is enough. |

## Consequences

- Counts are estimates when traffic is high (Analytics Engine samples): good for thresholds and trends.
- A 4-character tag can be shared by two IPs: it correlates, it doesn't prove.
- A new place where the room refuses something for security reasons should write an event of a listed kind (or a new one, with its query in the detections guide; a test checks that every kind has one).
