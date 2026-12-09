# ADR 032: Focus of the week: the time a line stays on the water, counted by the room

|              |                 |
| ------------ | --------------- |
| **Status**   | Proposed        |
| **Date**     | 2026-12-09      |
| **Deciders** | Yudi Ganeko     |

## Context

People leave the game open while they study or work, and fishing is the game's focus timer: cast, choose the minutes, pull the fish in when it bites. Nothing of that focus is kept. It stays in each browser, so nobody sees how much the town focused, and the effort of the week leaves no trace on a profile.

The timer is the browser's. The room only hears that a line went out and that a fish was pulled in, and the code says it can't tell a real catch from a made-up one. A number of minutes sent by the browser could not be trusted.

## Decision

- **The room counts what it saw.** When a fish is pulled in, the time the room saw the line out on the water counts for the account, never the minutes the browser chose. It is the same check the whale already makes: a line out for at least the shortest focus, with the bobber on the scene's water and near its player. Then it is cut to the longest focus the box allows (180 minutes and the minute to pull it in). Pulling early, or casting for 180 minutes and waiting 10, counts only the time that really passed.
- **Accounts only.** The time goes to the account of the connection, set from the login session, like the mail (ADR 029), and only when the line went out on that same account: a line cast as a guest, or before logging in as someone else, counts for nobody. A guest's fishing is as before.
- **Each minute counts once.** Each account keeps the spans already counted that a later line could still overlap (`focus_marks`, at most the longest focus back), so two browsers of one account fishing at once count the overlap once, and a short line pulled first doesn't take away the rest of a long one. The credit runs on a queue of its own in the room, since the spans are read and written back, and a failed write is tried again a few times (a batch writes all or nothing, so it never counts twice).
- **A week starts on Monday at 00:00 UTC.** A line out across that midnight counts each part in its own week (`splitByWeek` in `src/focus-rules.js`).
- **Kept in D1** (`worker/focus.js`, the accounts' database), in a table made by the Worker on first use: `focus_weeks` (account, week, ms, when it last grew). Nothing per frame: one small batch per fish pulled in.
- **In the paper, as a third page.** The Lobby Gazette already ranks the top contributors. *Focus of the week* is a page beside it: the town's hours this week and from how many trainers, the ten who focused the longest, last week's first place, and your own row marked. It opens with **O**, or the medal button in the commands card, from any scene. A name opens that trainer's profile. A GitHub login shows only when its owner shows it on their profile (ADR 019). `GET /api/focus`, read when the page opens.
- **A medal for first place.** When a week is over (once the longest line out across its end has been pulled in, up to 181 minutes into Monday, and the board and the medals are read only after the catches already in are counted, so the winner can't change after it is shown), whoever focused the most has the *Focus of the week* medal on their profile, which says in how many weeks. A tie goes to whoever got there first. It is worked out from `focus_weeks` when a profile opens (a window over the finished weeks), so no job has to run when the week turns.

## Alternatives considered

| Alternative | Why not |
| --- | --- |
| The browser sends the minutes it focused | Anyone could send 180 minutes from the console. |
| A panel of its own | The paper already has a ranking page, and a new panel is more of the screen taken. |
| **Esc** opens the ranking | Esc closes the chat, the boxes, the profile and the paper, and the browser uses it to leave full screen. |
| A job that writes the champion when the week turns | The finished weeks are already in `focus_weeks`; the medal follows from them with no schedule to keep. |
| The ranking or the medal over the trainer's head | The vision keeps titles off the trainers: it is on the profile, for whoever opens it. |

## Consequences

- Focus by the water becomes something the town shares: the week's hours, and a first place people can see.
- A line left out still counts while its player sits there: the game can't tell a focused player from an idle one, as with any timer.
- A dropped connection loses the time before it: the room only counts what one connection saw, from when the line went out on it.
- One more D1 table, a few rows per account per week, and one batch per catch. `GET /api/focus` has a budget per IP, like the wall's reads.
- For up to three hours on Monday the paper shows no last week's first place and the medal waits: the week before can still grow.
- A write that still fails after its tries is lost, and so is one waiting when the room goes to sleep: the queue lives in memory, as the whale's does.
