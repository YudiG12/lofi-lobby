# ADR 023: The pond in the middle of the town, and the fair on a terrace below it

|              |                 |
| ------------ | --------------- |
| **Status**   | Accepted        |
| **Date**     | 2026-11-30      |
| **Deciders** | Yudi Ganeko     |

## Context

The town model's pond was a small rectangle. The roller coaster ran over it ([ADR 013](013-roller-coaster-in-cycles.md)), the carousel and the Ferris wheel stood against it ([ADR 011](011-christmas-carousel.md), [ADR 012](012-ferris-wheel-and-fair-lamps.md)), and the map ended just below. The calm spot of a lofi town was filled by the noisiest thing in it.

## Decision

- **The pond is cut into the model's own ground grid.** The town's ground is square tiles (100/39 units). `src/town-pond.js` is the plan: a tile is water when its centre falls in the old rectangle (so its top edge, facing the benches on the road, stays) or in one of four ellipses; a small island in it keeps its grass and gets a pine. As the town loads, `reshapeTown` (`src/main.js`) removes the old pond (water, rim, sunken tiles) and the tiles under the new one, and builds a bed, the water (the same `waterMaterial`: ripples, reflections, ice at Christmas), earth banks and a rim of stones.
- **The town goes on south.** New tiles, pines and flowers are copies of the model's own parts, moved in the world, so they look the same and join `townMeshes`: ground height, collision, rain and snow, the ray columns and the merged draw calls work on them unchanged. The pine rows on the sides go on down, a row closes the bottom (the town now ends at z ≈ 98), with small pines outside the side ways and the model's flowers along the shore.
- **The fair moves to a terrace below the pond**, framed by a sand walk: carousel on the west (−17, 77), Ferris wheel on the east (17.5, 77), the roller coaster's whole track and station 39 units south (`FAIR_Z`), between them. Its cycle, seats and the server's rules don't change.
- **The pond's shape is its tiles.** Walking, lamp and table placement, fireflies, fishing (the closest water, and the bobber no further than the water goes), skipping stones and the jumping fish (from tiles with water all around) ask the plan instead of the pond's box. The code-built village (the fallback when the model doesn't load) keeps its rectangle.
- **Room to walk.** The town is busy, so the pond never closes the way: a sand way 5 units wide runs down each side of it from the road to the fair, with at least 5 units of dry ground between the water and the pines all the way (a test checks it), and no pine or bench stands on it.
- A sign with the fair's name stands on the grass at the side of the way in (`src/fair-sign.js`), a board on two candy-cane posts, not an arch over the way.
- Two more benches look at the water from the pond's sides (seats 10..13, within the bench range). The Christmas tree is now the island's pine.

## Alternatives considered

| Alternative | Why not |
| --- | --- |
| A smooth, round shore | The town is built of square tiles; a curved edge cut through them would show the tiles' straight sides. The stepped shore with stones matches the model. |
| New art for the south (a new FBX) | More to review and ship; copies of the model's parts look the same and need no new assets. |
| Keep the coaster along the pond | It would hide the water from the camera, which looks down from the south. |

## Consequences

- The pond is about three times the old one and nothing crosses it.
- The Lago still builds its wild shore from the model's old pond rim: the piece is kept when the town's pond is rebuilt (`oldPondRim`).
- Positions saved before this on the old fair's ground are still valid ground (grass now).
- A new object near the pond should ask `inPond` / `pondDistance`, not the pond's box.
