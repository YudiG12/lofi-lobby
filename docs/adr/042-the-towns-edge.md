# ADR 042: The town's edge is a line of fences, rocks and trees, and where to walk is a rectangle

|              |                 |
| ------------ | --------------- |
| **Status**   | Proposed        |
| **Date**     | 2026-12-01      |
| **Deciders** | Yudi Ganeko     |

## Context

The town model ends in a square of pines, two rows deep along most of its sides and its top (the inner row stopped where the pond's side ways begin), and the town's south was closed with copies of them ([ADR 023](023-pond-in-the-middle-and-fair-terrace.md)). Those pines were also the wall: a trainer can't climb more than `MAX_STEP`, and a pine is 11 units tall. With the land around the town ([ADR 041](041-land-around-the-town.md)) the square read as a hedge around a garden more than as the edge of a village.

## Decision

- **Where anyone can walk is a rectangle**, `WALK` in `src/town-pond.js` (x −31..31, z −44.6..94.4), plus the dirt path at the top to the Lago's portal (`NORTH_GATE`). `isFree` and the cats' grid ask `walkable(x, z)`; it is pure, so the tests read the same rule. It is a little wider than the pines left room for (the inner rows are gone).
- **The model's pines all come out** of the town as it loads, and the side and bottom rows are no longer copied. The pond's groves and the island's pine stay.
- **The edge is one line, 1.2 units outside `WALK`**, of what a village's edge has, by turns (`src/town-edge-layout.js`, seeded, so everyone sees the same): stretches of a wooden fence (1 to 4 lengths, the atlas's bark posts and plank rails), rocks of all sizes, pines and round trees (the Lago's, now in `src/nature-kit.js`), with a bush, a rock or a round tree out on the grass toward the forest now and then. The line has no gap wider than ~4 units, so `WALK`'s rule is always shown by something; it opens only where the path goes to the Lago.
- **Two ways out stay open**: the dirt path up to the Lago at the top (`NORTH_GATE`, with its lanterns and its sign) and the road to the farm on the west (`WEST_GATE`, z 13.5..22.5, its portal in `src/scenes.js`): the line is broken there, so nothing stands across either.
- **To the south**, the camera's side, only low things (fence, rocks, bushes): a tree there would hide whoever walks along the bottom of the fair.
- **Cheap to draw**: it is cut in squares 50 units wide, each one mesh per material (3 at most), so the camera and the sun's shadow skip the squares they can't see. Per frame it costs about what the pines did (~60,400 triangles at the spawn instead of ~62,500; the sun's shadow ~38,900 instead of ~39,700).
- Like the land around the town, it is only seen: it lives in `lobbyRoot`, never in `townMeshes`.

## Alternatives considered

| Alternative | Why not |
| --- | --- |
| Keep one row of pines as the wall | Still a hedge, and a row of 11-unit trees along the camera's side hides the fair. |
| Make the fence, rocks and trees solid (their boxes in `solidBoxes`) | Every gap between them would need closing too, and a stray rock would decide where the town ends; one rectangle is simpler to read and to test. |
| A fence all the way round | A square again, of a different material. |

## Consequences

- A saved spot outside `WALK` (where nothing stood before but the pines' outer edge) is not open any more: `checkSavedPosition` moves it as it does any spot that stopped fitting.
- Something new by the edge must stay inside `WALK`, or put an opening in the edge (`edgeLayout(openings)`).
