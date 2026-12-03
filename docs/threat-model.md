# Threat model

What could go wrong with Lofi Lobby, what already stops it, and what is left. It is organized with **STRIDE** (Spoofing, Tampering, Repudiation, Information disclosure, Denial of service, Elevation of privilege). [SECURITY.md](../SECURITY.md) lists the controls; this document says which threat each one answers. When something goes wrong, see the [runbook](security-runbook.md).

Review it when a change adds something a player can send, a secret, a store of personal data, or a third party.

## The system

```
 Browser (public code, anyone)                 Cloudflare                                  Third parties
 ┌────────────────────────┐   HTTPS / WSS   ┌──────────────┐   stub   ┌─────────────────┐
 │ game (three.js)         │ ─────────────▶ │ Worker        │ ───────▶ │ Room (Durable    │ ──▶ D1: accounts, sessions,
 │ wall key, GitHub session│ ◀───────────── │ routes, origin│ ◀─────── │ Object "lobby"):  │     profile likes
 │ admin login box         │   ①            │ check, headers│   ②      │ players, chat,    │ ──▶ Analytics Engine (stats)
 └────────────────────────┘                 └──────────────┘          │ wall, bans, mutes │ ──▶ GitHub API (login, news)
          │ ③ YouTube iframe, Google Fonts, GitHub images             └─────────────────┘ ◀── GitHub webhook ④
          ▼
     youtube.com, fonts.gstatic.com, githubusercontent.com          GitHub Actions ⑤ (CI only: no deploy credentials)
```

**Trust boundaries:** ① everything from the browser is untrusted (the client is public, anyone can write their own); ② the Worker and the room trust each other; ③ third-party content in the page; ④ requests that claim to come from GitHub; ⑤ the code that builds and checks pull requests.

## What is worth protecting

| Asset | Why | Where |
| --- | --- | --- |
| `ADMIN_PASSWORD` | Kick, ban, delete notes, read stats | Worker secret; the admin's browser keeps only an `HttpOnly` session cookie ([ADR 026](adr/026-admin-session-cookie.md)) |
| GitHub sessions | Act as an account (friends, private messages, profile) | Browser; D1 keeps only a SHA-256 |
| Account e-mails | Personal data | D1 only, never sent to a browser |
| Private messages | Personal data | Room storage, between friends |
| Letters (mail) | Personal data | D1, between two accounts ([ADR 029](adr/029-town-mail.md)) |
| IP addresses | Personal data (LGPD/GDPR) | Memory only; stored as keyed tags |
| `CF_API_TOKEN`, `GITHUB_WEBHOOK_SECRET` | Read analytics; trigger GitHub reads | Worker secrets |
| The room being up | One room object for everyone | Durable Object `lobby` |
| The wall and chat | Public, kept; what people see | Room storage |

## STRIDE

| | Threat | What stops it | Left / status |
| --- | --- | --- | --- |
| **S** | Someone claims to be another account | Accounts come only from the GitHub device flow; the room takes the account from the session in D1, never a number from the client | — |
| **S** | Someone claims to be the admin | One secret, sent once to `/api/admin/login` and compared in constant time; 20 wrong tries lock an IP for a minute, and the login takes one try every 10 s; then an `HttpOnly` session ([ADR 026](adr/026-admin-session-cookie.md)) | The lock is per IPv4/IPv6 address, not per /64: an IPv6 user changes address for free |
| **S** | Another site uses the game as the visitor (CSRF, WebSocket hijacking) | Origin check on the WebSocket and on every writing request; `frame-ancestors 'none'` ([ADR 044](adr/044-security-headers-and-csp.md)) | — |
| **S** | Forged GitHub webhook | HMAC `X-Hub-Signature-256`, constant-time; it can only start a read | — |
| **T** | Script injected in the page (XSS) | Network text drawn with `textContent`; CSP without inline scripts ([ADR 044](adr/044-security-headers-and-csp.md)) | `public/stats.html` still needs `'unsafe-inline'` |
| **T** | Editing or deleting someone else's note | Wall key whose SHA-256 is never sent; admin password for anything else | Losing the browser's data loses the key (by design) |
| **T** | Two requests at once beating a limit (TOCTOU) | Storage operations under the room's input gate | Not reproduced (see [hardening guide](security-hardening.md), item 5) |
| **T** | A moved tag runs other code in CI | Actions pinned to commits, Dependabot ([ADR 051](adr/051-supply-chain-pins-and-dependabot.md)) | — |
| **R** | An admin action or attack leaves no trace | Security events in Analytics Engine, with detection queries ([ADR 047](adr/047-security-event-logging.md)) | Events are sampled and kept 90 days |
| **I** | IPs recovered from stats or admin tags | HMAC with the room's key ([ADR 050](adr/050-keyed-visitor-hash-and-wider-ip-tags.md)) | — |
| **I** | E-mail leaked to a browser | Never in any message, not even to its owner | — |
| **I** | Private messages read by others | Sent only to the two accounts in the chat: friends, or a non-friend who accepted a chat invitation. Deleted when either side removes the other (a friend, or a friend request withdrawn or declined) or deletes their account ([ADR 049](adr/049-delete-your-account.md)) | Stored in clear in the room; a chat from an invitation has no button of its own to end it |
| **I** | Letters read by others | A letter is for an account number, and the box opened is the connection's account, from the login session, never a name ([ADR 029](adr/029-town-mail.md)); deleted with the account ([ADR 049](adr/049-delete-your-account.md)) | Stored in clear in D1 |
| **I** | A stolen session used for ever | 30-day sessions, "log out on every device" ([ADR 048](adr/048-session-lifetime.md)) | — |
| **I** | Personal data kept after someone leaves | Account deletion ([ADR 049](adr/049-delete-your-account.md)) | — |
| **D** | Huge request bodies exhaust memory | Streaming read with a byte limit ([ADR 045](adr/045-request-bodies-read-within-a-limit.md)) | — |
| **D** | Connection floods fill the room | 100 players, 3 connections per IP, token buckets per message type | Many IPs (a botnet) need Cloudflare's WAF |
| **D** | Chat spam | Progressive mute that survives hibernation ([ADR 046](adr/046-spam-mutes-outlive-hibernation.md)), word filter | — |
| **D** | A vulnerable dependency in what ships | CI fails on a high advisory (`npm audit --omit=dev`) ([ADR 051](adr/051-supply-chain-pins-and-dependabot.md)) | `ws` advisory in dev tools, accepted |
| **E** | A player gets admin powers | Every admin action checks the password in the room, never a flag from the client | — |
| **E** | A pull request runs with the base repository's token | `pull_request_target` runs main's script only, never the pull request's code; read-only permissions; `persist-credentials: false` | — |
| **E** | A compromised third-party script (YouTube) | CSP allows scripts only from the site and `www.youtube.com` | It can act as the admin while an admin's page is open, but can't read the password or the session cookie ([ADR 026](adr/026-admin-session-cookie.md)) |

## Accepted risks

- **The account e-mail is kept** ([ADR 015](adr/015-accounts-in-d1.md)): the owner keeps it for the account's safety. It never leaves the server and is erased with the account.
- **Bans are per IP**: people behind one IP share them, and a new IP gets around them. The admin's tag shows who shares one.
- **The `ws` advisory in `wrangler dev`**: dev only, listens on `localhost` ([ADR 051](adr/051-supply-chain-pins-and-dependabot.md)).
