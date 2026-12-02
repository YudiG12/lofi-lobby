# ADR 030: Server-owned lake whale encounter

| | |
|---|---|
| **Status** | Proposed |
| **Date** | 2026-11-30 |
| **Deciders** | Contributors |

## Context

A caught fish in the lake can trigger a whale jump. Every client in the lake must see the same event, and two fishers must not start overlapping whale encounters. The fishing timer and catch selection are local to a browser.

## Decision

- The client marks a catch only when its normal bite flow pulls in a fish, while the server still has that player's line recorded as out.
- The Room Durable Object accepts catch markers for an active line in either scene; the bobber must be on that scene's water (the lake's tiles, or the town pond's, [ADR 023](023-pond-in-the-middle-and-fair-terrace.md)) and within 9 units of its player. The line must also have been out for 55 s (the shortest focus is a minute), counted by the server; otherwise it only comes in, without a roll. That time is kept on the player and not in a rate bucket because the buckets are in memory, and an idle room sleeps and forgets them. Frozen pond catches also trigger the event. It rolls the 20% chance on the server.
- The existing room work queue serializes successful rolls. The server checks and writes one short-lived `whale:<scene>` event per scene in Durable Object storage before broadcasting it to clients in the scene. While that lease is active, another catch cannot claim the whale.
- The event carries one player ID, the bobber's point, and the shared start, jump, and end timestamps. New connections to that scene receive the event only while it is active.
- The whole animation is worked out from that event and the room's clock. `src/whale-motion.js` (pure, tested) plans the jump and the timeline; `src/whale.js` draws it.
- `planJump` moves the start away from the shore or the pier until the whale's body fits in open water and picks a landing spot with water all along the way, seeded by the event's start time, so everyone plans the same jump.
- The versioned `public/assets/whale-poses.png` holds the four poses made from a picture the contributor supplied, reduced to their own pixel size (320x64, 2.5 KB; it was 2172x724, 622 KB). The picture is of Kyogre, a Pokémon character. Another four-pose sheet of the same size can take its place without code changes.

## Alternatives considered

| Alternative | Why not |
|---|---|
| Roll and lock in each browser | Clients could disagree or show overlapping events; a modified client could trigger duplicates. |
| Let every successful catch create its own jump | Two fishers could cause overlapping whales, contrary to the one-at-a-time requirement. |
| Generate a replacement whale in code | It would not use the artwork the user supplied. |
| Open the hole in the pond's own water shader | Every water pixel would pay for it on every frame, whale or no whale, and its edge couldn't match the plates. |
| Move the plates and drops on the CPU | Buffers worked out and uploaded on every frame; the vertex shader does it from one time value. |

## Consequences and limits

- Only the server chooses whether a valid catch starts the event and which player owns it.
- The event is visual and lasts about 10 seconds; it does not change the fish collection or grant a whale item.
- The timer and fish species remain client-side, as before. A catch marker can be sent only for a recorded active line, but the server does not independently simulate the local focus timer: a modified client can ask for a roll without fishing, after leaving a line out for that long. Whoever reconnects has the line counted from then, so a catch right after it doesn't roll.
- There is one event record per scene. An expired one is ignored, replaced by the next event, and deleted on the room's usual 60-second heartbeat; the whale sets no alarm of its own, so the cats' and owls' rolls on that heartbeat (ADR 009) keep their pace. When the last player leaves, it stays until someone is back.
- If a later mechanic needs whale rewards, a longer tug mini-game, or a cooldown between encounters, revise the event contract and lease lifetime here.

## Configuration

There are no environment variables or settings. The 20% rate, the 55 seconds, 3-second pre-jump interval, and 10-second event lifetime are constants in `worker/lake-whale.js`; the jump's height, depth and time in the air, the knocks on the ice, the hole's size and the freezing time are constants in `src/whale-motion.js`.

## Timeline

| Time | Water | Ice |
|---|---|---|
| 0–3 s | the shadow swims in, rings gather over it | the shadow swims in under the ice and hits it three times; each knock lifts the ice and runs the cracks further |
| 3 s | foam bursts and it comes out, nose up | the ice breaks first, then it comes out through the plates |
| 3–6.4 s | it jumps, hangs a moment at the top and falls back in wide open, going through the four poses, tilted along its path and facing the way it goes | the same |
| about 6 s | it falls in: a bigger burst | it breaks a second hole (the same one when the jump is short) |
| to 10 s | rings spread and the shadow swims off | plates bob in the holes, draw together and freeze over |

## Frozen water

The same event is used whatever each player's Christmas setting, so one player can see ice where another sees water, over the same jump; switching in the middle only changes what it breaks. Both the town pond and the lake freeze. A hole is one jagged outline split into plates (`icePieces`): the cracks are the plates' sides, the rim is the outline, and the water in it is the pond's own material with its ice turned off. It is visual only: no collision, stored state or fishing rule changes.

## Cost

Without a whale: one check a frame, nothing drawn, and the pond's water shader is the original one. During one: the poses change by moving the texture's offset, the water's height is looked up once per event, and the plates, drops and rings are moved in shaders from time values, so no buffer is uploaded while it plays. The see-through pieces are drawn in one pass (`forceSinglePass`): three.js would draw the two-sided ones twice and look their shader up again both times, on every frame. The shaders are compiled when the event arrives, during its 3 seconds of warning.

Developer previews (dev builds only): `?whale-preview=lobby`, `ice`, `lago` or `lago-ice`, with `&spot=x,z` for the bobber.
