# Security runbook

What to do when something goes wrong. Each play says how you notice it, what to do first (contain), and how to close it. The detection queries are in [security-detections.md](security-detections.md); the threats behind each play are in the [threat model](threat-model.md).

**Rules for every play**

- Secrets are typed only into Wrangler's hidden prompt (`npx wrangler secret put <NAME>`), by the owner, in their own terminal. Never in a chat, an issue, a command line argument or a file.
- Write down what you saw and what you did, with times (UTC), as you go: it becomes the post-incident note (end of this page).
- Commands with `--remote` change the live game. Run them from the repository, signed in with `npx wrangler login`.

## 1. The admin password may be known

**You notice:** `admin_ok` from a tag or country you don't recognize; many `admin_fail` from many tags (detection 1); the password was pasted somewhere; a moderation you didn't do (detection 2).

1. **Contain.** Change it now: `npx wrangler secret put ADMIN_PASSWORD`. The new value is live in seconds: every admin session made with the old one ends, also on connections already open ([ADR 026](adr/026-admin-session-cookie.md)). In your browser, log in to the admin box again.
2. Check what was done with it: detection 2 (`sec:moderation`) for kicks, bans and deleted notes since the first unknown `admin_ok`.
3. Undo it: `/unban` in the chat clears every ban; a deleted note can't be brought back.
4. **Close.** How did it leak? The browser never keeps it ([ADR 026](adr/026-admin-session-cookie.md)): look for where it was typed or pasted (a shared computer, a chat, a file).

## 2. A bot flood, or the room is full

**You notice:** players can't join ("room is full"); `too_many_connections` and `rate_limited` climbing from many tags (detections 3 and 4).

1. **Contain.** Ban the flooding players from their name's menu (a 7-day ban of their IP); the menu's tag shows the others online from the same IP.
2. If they come from many IPs: in Cloudflare, add a WAF **rate limiting rule** on `/ws/*` (for example 10 requests per 10 seconds per IP), and a managed challenge for the ASN or country if one dominates (`blob5`/`blob3` in the events).
3. **Close.** Remove the WAF rule when it is over; a challenge left on also hits real players.

## 3. Spam on the wall or in the chat

**You notice:** players report it; many `spam_strike` events; new notes in a burst.

1. **Contain.** Delete the notes (admin, the trash on the note) and ban the writer from their name's menu. The chat mute grows by itself (it survives the room sleeping).
2. If a word gets through the filter, add it to `worker/moderation.js` in a pull request, with a test.
3. **Close.** Check `/unban` isn't needed for people behind the same IP (school, office).

## 4. Someone else's page is using the game

**You notice:** `origin_refused` with an unknown origin (detection 5).

1. Nothing gets through: the origin check refused it. Look at the origin: a mirror of the site, a phishing page?
2. If it pretends to be Lofi Lobby, report it to its host. If it is a legitimate copy that should work, its origin goes in `ALLOWED_ORIGINS`.

## 5. The webhook is being probed, or its secret leaked

**You notice:** `webhook_bad_signature` (detection 6).

1. A few: someone found the URL; nothing happens without the secret.
2. If the secret may be known: make a new one, set it in the GitHub repository's webhook settings and with `npx wrangler secret put GITHUB_WEBHOOK_SECRET`. All it could do was start reads from GitHub: a signed "merged" event starts one at once, without the 10-minute limit the other reads have, so many of them can spend the hourly GitHub API quota and the news board and pull request counts stop refreshing until it resets. No data is changed.

## 6. A GitHub session may be stolen

**You notice:** a player says their account did something they didn't.

1. **Contain.** Best: they press **log out on every device** on their profile ([ADR 048](adr/048-session-lifetime.md)). It ends every stored session **and** turns the account's open connections into guests at once.
2. If they can't, the owner ends every stored session of that account:
   ```sh
   npx wrangler d1 execute lofi-lobby --remote --command "DELETE FROM sessions WHERE n = <account number>"
   ```
   That stops any new connection, but **a connection already open keeps the account** until it reconnects or its session's 30 days run out (it then loses it at its next social or mail message); deleting the rows does not end it sooner. To end those connections now, kick **every** player whose profile shows that account number (`#<n>`), one by one, from the admin menu: a kick closes the connections of the kicked player's IP only (and bans that IP for 10 minutes, everyone on it), so one kick does not reach the same account on another IP. A connection on an IP not kicked keeps the account as above. Kicked players come back as guests, since the stored session is gone.
3. A session can't be made without a GitHub login, so they should check their GitHub account's security too.

## 7. A vulnerability report

**You notice:** a [private vulnerability report](https://github.com/YudiG12/lofi-lobby/security/advisories/new).

1. Reply within a few days. Reproduce it on a local copy (`npm run dev:server`), never on the live game with real players.
2. Fix it in a private fork of the advisory, with a test that fails before the fix.
3. Deploy, then publish the advisory and credit the reporter if they want it.

## 8. Someone asks for their data to be deleted

LGPD art. 18, GDPR art. 17.

1. With an account: **delete my account** on their profile erases it ([ADR 049](adr/049-delete-your-account.md)). Logging in with GitHub is what proves it is theirs, so point them there rather than deleting on request.
2. Notes without an account carry only the name they typed: the admin deletes them.
3. **Act at once, and answer at once.** Deleting from the profile is immediate. If it can't be done right away (they can't log in, or something fails), reply straight away saying so and why, and what happens next: don't wait until it is done to answer (ANPD's guidance on art. 18). The 15 days in the LGPD (art. 19) are for a full confirmation or a full statement of the data held, when they ask for one.

## After an incident

A short note in a private place (or a security advisory): what happened, when it was noticed and fixed, what it touched, and what changes so it doesn't happen again: a test, a detection, a line in the [threat model](threat-model.md).
