# ADR 025: Gzip the town model in production builds

| | |
|---|---|
| **Status** | Proposed |
| **Date** | 2026-11-30 |
| **Deciders** | [rodrigo (roger)](https://github.com/rodrigomacedo-sjr) |

## Context

The Twinleaf FBX is about 5.84 MB. A gzip copy gives browsers a smaller file to download even when the static host serves FBX files without HTTP compression.

## Decision

- Keep the original FBX in `public/assets/` and copy it into the build as in [ADR 005](005-version-and-deploy-game-assets.md). Vite also writes a sibling `.fbx.gz` into `dist/` when the source file is available.
- In production, browsers with `DecompressionStream` fetch the gzip copy, decompress it and pass the original FBX bytes to Three.js. If that path fails, they load the original FBX. Development and browsers without `DecompressionStream` start with the original FBX. If that file fails to load, the game builds the fallback town in code.

## Consequences

The gzip copy is about 444 kB. The build carries both files, and Three.js still parses the full FBX after decompression.
