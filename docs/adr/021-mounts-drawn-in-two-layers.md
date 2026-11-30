# ADR 021: Mounts drawn in code, in two layers around the rider

| | |
|---|---|
| **Status** | Proposed |
| **Date** | 2026-11-30 |
| **Deciders** | Yudi Ganeko (pending review) |

## Context

Players wanted something to ride around the town and the lake. A mount has to:

- look like it belongs next to the trainers (the Diamond & Pearl overworld style of the sheets in
  `public/assets/personagens/`) without bringing in any new third-party art ([ADR 005](005-version-and-deploy-game-assets.md));
- face the four ways a trainer faces, and walk when the trainer walks;
- hold the rider *in* the saddle: the trainer's legs must go behind the animal's flank, while its
  body stays in front of the animal's back;
- sort correctly against everything else with the trainers' depth rule ([ADR 003](003-sprites-take-the-depth-of-the-feet.md)):
  every pixel of a sprite takes the depth of its feet.

## Decision

- **Original animals, drawn in code** (`src/mount.js`), like the capybara and the cats: a lobo-guará,
  an onça-pintada and a capivara with a saddle. Their data (names, speeds, leg length, palette) is
  in `src/mount-kinds.js`; nothing new is loaded.
- **The rider uses its own sheet's sitting frames**, the ones drawn for surfing (`RIDE_FRAMES` in
  `src/main.js`). The code-drawn fallback trainer uses its sitting-on-the-ground frames.
- **Two layers per frame**, in two rows of one small sheet per mount (4 directions x 3 frames):
  the whole animal, drawn just behind the rider, and only what is in front of the rider (the flanks
  under the saddle, the legs, the head when it faces us, the tail from the back), drawn just in
  front. Both layers take the rider's feet depth, pulled 0.08 units away from and toward the
  camera, so the rider always lands between them, and the pair still sorts as one body against
  everything else.
- **The room keeps only which mount** a player rides: `{ t: "mount", kind }`, cleaned by
  `worker/mounts.js` (anything unknown is on foot), kept on the socket and sent in `public()` so
  whoever joins later sees it. Riding needs no other message: the walking frames come from the
  `step` already in `pos`.
- Riding is faster (1.35x to 1.7x the walking speed, Shift still runs on top). Sitting on a seat or
  on the ground, or casting a line, gets you off.

## Alternatives considered

| Alternative | Why not |
|---|---|
| **Pokémon sprites from the games** | Not ours to ship, and the repo keeps third-party art to what has been reviewed and credited. |
| **One mount image with the rider composited into it** | A canvas per rider, redrawn on every frame or cap change, and no way to reuse one texture for everyone on the same mount. |
| **The rider drawn over the whole mount** | The trainer's legs float over the animal's side; it reads as standing on it, not riding it. |
| **Mounts as seats that walk (like the carousel horses)** | Seats are places in the world with one player each; a mount is something the player brings along. |

## Consequences

- A new mount is an entry in `src/mount-kinds.js` (and the count in `worker/mounts.js`; a test checks
  both agree). A new kind of head or tail is a branch in `src/mount.js`.
- Each mount's sheet is drawn once and shared by every rider of it (cloned textures share the image).
- Positions are still relayed, not simulated: a modified client could claim any speed, as it can on foot.
