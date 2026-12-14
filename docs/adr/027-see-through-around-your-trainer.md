# ADR 027: See-through around your trainer

| | |
|---|---|
| **Status** | Accepted |
| **Date** | 2026-11-27, changed 2026-12-14 |
| **Deciders** | ryanfurt12 |

## Context

The camera looks down on the town from the front. Walking behind a house, a tree or a bench hides your trainer and everything around it, so you can't see where you are going. Making the whole object transparent would make the town look hollow, and only the part around you matters.

## Decision

The part of an object **in front of you and inside a circle around you** is cut away (`src/see-through.js`): **fully see-through over your trainer**, then less and less toward the edge, where it is still **60% see-through**.

- It is done in the shaders of the scene's materials (`onBeforeCompile`, composed with any shader change a material already has, such as the wet look), not with real transparency. Within 70% of the radius every fragment is dropped; from there to the edge up to 40% of the screen pixels are kept, picked by interleaved gradient noise. This is screen-door transparency, so the merged town needs no sorting.
- Only fragments **nearer the camera than you** and **above your feet** are cut. "Nearer" follows the way the camera is turned (`,` and `.`, [`src/camera-turn.js`](../../src/camera-turn.js)). The ground you walk on and whatever stands behind you are never cut.
- The circle follows your trainer only: one set of uniforms (screen center and radius, the camera's direction, your distance along it and your feet height), updated once a frame before drawing.
- **Small and thin things stay whole** (`keepSolid`, `userData.noSeeThrough`), since they hide too little to matter and look broken with a hole: signs, the mailbox, lamp posts and their ribbons, the trail lanterns, fences, the telescope and its crate, the pier's crates, and on the farm the well, the scarecrow and the hay bales. Houses (the farm's shed too) and trees are cut.
- The trainers and animals (drawn at their feet's depth, [ADR 003](003-sprites-take-the-depth-of-the-feet.md)) are left alone the same way, as are transparent materials (water, glows).
- Seats are left alone too (their own materials, marked the same way): the benches, and the lake's picnic tables and swing. They are low and hide nobody, and whoever sits on one stays whole.
- Shadows use their own depth materials, so they stay whole.
- It is a graphics setting ([ADR 020](020-client-side-graphics-quality.md)): **on in `full`, off in `low`**. Off, the patched materials are built again without the circle (`setSeeThrough`), not just with it hidden: the `discard` it adds stops the GPU from skipping hidden pixels early, which costs most on phones.

## Alternatives considered

| Alternative | Why not |
|---|---|
| **Fade the whole occluding object** | The town is merged into a few big meshes, so "the object" is a whole stretch of town. A house would also look hollow when only the part over you needs to go. |
| **Real alpha blending in the circle** | Transparent merged meshes need sorting against each other and against the sprites, and draw their own back faces through themselves. |
| **Raycast to find occluders and hide them** | Same problem as fading: hides whole merged meshes, and misses partly covered trainers. |

## Consequences

- Things the town merges after loading (the wet materials) must get the patch again: `prepareWet` calls `seeThrough` on the meshes it changes.
- A material added to the scene after the town loads has no circle until `seeThrough` is run on it. The lake scene, built the first time you go there, gets it as soon as it is built.
- Other players are not see-through for you, only your own trainer: one circle, one set of uniforms.
- The mark is on the material, so something that must stay whole needs a material of its own when it shares one with something that is cut (the town model's signs, mailbox and fences get a copy of the houses' material, the farm's small things one of the shed's).
