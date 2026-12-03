# ADR 048: A login lasts 30 days, and can be ended everywhere

|              |                 |
| ------------ | --------------- |
| **Status**   | Proposed        |
| **Date**     | 2026-12-02      |
| **Deciders** | Yudi Ganeko     |

## Context

The GitHub login ([ADR 015](015-accounts-in-d1.md)) gives the browser a random session; the room keeps only its SHA-256, with the time it was opened (`sessions.created_at`). That time was never read: a session opened once worked for ever. A session copied from a browser (a shared or lost computer, a phone, a malicious extension) kept the account open with no end, and there was no way to end the sessions you were not holding: "log out" ended only this browser's (OWASP A07, identification and authentication failures).

## Decision

- **A session lasts `SESSION_MS`, 30 days from its login** (`worker/accounts.js`). Looking a session up reads its `created_at` too; past 30 days it is deleted and the browser is told to log in again (`github-out`, as for any session the room doesn't know).
- **The daily archive deletes the sessions past their 30 days** (`pruneSessions`), so the table only holds sessions someone can use.
- **Log out everywhere**: `{ t: "github-out", session, everywhere: true }` ends every session of the account that session belongs to (`closeSessions`): the account comes from the session, never from a number the client sends. The account's other open connections are told and become guests at once. In the game: a button beside "log out" on your own profile (with a confirmation), or `/github logout all` in the chat.
- No schema change: `created_at` was already there.

## Alternatives considered

| Alternative | Why not |
| --- | --- |
| A sliding expiry (renewed on each visit) | A write to D1 on every visit, and a session in regular use would never end; 30 days from the login is predictable and costs nothing. |
| A shorter life (a day, a week) | Players would log in all the time for a game; the account holds a name, a profile and friends, not money. 30 days with "log out everywhere" bounds a stolen session without that. |
| Sessions in an `HttpOnly` cookie | The session also travels over the WebSocket's messages; a cookie is the admin's way in another change. This bounds the session wherever it is kept. |

## Consequences

- Every player logs in again 30 days after their last login; the browser is told and shows the login button.
- A session copied from a browser is worth 30 days at most, and nothing after "log out everywhere".
