# ADR 052: Study tables at the café, one focus timer per table

| | |
|---|---|
| **Status** | Proposed |
| **Date** | 2026-12-03 |
| **Deciders** | SamuelRomani |

## Context

People leave the game open while they study or work, and the café ([ADR 028](028-cafe-behind-a-door.md))
was made for that: tables for two, a laptop that opens at each seat. But two people at a table do
nothing together: each one is alone with their laptop. The fishing timer is a focus timer, but it is
yours alone and only by the water.

[VISION](../VISION.md) asks for things people do side by side, that are calm and that someone who
does not care can ignore. Studying side by side and talking in the break is exactly that.

## Decision

- **A table shares one focus timer.** Either of the two sitting at a table picks 15, 25 or 50 minutes
  (the fishing timer's choices) on a small card that shows only while you sit at a café table. Both
  get the same cycle; whoever sits down later joins the time already running. When the focus is up,
  the table gets a 5-minute break, "a good moment to talk", and then the cycle is over.
- **The room keeps the cycle on each sitter** (`study: { at, min }`, the room's clock), like a
  fishing line: it is in the player's public fields, so whoever comes into the café sees it, and it
  lives on the connection (no storage, it outlives the room's sleep). The phase is worked out from
  the clock on every screen (`studyPhase` in `src/study.js`), so ticking sends nothing.
- **The room checks everything**: `{ t: "study", min, table }` is taken only from someone sitting at
  that café table (a card sent for one table while the room still has them at another does nothing),
  the minutes must be one of the three (anything else stops it), and it applies to the two people at
  that table, never another. Sitting down at a table copies the table mate's running cycle; the same
  table again (the same seat asked twice, or the other chair) keeps it; getting up or changing tables
  clears it.
- **Calm, no alerts.** The table's hanging lamp warms and lays a soft pool of light on the table
  while it focuses, and turns a pale green in the break: anyone in the café sees which tables are
  studying. No sound and no pop-up; the tab's title counts down (`📖 18:42`, then `☕ break`), like the
  fishing timer's.

## Alternatives considered

| Alternative | Why not |
|---|---|
| **A timer per person, shown to the table** | Two timers at one table never line up, so the break is never together, and the break together is the point. |
| **The cycle in the room's storage, per table** | A table's cycle only matters while someone sits there; on the sitters it goes away with them, with no clean-up. |
| **Joining tables for groups** | Tables seat two; a group would need a new layout. Pairs first; groups if people ask. |
| **A chime when the focus is up** | VISION: no sudden sounds. The title and the lamp are enough, and the fishing timer already has a sound for whoever wants one. |
| **A real light per lamp** | Eight more point lights in a small room cost frames on phones; a coloured bulb and a see-through disc cost nothing. |

## Consequences

- One new message each way (`study`) and one more public field per player; nothing kept between visits.
- A modified client can only start or stop the timer of the table it sits at, which is what the
  card does anyway.
- Groups, longer breaks or repeating cycles can be added to `src/study.js` without touching the room's checks.
