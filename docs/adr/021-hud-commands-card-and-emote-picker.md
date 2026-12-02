# ADR 021: HUD commands card and floating emote picker

|              |                 |
| ------------ | --------------- |
| **Status**   | Proposed        |
| **Date**     | 2026-11-30      |
| **Deciders** | Fabio Matsumoto |

## Context

Game shortcuts lived in the top `#place` card. That card also holds the player name, volume and account tools, so the toolbar grew wide and competed with the chat column on desktop. Tooltips on the leftmost button clipped against `overflow: hidden` on `body`. On phones, a row of icons beside the profile card was hard to tap without covering the scene.

The emote picker was inserted under `#commands-tools` in normal document flow. With the commands card anchored to the bottom of the viewport, the picker opened downward and was cut off (desktop) or trapped inside scrollable panels (mobile).

## Decision

Split the HUD into dedicated surfaces and fix picker placement:

- **`#commands` glass card** in `index.html`: holds `#commands-tools` (weather, emotes, quality, hide UI, and the rest). Collapse matches the debug pattern: `commands-hidden` in `localStorage`, whole card opens when collapsed, minimize control in the header, icon + title bar when closed.
- **Desktop layout:** `#commands` uses `bottom: 20px` on the left, aligned with `#github` and the chat column. `#place` keeps account and radio controls only.
- **Mobile layout (`pointer: coarse`):** `#commands` shares the bottom baseline with `#chat-toggle` (`12px` + safe area). Expanded tools use a 4-column CSS grid sized to the card width (header unchanged). GitHub stays in the bottom-right stack.
- **Emote picker (`src/emotes.js`, `src/emotes.css`):** `#emote-picker` is appended to `document.body` with `position: fixed`. Placement runs on open and on `resize`: default above the emote button; on coarse pointers, sideways when there is no room above. Desktop still prefers upward expansion.
- **Debug hub ([ADR 010](010-dev-only-modular-debug-hub.md)):** dev-only `#debug` card beside the chat (`right: calc(20px + 320px + 12px)` on desktop), same collapse rules as commands. See the updated ADR 010 for debug-specific UI.

## Alternatives considered

| Alternative                                     | Why not                                                           |
| ----------------------------------------------- | ----------------------------------------------------------------- |
| Keep tools in `#place` with horizontal scroll   | Hides shortcuts off-screen; does not fix tooltip clipping.        |
| Emote picker as a second row inside `#commands` | Still clipped at the viewport bottom; fights mobile scroll rules. |
| Debug as a floating button over `#github`       | Moved with chat; separate card keeps contribute link untouched.   |

## Consequences

- Players reach shortcuts from the bottom-left commands card; profile stays top-left.
- Emote picker should stay visible in dev builds on desktop and mobile when commands is open.
- `npm test` unchanged for emote list rules; manual check recommended for picker position with commands collapsed vs expanded.
- Future HUD tools belong in `#commands-tools`, not `#place .hud-tools` (except account-specific controls).
