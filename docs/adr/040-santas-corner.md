# ADR 040: Santa's corner, a minute beside him for a photo

|              |                 |
| ------------ | --------------- |
| **Status**   | Proposed        |
| **Date**     | 2026-12-01      |
| **Deciders** | Yudi Ganeko     |

## Context

At Christmas the town dresses up ([ADR 011](011-christmas-carousel.md)), but there was nothing to do with it together, and nothing to keep. The idea: Santa in the town, a place to sit beside him, and a moment worth a screenshot that says you were there that Christmas. A seat everyone wants needs turns.

## Decision

- **Where** (`src/santa-layout.js`, pure): at the bottom of the town, on the grass past the sand walk behind the roller coaster, with the fair behind. The camera looks north from the south, and the only thing between it and the corner is the row of pines that closes the town's bottom ([ADR 023](023-pond-in-the-middle-and-fair-terrace.md)): the five of that row in front of the corner (`pineHidesSanta`) step aside while it is out, and come back with the rest of the decorations. They are drawn on their own, not merged with the town (`ownDraw`, five draw calls). (The top of the town was tried first: the houses' roofs hid the seat from the camera.)
- **What** (`src/santa.js`): Santa a pixel-art billboard drawn in code like the trainers (5 units per 32 px, the trainers' feet depth and tilt), in a red armchair; his sleigh with a sack and presents, presents about, a little tree with a star, two candy canes, a rug. Boxes and cones with vertex colours, one mesh, and unlit bulbs on the tree and the sleigh: 1,008 triangles, 3 draw calls. A lamp post stands beside it (no shadow, soft) so the photo is lit at night.
- **Only at Christmas**: shown with the decorations (`whenChristmas`), its pieces solid only then. With the decorations off, the seat isn't offered and someone sitting there stands up.
- **The seat** is a big present beside the chair, seat **39** (`SANTA_SEAT`, after the tic-tac-toe chairs). **A minute at most** (`SANTA_MS`): the town stands you up then. The room keeps when you sat (`santaAt`, never sent to anyone) and frees the seat 5 s later if a tab didn't (asleep, or not playing by the rules), when someone asks for it or on its minute alarm: it tells the town, the sitter too (`seat` with `freed`). **One turn per IP**: when a turn ends (standing up, being freed, or leaving the room) the IP rests `SANTA_REST_MS` (60 s) before it may sit there again, and is told how long is left. Without it, standing up and sitting straight back down, or reconnecting, started a new minute every time, and one player could keep the seat for good. People sharing an IP share the rest, as they share bans.
- **The photo** (`src/santa-photo.js`, `src/santa.css`): while you sit there the interface steps aside (the names over the trainers stay), the camera comes closer (`SANTA_ZOOM`, your own zoom untouched), and a frame comes in: a candy-cane border, garlands with lights, "Christmas 2026 — at the Lofi Lobby, with Santa", your name and the date, and the seconds left. **Save photo** draws the scene once more and paints the same frame and words over it into a PNG (`lofi-lobby-christmas-2026.png`). It is all made in the browser: nothing is uploaded, the file has no metadata (no place, no device), its name is fixed (never built from what a player typed), the name in it loses control, invisible and direction-changing characters (`photoName`), it is a Blob freed once handed over (not a data URL), one at a time, and if the canvas can't be read (a picture from another site drawn in the scene would block it) the button says to take a screenshot instead. On a phone the time, the name and the button stack at the bottom.
- The year is the Christmas's (`santaYear`): December's, and the same into January.

## Alternatives considered

| Alternative | Why not |
| --- | --- |
| A queue for the seat | More state in the room and on screen; a minute and a free seat already gives turns. |
| Only the town's timer | A tab asleep in the background would keep the seat; the room has to free it. |
| An image file for Santa | New art to review and credit ([ADR 005](005-version-and-deploy-game-assets.md)); drawn in code like the capybara and the owl. |
| A screenshot of the page (HTML included) | Browsers can't capture the page; the scene's canvas plus a painted frame is the same picture. |

## Consequences

- Someone sitting beside Santa shows, to players with the decorations off, sitting on nothing (the seat is the room's, the decorations each player's).
- The server's seats now go up to 39 (`MAX_SEATS`).
