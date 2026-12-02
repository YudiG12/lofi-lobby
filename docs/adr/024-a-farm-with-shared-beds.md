# ADR 024: A farm with shared beds the room keeps

|              |                 |
| ------------ | --------------- |
| **Status**   | Proposed        |
| **Date**     | 2026-12-01      |
| **Deciders** | Yudi Ganeko     |

## Context

The town has things to do alone (fishing) and in pairs (rock, paper, scissors), but nothing that stays after you leave or that neighbours look after together. A farm does both, as long as it costs nothing to those who never visit.

## Decision

- **A third scene, `fazenda`**, reached by the road in front of the houses, which now goes on west through a gap in the pines. Like the Lago, it shares the room object ([ADR 016](016-scenes-share-one-durable-object.md)) and is built from the town's pieces the first time you go there.
- **Twelve beds shared by everyone.** Plant (carrot 5 min, strawberry 15, sunflower 25), water, wait, harvest. Anyone may water; only who planted harvests. Seeds nobody waters in 10 minutes dry out, and a ripe crop withers after 6 hours, so beds free themselves.
- **Nothing ticks.** A bed keeps when it was planted and watered; what it looks like comes from the clock (`src/farm-rules.js`, the same rules in the room and the browser). No alarm, no message while things grow.
- **The room decides** (`worker/farm.js`): it checks the scene and that the player stands by the bed, runs one change at a time, and keeps the beds in storage under `farm`. A bed belongs to a hash of the browser's player key; no account is needed. One bed per browser and three per IP, since a browser can make itself a new key.
- **Cheap to draw.** One mesh for the ground, one for everything that stands still, one instanced mesh for the beds and one per crop look (hidden while unused), placed again only when a look changes. The farm's lamp casts no shadow.

## Alternatives considered

| Alternative | Why not |
| --- | --- |
| A garden in the town | The town is full, and its draw calls are everyone's; a scene of its own costs nothing until visited. |
| A garden per player | Needs a screen of its own per player and more storage, and loses the shared place. |
| Growth by the room's alarm | Wakes the object for nothing: the clock says the same. |
| Accounts only | Guests are most of the town. |

## Consequences

- Clearing the browser's storage loses your claim on a bed; it frees itself as above.
- Making the farm bigger (more room and more beds) is a wanted next step: the beds are a list in `src/farm-layout.js`, and the per-browser and per-IP limits should be looked at with it.
- Harvesting gives nothing to keep yet. An inventory would be a decision of its own.
- The bench at the west end of the road moved a few steps north, off the way.
