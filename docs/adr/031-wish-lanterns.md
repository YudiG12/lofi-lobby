# ADR 031: Wish lanterns over the water

|              |                 |
| ------------ | --------------- |
| **Status**   | Proposed        |
| **Date**     | 2026-12-02      |
| **Deciders** | Yudi Ganeko     |

## Context

The pond is where people spend the most time together ([VISION](../VISION.md)), but there is little to share there besides fishing side by side. A small gesture that everyone around the water sees, that is calm and easy to ignore, fits that place.

## Decision

- **By the water, a player releases a paper lantern** with a wish picked from a short list (`WISHES` in `src/lantern-rules.js`), in the town and at the Lago. It floats out over the water for 5 minutes and fades. Walking close shows its wish and who let it go.
- **A list, not typed text.** Nothing to filter or moderate, nobody can write on the sky, and the wishes can be translated later. Half of them are gentle, half are jokes for developers.
- **The room's clock flies them.** A lantern is only where and when it was let go (`at`, the release point and the way to the water); every browser computes the same flight from it (`lanternAt`), so nothing is sent while it flies. Each lantern turns, goes out and wanders by numbers taken from its own release time, so lanterns from the same shore spread out.
- **The room decides** (`worker/lanterns.js`): the player must be by the water where the room has them, not seated, with a wish from the list. One lantern in the air per player (the browser's player key, hashed), at most two per IP (a house can share one), at most twelve per scene. The lanterns in the air are kept in storage under `lanterns` with their owner, so the limits hold after the room sleeps or restarts; the owner's hash and IP tag never leave the room.
- **Cheap to draw** (`src/lanterns.js`): one instanced mesh for the paper and three sets of points (glow, smoke, a shadow on the water), four draw calls only while a lantern flies and none otherwise. No light, so no shadow pass. The glow is strong for whoever is at night and faint by day (day and night are each player's own). The smoke and the flicker stop with the ambient animations in the graphics settings.

## Alternatives considered

| Alternative | Why not |
| --- | --- |
| Free text | One more place for spam and abuse; the chat already says anything. A list keeps it calm. |
| Only at night | Day and night are chosen by each player, so the room can't know whose night it is. The glow carries the night instead. |
| A point light per lantern | Each would add lighting cost and, near the shadowed lamps, shadow passes. |
| A time limit kept in memory | A sleeping or restarting room would forget it: someone could release several at once. |

## Consequences

- The list of wishes lives in the code: changing it is a pull request.
- A modified client can't release more lanterns, but positions are relayed, so it can reach the water from anywhere in the scene.
