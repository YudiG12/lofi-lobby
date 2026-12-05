# ADR 026: The admin's browser keeps a session, never the password

| | |
|---|---|
| **Status** | Proposed |
| **Date** | 2026-12-02 |
| **Deciders** | Yudi Ganeko |

## Context

After `/admin`, the browser kept `ADMIN_PASSWORD` itself in `localStorage` and sent it with every admin action. Any script running on the page could read it, and it worked until someone changed the secret. The stats page did the same.

## Decision

- **The password is sent once**, to `POST /api/admin/login` (site's own origin only, 5 tries and then one every 10 s per IP, on top of the lockout that was there).
- **The browser gets a random session in a cookie**: `HttpOnly` (no script reads it), `Secure`, `SameSite=Strict`, 7 days. It goes by itself with the WebSocket and every request, so no admin message carries a secret.
- **The room keeps only an HMAC of the session**, keyed with `ADMIN_PASSWORD`, and when it ends ([`worker/admin.js`](../../worker/admin.js)). Changing the secret ends every session, also on connections already open: each record carries a second HMAC that only the password it was opened with gives. At most 10 are open.
- **Every admin action asks again** if the session still holds, so a session that ended gives nothing to a connection still open. `/logout`, or logging in again in the same browser, also takes the badge off at once; when a session just runs out, the badge goes on the next admin action or reconnect.
- **`localStorage` keeps only `admin = 1`**, which shows the buttons and gives no right. A password saved by an older build is deleted when the page loads.

## Alternatives considered

| Alternative | Why not |
|---|---|
| **A session token in `localStorage`**, like the GitHub login's | It ends and can be revoked, but a script on the page can still copy it. |
| **Admin by GitHub account** (account 0) | No password at all, but that session is in `localStorage` today, and it ties a deploy's admin to GitHub. Possible later. |

## Consequences

- The admin logs in again once after this deploy, and every 7 days.
- A script injected in the page can still act as the admin while the page is open; it can't take the password or the session away with it.
- `Secure` cookies work on `http://localhost` in Chrome and Firefox, not in Safari: use one of them for local admin work.
