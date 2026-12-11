# ADR 031: The room checks how far a player moves

| | |
|---|---|
| **Status** | Proposed |
| **Date** | 2026-12-10 |
| **Deciders** | Contributors |

## Context

The room took every position on the tab's word: it only clamped coordinates to ±500 and took players out of the town's pond. A player could stand anywhere free on the map by editing the `position` key in `localStorage` and reloading (the tab sends that spot in its `hello`), or by sending `{ t: "pos", x, z }` straight over the WebSocket. Anything done in the browser (hiding or signing the saved spot) doesn't help: the player controls the browser.

## Decision

The checks are a pure, tested module, [`src/movement.js`](../../src/movement.js), used by [`worker/index.js`](../../worker/index.js).

- **`pos`: one small step, within a distance budget.** One position may be at most `MAX_STEP` = 3 units from the last: the tab sends one every 66 ms at most and counts a frame as 0.1 s at most, so a real step is ~1.8 units at most, also when a slow network holds positions back and delivers them together. On top of that, each player has a budget that refills at `MAX_SPEED` = 16 units/s, up to `MOVE_BUDGET` = 24 units, and each accepted move spends its length. Running is 13.5 units/s (`SPEED` × 1.5 in `src/main.js`), so a player who runs never runs it down; held-back positions fit if they cover up to ~1.8 s of running; standing still saves up nothing past the cap. The step limit is what stops a jump made by hand now and then: without it, a far `pos` every 2 s averages less than running speed and the budget alone would take it. A move past either limit is not kept or relayed, and the tab gets `goto` with its last accepted spot (positions it had already sent are dropped quietly for `GOTO_QUIET_MS` = 1.5 s, so one refusal sends one `goto`).
- **Always allowed:** the scene's spawn (the respawn button). The room's own moves (`toSpawn`: the pond, the admin's `spawn`) start the next check from where it put the player. Sitting down or standing up allows one step of `SEAT_STEP` = 8 units (a bench, a chair, a sofa); standing up from a ride (getting off can land up to ~25 units from where you got on) allows one step of `STAND_REACH` = 30 and tops the budget up to that, at most once every 10 s. A position in the town's pond goes on to the pond rule as before, which puts the player at the spawn anyway, so old builds still get their one reload and nothing loops.
- **`hello`: only a spot the player could be at.** The scene's spawn, the arrival of a portal or door into that scene (`src/scenes.js`, and the lake cabin's door), or near where the room last saw that browser (its player key) in that scene: within 20 units plus 16 units/s for up to 3 s since. Anywhere else, the room puts them at the spawn (`toSpawn`) before anyone sees them.
- **Where the room last saw a browser** is a still-open socket of the same key (a connection that dropped and isn't noticed yet), or a `place:<key>` record in the room's storage, written when the player leaves and every 3 s at most while they move (a deploy drops sockets without a close). The daily cron removes records older than 30 days.

## Alternatives considered

| Alternative | Why not |
|---|---|
| Hide or sign the saved spot in the browser | The player controls the browser and its keys. |
| Only a budget, no limit per message | A far `pos` every few seconds averages less than running speed and fits the budget: a script jumped round the town in a loop that way. |
| A fixed speed check per message (distance / time between two messages) | Positions held back by the network arrive milliseconds apart and look like teleports: players on a bad connection would be pulled back all the time. |
| Remember the last spot only in the object's memory | The object sleeps between messages (hibernation) and forgets it; a reload would always land at the spawn. |
| Write the spot on every move | A storage write per step of every player, for a spot needed only when someone comes back. |
| Check the seats' and rides' positions on the server | Bench spots are placed by the client as the town loads; the rides' exits depend on free ground. A budget on standing up covers them all. |
