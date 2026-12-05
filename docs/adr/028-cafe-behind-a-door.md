# ADR 028: A café behind a door, with a laptop at every seat

| | |
|---|---|
| **Status** | Proposed |
| **Date** | 2026-11-30 |
| **Deciders** | gelane-dev |

## Context

People leave the game open while they study or work. A place made for that — sitting at a table
with a computer, among others doing the same — fits the game better than another ride. It should be
a real place in the town, on its left side by the carousel, and it should feel like going *into* a
building: the town has houses but no insides.

The town model is one FBX file whose meshes are baked together by material (`mergeTown`), so a house
cannot be repainted on its own without new art.

## Decision

- **A third scene, `cafe`** (`src/scenes.js`), served like the lake by the same Durable Object
  ([ADR 016](016-scenes-share-one-durable-object.md)): its own players, chat and 16 seats.
- **A door is a portal you open.** A portal can carry `door: { x, z }`. Walking into its box does
  nothing; standing in it shows a prompt (**E**, or a tap on it) and going through swings the door
  open and travels. `portalAt` keeps returning only walk-in portals, `doorAt` the doors. Both doors
  are on the client only: the server still just sees a scene change.
- **The small house on the left becomes the café by dressing its front in code** (`dressCafeFront`):
  a striped awning with string lights, a glass door over the model's own, the name board, a lit
  window, a chalkboard and plants. The house model is not touched.
- **The inside is a dollhouse room** (`src/cafe-layout.js`, `src/cafe.js`): tall back and side
  walls, a low front wall so the camera sees in, a counter, a bookshelf, and eight tables for two in
  two rows. Every seat faces the room: someone with their back to the camera would hide their laptop.
- **The laptops are drawn from the seats.** Each seat has a laptop on the table, hidden; it opens
  while the seat is taken (yours or anyone's) and closes when it is free. Seats already go through
  the server, so the laptops need no message, no storage and nothing new to check.
- **A barista behind the counter** (`src/barista.js`): the town's female trainer, so she looks like
  everyone else, in a café uniform: her sheet's walk frames recoloured as it loads (beanie to a green
  cap, red coat to a green apron, boots to brown shoes), the way caps are recoloured. A 16 s routine
  (brew with steam, carry the cup, set it down, walk back) timed from each screen's own clock. She is
  decoration, not a player: nothing about her goes through the server. A barista drawn in code stands
  in if the sheet fails to load.
- **Lighting for flat sprites.** Trainers are cards facing the camera, so a lamp behind one leaves it
  dark: the café's lights hang toward the front, with a warm hemisphere fill. No rain falls indoors.

## Alternatives considered

| Alternative | Why not |
|---|---|
| **Tables out in the open, by the carousel** | No inside to go into, and the space between the carousel and the pines is narrow. |
| **Walk-in portal on the door** | You would enter the café every time you passed close to the wall or the message board beside it. |
| **A "laptop" message per player** | The held laptop (`Q`) exists, but a table laptop only means "this seat is taken", which the room already knows. |
| **Tables for four** | Half the sitters had their backs to the camera, and their laptops were hidden behind them. |
| **Retexturing the house** | It is baked with the other houses into shared meshes (`mergeTown`); it would need new art or a model change. |

## Consequences

- A scene costs the server a seat count (`SCENE_SEATS.cafe = 16` in `worker/index.js`).
- Seat ids stay under 16: in the town 16 and up are the rides, and the client still checks ride
  seats by number.
- A new door elsewhere is a portal with `door` and a mesh with `open(amount)`.
