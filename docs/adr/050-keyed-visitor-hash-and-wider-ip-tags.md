# ADR 050: A keyed visitor hash, and wider IP tags

|              |                 |
| ------------ | --------------- |
| **Status**   | Proposed        |
| **Date**     | 2026-12-02      |
| **Deciders** | Yudi Ganeko     |

## Context

Two short identifiers stand for an IP ([security hardening guide](../security-hardening.md), item 10):

- **The stats' visitor** (`blob4` in Analytics Engine, for unique players a day) was the first 6 bytes of `SHA-256(IP + "|" + day)`, with no key. Anyone who can read the dataset (a leaked API token, a dashboard) can turn it back into the IP by trying IPs: one IPv4 range of 65,536 addresses took 36 ms on one CPU core, all of IPv4 about four hours, a GPU seconds.
- **The IP tag** (`tagOf`, an HMAC with the room's own random key) was 2 bytes, 65,536 values. Past a few hundred IPs, two of them sharing a tag is likely (the birthday bound). The tag keys the names an IP used (`names:<tag>`, shown to the admin in "who is this") and the likes cap per network on a note, so two strangers' names were mixed in the admin's menu (and could lead to banning the wrong one) and could share a like cap.

## Decision

- **`Room.visitorOf(ip, day)`** is an HMAC-SHA-256 of `"visitor|" + ip + "|" + day` with the room's secret key (the one `tagOf` already uses, random, made once, kept only in the room's storage), 6 bytes. The same player is still one visitor a day; without the key, trying IPs finds nothing.
- **`Room.tagOf(ip)`** is 6 bytes (12 hex characters) of the same HMAC. The admin's menu shows the first 6 characters (`TAG_SHOWN`).
- Both come from one helper (`keyedHex`) and one key (`macKey`).

## Alternatives considered

| Alternative | Why not |
| --- | --- |
| A key that changes every day | Breaks "same network" across days for the admin; the visitor already changes daily because the day is part of what is signed. |
| Salt stored beside the hash | A salt that is stored with the data is read with it; a key the dataset never holds is what stops reversal. |
| Keep 2-byte tags, show more context | The collision is in the keys (`names:`, the like cap), not only on screen. |

## Consequences

- The day of the deploy, unique visitors are counted twice for players seen before and after it (old and new visitor values); once, for a day.
- Names kept under 4-character tags (`names:<4 hex>`) are no longer found, and after 6 hours `namesOf` hides them, but nothing deletes those records: they stay in the room's storage until someone deletes them. Likes given before keep their old tags, so the per-network cap on those notes counts them apart from new ones for as long as the notes exist (notes don't age out; their likes go only when the note is deleted).
- The farm keeps the tag on each bed for its beds-per-network cap (ADR 024): beds planted before the deploy carry a 4-character tag and don't count toward a network's 12-character one, so for one growing cycle a network can hold a few more beds than the cap. Who a bed belongs to goes by the wall key, which doesn't change.
- The room's key is now what protects both; it never leaves the room's storage.
