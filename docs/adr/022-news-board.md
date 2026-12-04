# ADR 022: The Lobby Gazette: a newsstand with merged pull requests and the top contributors

|              |                 |
| ------------ | --------------- |
| **Status**   | Accepted        |
| **Date**     | 2026-11-30      |
| **Deciders** | Yudi Ganeko     |

## Context

The game changes almost every day, and every change is a pull request someone made. Players had no way to see what is new or who made it.

## Decision

- **A place in the town, not a menu button.** A newsstand stands by the pond (`createNewsstand` in `src/news.js`); **E** in front of it opens the paper and **E**, Esc or a click outside puts it down. A gold marker turns over the stand while there is something you haven't read (`news-seen` in `localStorage`). The stand has a lantern lit with the town's lamps.
- **A newspaper, with a look of its own.** `#news` is a sheet of newsprint on a stack of copies (the message wall is cork and paper notes; this is ink on cream with one red): a masthead, the newest pull request as the front-page story, the rest in two columns read across.
- **A banner per story.** The first image of a pull request's description is its banner (`prBanner` in `worker/news.js`), only when it was uploaded to GitHub (`github.com/user-attachments/assets/…`, `user-images.githubusercontent.com`); any other address is dropped by the room, and the browser checks the host again. No banner, no picture.
- **Two pages.** The **front page**: one story per merged pull request with its title, a link to it, its banner and its author's avatar and name. **Top contributors**: the 20 authors with the most merged pull requests (`topContributors`), each with the contributor badge the game shows over their name (the ball of their tier and the count) and the list of their pull requests (the newest 30). A name or avatar opens the author's **profile in the game** when they have an account (the room looks the login up in D1 and adds `account`); without one, their GitHub profile.
- **A banner is required.** A pull request without one fails the "PR banner" check (`.github/workflows/pr-banner.yml`, `scripts/check-pr-banner.mjs`, the same `prBanner` the room uses). It runs on `pull_request_target` with main's script, never the pull request's code, and again when the description is edited. The pull request template asks for it.
- **The pull requests come from the read we already do.** The room reads the repository's closed pull requests for the contributor counts (`readContributors` in `worker/index.js`). The same pages now also give the news: the merged ones, newest first, the last 40 (`mergedPulls` in `worker/news.js`), kept in the room's storage (`news-prs`). Titles lose their conventional-commit prefix (`feat(ui): `).
- **Fresh without hammering GitHub.** `GET /api/news` answers at once from storage and, when the list is older than 10 minutes (or from another deploy), reads GitHub again in the background, at most once per 10 minutes (the same retry gate as the counts). When the newest merged pull request changes, the room sends `{ t: "news" }` and open boards read again.
- **Right away, when set up.** With the optional Worker secret `GITHUB_WEBHOOK_SECRET` and a repository webhook for pull requests to `/api/github`, a merge is read at once. The body is accepted only with GitHub's `X-Hub-Signature-256` HMAC (checked by `crypto.subtle.verify`, constant time); without the secret the route answers 404.
- **Bundles don't count.** A pull request from a branch `integration/…` of the repository itself brings others in together: it is left out of the paper, the ranking and the badge counts (`isBundle` in `worker/news.js`), and the ones inside it count for their own authors.

## Alternatives considered

| Alternative | Why not |
| --- | --- |
| A webhook only | Needs setup on GitHub; a missed delivery would leave the board behind. Polling is the base, the webhook only makes it faster. |
| A `CHANGELOG.md` read by the client | Written by hand, in English prose, and not who made each change. |

## Consequences

- Every merged pull request shows up without anyone writing it: the title is what players read, so titles should be written for them.
- Avatars load from `github.com/<login>.png` in the player's browser (no referrer).
- An author's account is linked to their GitHub login for everyone. Elsewhere the game shows only the number and keeps the login to its owner (unless they tick GitHub on their profile); for contributors the board makes that link public, on purpose, so the people who build the game are found in it.
- Pull requests opened before the check have no banner: their authors add one, or the check stays red until they do.

## Addendum: the "Coming soon" page (proposed, 2026-12-03)

Players had no way to say what they want next among the pull requests still open.

- **A third page of the paper** lists the repository's open pull requests, drafts and bundles (`isBundle`) left out. They come from the same read as the merged ones (`readContributors`, the open list instead of the closed one), on the same cycle (`NEWS_FRESH_MS`).
- **Readers stamp what they want.** A red "QUERO!" stamp, in the paper's one red, is the only vote: one per account per pull request, taken back with another click, never on your own pull request (the room knows the author's login). Guests read but do not stamp. Others see only the count, never who stamped.
- **No downvote in the game.** "Write to the editor" opens the pull request on GitHub: a complaint is public and signed there, and the game keeps nothing of it. A count below zero would land on someone who is in the same town.
- **The layout is the ranking.** Most stamps first; on a tie, the pull request opened last. #1 is the headline; #2 to #11 are cards with their banner, two per row (one per row on a phone); the rest are one plain line each, all in one scroll. The order is worked out when the paper opens; while it is open only the counts change, so nothing moves under the reader.
- **"HOT NEWS"** marks a pull request among the five opened most recently, while it is less than four hours old: worked out from GitHub's `created_at`, nothing stored. It sits wherever the pull request ranks.
- **Stamps live in D1** (`pr_stamps (n, pr)`, made by the Worker on first use like the other tables). When a pull request closes, merged or not, its stamps are deleted, so the table does not grow. That happens only after a complete read of the open list (every page, no error), so a failed or partial read never wipes stamps of pull requests still open; the webhook, when set up, deletes them at once. A reopened pull request starts from zero.
- **Sections, on both pages.** The conventional-commit prefix a title loses becomes a small section label over the headline, in words a player reads (`prSection`): `feat` is **new**, `fix` **repairs**, `perf` **faster**, and `ci`, `docs`, `chore`, `refactor`, `test`, `sec` (and the like) **behind the scenes**. A title without a prefix, or with another one, has no section.
- **The stamps are a signal, not a vote on what enters the game**: that call stays the owner's ([VISION](../VISION.md)).
