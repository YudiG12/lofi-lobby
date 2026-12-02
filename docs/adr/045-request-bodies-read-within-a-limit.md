# ADR 045: Request bodies are read within a limit

|              |                 |
| ------------ | --------------- |
| **Status**   | Proposed        |
| **Date**     | 2026-12-02      |
| **Deciders** | Yudi Ganeko     |

## Context

Every HTTP write (a note, its edit, a reply, a like, a new name, the page-close beacon, GitHub's webhook) checked its size by the `Content-Length` header and then read the body with `await req.text()`. A body sent in chunks, or over HTTP/2 or 3, can come without that header ([security hardening guide](../security-hardening.md), item 2):

- the like checked `Number(Content-Length) <= 200`, and `Number(null)` is `0`, so a missing header let any body through;
- the beacon (`/api/leave`) only checked the header when it was there;
- the webhook (`/api/github`) read the whole body, up to anything, **before** checking its signature, and anyone can send to that address.

The room is one Durable Object: a few large bodies at once are all in its memory, for everyone in the game. Measured on `wrangler dev`: 50 MB with no `Content-Length` were read whole by the like and the beacon (~300 ms each) before they answered.

## Decision

- `worker/body.js`: **`readBodyLimited(req, max)`** reads the stream itself, counting bytes (UTF-8, not characters), and **stops and cancels as soon as it is past `max`**; a declared `Content-Length` past `max` is refused before the stream is opened. `readJsonLimited` answers `{ value }`, or `{ status: 413 }` / `{ status: 400 }`.
- Every body the Worker reads goes through it, with its own limit: a like 200 bytes, a name change 1 KB, a reply 4 KB, a note and its edit 12 KB, the beacon 256 bytes, the admin's login `LOGIN_BYTES` (it also keeps asking for a `Content-Length`, as [ADR 026](026-admin-session-cookie.md) decided), the webhook 2 MB (read within the limit before the signature is checked). No `req.text()` or `req.json()` is left in `worker/`.
- The header is no longer required: what counts is what arrives.
- The beacon still asks for no `Content-Type` (`sendBeacon` sends `text/plain`).

## Alternatives considered

| Alternative | Why not |
| --- | --- |
| Require `Content-Length` everywhere | Browsers send it today, but the real bound is what is read; HTTP/2 and 3 don't need it. |
| A WAF rule on body size | Outside the code and the tests; each self-deployed copy would need it. It can be added on top. |

## Consequences

- The same 50 MB are now refused right after the limit: the connection is answered with `413` and dropped while the sender is still sending (~70–150 ms, nothing kept).
- A new endpoint that reads a body must use `readBodyLimited` / `readJsonLimited`.
