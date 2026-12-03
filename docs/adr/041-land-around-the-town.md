# ADR 041: Land around the town, light enough for any computer

|              |                 |
| ------------ | --------------- |
| **Status**   | Proposed        |
| **Date**     | 2026-12-02      |
| **Deciders** | Yudi Ganeko     |

## Context

The town's ground ends a few units past its border pines. Past them was the scene's background, so the town looked like an island floating in the sky. #90 answered it with the town's own pieces: its grass tile repeated 45 units out at the town's height (3,774 tiles) and its pine in 4 rows on the town's pine grid to the north, east and west (286 instances), drawn instanced, casting no shadow. It works, but past those rows the sky is back, the land is flat, and model pines are the heaviest thing there is to draw: about 45,700 triangles a frame wherever you stand (measured with `renderer.info`, the sun's shadow included: 108,253 at the spawn with them, 62,510 with this land instead). Anything put out there is drawn every frame on every player's machine, and the game is meant to run on weak computers and phones.

This takes #90's place with the same idea (only the town's own pine and grass, only seen, nothing in front of the camera to the south) carried farther for less.

## Decision

- **The land is only seen.** `src/surroundings.js` builds it beside the town in `lobbyRoot`, not in the town model: it never joins `townMeshes`, so collision, ground height, the rays that look for the ground and the cats' grid don't know it is there. Where anyone can walk is unchanged.
- **A way out stays open.** The road to the farm leaves the town west (`reshapeTown`): the land keeps a level band without pines along it (`ways`, `wayOpen`), so the road seems to go on into the forest, and the hills come back on each side over 8 units.
- **A meadow, then hills.** Past the town's edge the land stays at the grass's height for 4.5 units (the border pines stand on it), then rises into hills from smooth value noise (`src/surroundings-layout.js`). To the south, the camera's side, the hills stay low and no pine stands within 14 units, so the land never hides the fair.
- **The land's grid is fine by the town and coarse far out.** Its lines are 2.6 units apart where it meets the town and up to ~20 units apart 108 units away, where the fog has swallowed it: ~3,200 triangles for all of it (a grid of the town's own tiles would be ~35,000). The town's plain grass tile is cut out of the atlas into its own repeating texture, one tile per town tile on the town's grid, so the seam doesn't show. The valleys are a little darker, so the hills read from the camera above.
- **The forest is pictures of the town's pine.** The camera never turns, so a pine out there always shows the same side. As the town loads, the model's pine is drawn once into a texture from exactly the camera's angle, in 4 turns, lit by a fixed sun; each tree is then a card of 2 triangles across the view, its foot on the drawn land (`surfaceAt`, not the hills' formula, so none stands on air where the grid is coarse). 655 pines: ~1,100 triangles and one draw call, instead of ~71,000 triangles as instances of the model.
- **The scene's light still falls on the pictures.** The cards' normals face up, so the day, the night, the lamps and the fog light them as they light the ground; the picture brings the pine's own shading. Its alpha keeps, besides the cutout, how much each pixel faces up (0.5..1), so the Christmas snow (`coverMaterial` with a mask, `src/christmas.js`) whitens the same parts of the pictures as of the real pines; the rain darkens them with the town.
- **Nothing out there casts a shadow**: no lamp reaches it, and the sun's shadow map would draw it all again every frame. A flat card would cast a wrong shadow anyway.

## Alternatives considered

| Alternative | Why not |
| --- | --- |
| Keep #90's rows (instanced model pines on flat grass) | about 45,700 triangles a frame wherever you stand (measured with `renderer.info`, the sun's shadow included: 108,253 at the spawn with them, 62,510 with this land instead), and the sky is still there past the rows. |
| Instances of the model's pine out to the horizon | ~71,000 triangles drawn every frame, more than the whole town; on screen they look the same as the pictures. |
| A grid of the town's tiles for the land | ~35,000 triangles, most of them under the fog. |
| A low-poly pine made in code for the far trees | A new look, not the town's pine; still ~30 triangles a tree. |
| A painted backdrop around the town | It would not meet the town's ground, and the camera moves over it. |
| Walls of pines only along the edges | The land beyond would still be the sky. |

## Consequences

- If the camera ever turns (`CAM_OFFSET` in `src/main.js`), the pictures must be taken from the new angle (`VIEW` in `src/surroundings.js`), or the far pines must go back to being models.
- The pictures are taken under one sun; as the day cycle moves the sun, the far pines' shading stays put. It is hard to see that far out, in the mist.
- The code-built village (when the model doesn't load) has no land around it.
