# ADR 029: The town's mail: private letters between accounts, kept in D1

|              |                 |
| ------------ | --------------- |
| **Status**   | Proposed        |
| **Date**     | 2026-12-01      |
| **Deciders** | Yudi Ganeko     |

## Context

Players asked for a way to leave someone a note that waits for them, like a letter in the mailbox in front of a house. The private chat (ADR 014) is live, short and kept only as the last 50 messages of a pair; the wall (the message board) is public. A letter is neither: private, longer, kept until its reader deletes it, and readable when its writer is long gone.

## Decision

- **A mailbox in front of the houses opens your own box.** The town model already has mailboxes (`Mesh_Mailbox1`, `Mesh_Mailbox2`; the built-in village has its own). **E** by any of them opens *your* mail, whichever you use. A red flag rises on the mailboxes, in your browser only, while a letter waits, and an envelope with the count shows by the friends button.
- **Accounts only, and the account decides, never the name.** Writing and reading need a GitHub login. A letter is addressed to an **account number**, and the room answers each request with the account of the connection, which it set from the login session. A trainer who renames themselves to someone else's name is still their own account and opens only their own box. Asking for a letter that is not yours gets "letter not found", so nobody learns it exists (`sideOf` in `src/mail-rules.js`).
- **Kept in D1** (`worker/mail.js`, the same database as the accounts, so every room and scene sees the same box). Two tables, made by the Worker on first use: `letters` (from, to, time, paper, text, the letter it answers, when it was opened, and whether each side deleted it) and `mail_blocks`.
- **New, then opened, and kept.** A letter is *new* until its recipient opens it, then *opened*, with the time. Opening never deletes. The recipient deletes it when they choose; the sender can clear it from their "sent" letters, which leaves the recipient's copy alone. When both did, the text is erased at once, and the row (who wrote to whom, when) goes a day later, so deleting letters does not reset the sending limits.
- **Who you write to:** trainers online now, your friends, or anyone found by name or `#number`. Someone offline gets the letter when they next come in logged in: the room tells every connection with an account how many letters wait.
- **Reply** from an opened letter: the page opens addressed to the writer, with their letter quoted under it; the room only accepts a reply to a letter that was written to you.
- **Six papers** (lined, parchment, picnic, starry night, flowers, christmas), drawn in CSS: the id travels with the letter and an unknown id becomes the first one.
- **Animations to make it a small event.** Sending folds the page into an envelope that a wax seal closes and that flies off; opening shakes the envelope, breaks the seal and lets the letter rise among hearts and stars. With reduced motion they are a quick fade.
- **Limits in the room.** At most 800 characters and 24 lines, through the chat's word filter and with no links (a letter is a place where spam and phishing would go). 20 letters per account per day, one a minute to the same account, at most 200 letters in a box (the sender is told the box is full; nothing is thrown away to make room), and a block per sender. A letter is the only message the room accepts above 1 KB (up to 4 KB, for escaped accents and newlines), and sending has its own rate limit.

## Alternatives considered

| Alternative | Why not |
| --- | --- |
| Letters in the room's storage, like the private chat | A room's storage is one Durable Object's: a letter sent from one room would not reach a box read in another. |
| Addressed by name | Names are not unique and can be changed: renaming would open someone else's letters. |
| Guests can write too | A guest has no box to be answered at, and anyone could write from a fresh browser past every limit. |
| Delete on open | Players asked for letters they can read again. |

## Consequences

- The game keeps more private writing. It is shown only to its two accounts; the e-mail and login are still never sent to a browser.
- Each mail request is a few D1 queries; nothing per frame. The flags only need the count, sent at login and when it changes.
