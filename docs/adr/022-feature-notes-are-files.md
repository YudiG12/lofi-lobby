# ADR 022: Feature notes are files in the repository

| | |
|---|---|
| **Status** | Proposed |
| **Date** | 2026-11-30 |
| **Deciders** | Yudi Ganeko |

## Context

What is new in the game is told in `CHANGELOG.md`, which players don't read. The message wall is where
the town already reads things, so it gets a **features** tab, pinned by the game's owner only, and the
board outside may hint that there is something new. The lobby is for relaxing: the hint must be easy to
ignore, look like part of the town, and go away once seen.

## Decision

**Each note is a Markdown file in `features/`, part of the build.**

- **Who pins one** is whoever merges to `main`. There is no route, password or screen to write with, so
  there is nothing to break into: the server doesn't know features exist.
- **A file** has its fields between two `---` lines (`date` and `by`, and optionally `alert` and
  `color`), a `#` title and a plain text ([`features/README.md`](../../features/README.md)), shown with
  `textContent`. `npm test` (and so CI) reads every file and says what is wrong; in the game, a file that
  can't be read is skipped.
- **Who made it** (`by`) is asked for: the credit is of whoever made the feature, not of whoever pinned
  the note. A name, or a GitHub login, whose link is built from a login that passed the check.
- **The alert** is chosen in the file: none, or 1 to 168 hours counted from `date`, on the room's clock.
  Counting from the date, not from the deploy, keeps a later deploy from starting it again.
- **The hint**: one more paper on the cork, with a star and a gold pin, whose corner a puff of wind lifts
  for 1.6 s every 6 s; and a gold dot on the "read the wall" note and on the tab. No sound, no toast, no
  light. It stays still with ambient animations off or `prefers-reduced-motion`. It casts no shadow, so
  the lamps don't redraw theirs, and nothing is drawn when there is no hint.
- **Seen** is opening the tab: the wall always opens on the notes, and reading those is not seeing it.
  The browser keeps file + date of each alert seen, so fixing a text hints nobody again and changing the
  date does.

## Alternatives considered

| Alternative | Why not |
|---|---|
| **Written in the game by the admin**, kept in the room's storage | A route to write with has to be guarded: the admin password can be shared, and a session can be stolen. A file needs neither, and its review is the pull request. |
| **Read from `CHANGELOG.md`** | Written for contributors, long, and with no place for the alert. |
| **Read from GitHub when the game opens** | One more service the game waits for and its limits; a push would change the live game without a deploy. |
| **A toast or a message in the chat** | Interrupts people who are working or resting. |

## Consequences

- A note goes up, changes or ends its alert with a deploy (open tabs already reload themselves on one).
- `date` is to be checked when merging: a note that waited in a pull request longer than its `alert`
  hints at nothing.
- The notes are in the JavaScript everyone loads: at most 2 KB each, and old ones can be deleted.
