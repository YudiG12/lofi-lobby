# Feature notes

Each `.md` file in this folder is a note on the **features** tab of the message wall. There is nothing to log in to: whoever merges to `main` decides what is pinned, and it goes up with the next deploy.

To pin one, add a file (the name is up to you; a date first keeps them in order):

```md
---
date: 2026-11-30 20:00 -03:00
alert: 48
color: green
by: @felipe-kommit
---
# Rock, paper, scissors

Click the name of someone close to you and press ✊ on their profile.

Pick with 1, 2 or 3. Only the two of you see the match.
```

| Field | |
|---|---|
| `date` | When it was released: the newest is shown first. The time is optional without an alert; without an offset (`-03:00`) it is UTC |
| `alert` | For how many hours, **counted from `date`**, the board outside hints that there is something new (1 to 168). Leave it out, or 0, for no hint. Each player stops being hinted when they open the tab |
| `color` | Optional: `cream`, `yellow`, `pink`, `blue`, `green` or `lilac` |
| `by` | Who made it: a GitHub login with an `@` (it links to their page), or just a name. Several, separated by commas: `by: @octocat, Ana` (up to 6) |

- Title: one line, up to 60 characters. Text: plain text, up to 2,000 characters (no links or formatting; lines starting with `- ` stay on their own line).
- Check `date` when merging: an alert whose hours have already passed shows nothing.
- To end an alert early, set `alert: 0`. To alert again, change `date`. Fixing the text alerts nobody again.
- To take a note off the wall, delete its file.
- `npm test` says what is wrong with a file. One that can't be read is skipped; the game goes on without it.
