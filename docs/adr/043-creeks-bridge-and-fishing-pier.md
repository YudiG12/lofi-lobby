# ADR 043: Two creeks through the pond, a bridge and a fishing pier

|              |                 |
| ------------ | --------------- |
| **Status**   | Proposed        |
| **Date**     | 2026-12-01      |
| **Deciders** | Yudi Ganeko     |

## Context

The pond in the middle of the town ([ADR 023](023-pond-in-the-middle-and-fair-terrace.md)) was a still pool, nothing coming in or going out: it read as a dead spot. The town's ground is square tiles, so water cut on its grid (like the pond's shore) comes out straight and stepped; a creek cut that way reads as a ditch.

## Decision

- **Two creeks, as smooth curves** (`src/creeks.js`, pure): one comes in at the pond's top right corner, below the newsstand, and runs off to the northeast between two mountains; one goes out at its bottom left corner and runs off to the southwest. Each is a Catmull-Rom curve through a few points, its width coming and going (2.5 to 5.6 wide).
- **In the town they are cut into the ground.** The tiles a creek touches are taken out of the model's ground and drawn again on a finer grid (`src/creek-mesh.js`, 4 x 4 a tile), sinking down earthy banks (`creekCut`) to a bed, with the town's grass, or the way's sand, on them. The water is one flat sheet at the pond's level over those tiles: where the ground dips under it, it shows, so its edge follows the banks' curves. The water mesh is among the town's `waterMeshes`, so `isWater` stops anyone walking into it as it does the pond; the pond's plan and the server don't change.
- **A bridge** (`src/bridge.js`) carries the east side way over the creek coming in: a low arch of the atlas's planks, with rails.
- **A pier** (`src/pier.js`) carries the west side way over the creek going out: a deck 8.8 x 7.7 raised 1.5 over the grass on posts out of the water, up 8 low steps at each end, a rail all round but where the steps come up, a crate in two corners. The water runs under it. Its rails and crates join `solidBoxes`, so nobody walks off its sides.
- **You fish the creeks** from their banks, the bridge's sides and the pier's: `fishSpot` and `castHere` also look for a creek's open water (`nearestOpenCreek`, `openCreek`: not under the bridge or the pier).
- **Out past the town's edge** (`src/surroundings.js`), each creek is water laid over the land down a valley (the land's height falls to the grass's along it, `heightAt`, and rises away from it), with earthy banks that fade into the grass and rocks near the town. Where it crosses the edge, the water climbs from the pond's level to the land's over a few metres, among rocks, a little rapid. Two mountains (`MOUNTAINS`) rise on either side of the one coming in. The forest keeps off the creeks; the edge opens where they go through it (`creekOpenings`).
- What stood in the way moved: the bench on the pond's east shore (z 34.6 → 37.4), a lamp at the pond's south shore (−17.6, 60 → −15.6, 61), and two flowers and a small pine of the pond's grove that fell on a creek are left out.
- **Cost**: ~4,300 triangles a frame (the cut banks, the bridge, the pier, the creeks outside); nothing outside casts a shadow.

## Alternatives considered

| Alternative | Why not |
| --- | --- |
| Creeks on the tile grid, like the pond's shore | Straight and a tile wide, they read as a ditch (the first try of this). |
| A bigger bridge over the creek going out | Somewhere to stand over the water and fish, not only to cross, is what makes the pond's south side a place. |
| Water following the land outside, sloped | Lit as a slope, the rapid showed a seam; the water is lit as flat wherever it climbs. |

## Consequences

- Something new near a creek should ask `inCreek(x, z, margin)` (as `isOpen` does), not only the pond.
- Where the outside water meets the town's at the edge, a hairline can show between the two meshes at some angles.
