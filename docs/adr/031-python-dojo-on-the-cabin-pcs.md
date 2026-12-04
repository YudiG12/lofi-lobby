# ADR 031: Python dojo on the cabin PCs

| | |
|---|---|
| **Status** | Proposed |
| **Date** | 2026-12-01 |
| **Deciders** | Contributors |

## Context

The Lakeside Cabin's south wing has four PC work stations (`pc-1`..`pc-4` seats in `src/lake-cabin-layout.js`). Sitting at one already plays a synced seat animation, but the machines did nothing: a cozy corner with no purpose. A tiny "learn to code" activity fits the cabin's vibe and gives the seats a reason to exist.

Two constraints shaped the design:

- **Real Python, not a quiz.** Players should write actual Python, not pick multiple-choice answers, so the checker needs a real interpreter in the browser.
- **Single-player, no server.** Lessons and progress are per-player and per-browser; nothing here is worth a Durable Object round-trip or D1 storage.

## Decision

Add a **client-only "python dojo"** (`src/python-dojo.js`, `src/python-dojo.css`):

- **Trigger.** The panel opens automatically while `mySeat` is a cabin PC index (`isCabinPcSeat()` in `src/lake-cabin-layout.js`), exactly like the tic-tac-toe HUD opens on its table seats. It hides when you stand up, the game pauses, or the wall opens; its own "stand up" button calls the same `standUp()` as the `E` prompt. While the code `<textarea>` has focus the game's `typing()` guard already keeps `E` and movement keys from reaching the world.
- **Interpreter.** [Pyodide](https://pyodide.org) (CPython compiled to WebAssembly), pinned to `v0.26.4` and loaded lazily from jsDelivr on the first Run — the game ships no interpreter bytes and pays the ~10 MB download only for players who actually code. `stdout`/`stderr` are captured per run through `setStdout`/`setStderr` batched callbacks; the exercise passes when the captured stdout equals the level's expected output.
- **Curriculum.** Twenty levels in `LEVELS` (`src/python-dojo.js`), ordered print → variables → math → strings → types → booleans → `if`/`elif` → `for`/`while` → functions → f-strings → indexing/`append` → dicts → string methods. Each level has a one-line lesson, starter code with a `TODO`, a complete-program hint (verified against CPython 3.14: every hint produces its expected output and no starter passes unedited), and sequential unlock dots.
- **Progress.** `localStorage["python-dojo"]` keeps `{ done[], level }`; levels unlock in order and completed ones stay replayable.
- **Failure modes.** If Pyodide can't be fetched (offline), the panel reports it and stays usable for reading lessons; Python exceptions surface as the traceback in the output pane. A `while True:` would freeze the tab — accepted, since Pyodide's interrupt buffer needs COOP/COEP headers the Worker doesn't send, and the curriculum warns about it in the while-loop lesson.

## Alternatives considered

| Alternative | Why not |
|---|---|
| **Multiple-choice quiz instead of real code** | Simpler and offline-proof, but it teaches recognition, not writing; the cabin PCs deserve the real thing and Pyodide makes it feasible client-side. |
| **Self-host Pyodide in `public/assets/`** | ~30 MB of wasm in the repo and every deploy for a feature most players never open; the pinned CDN URL keeps the repo lean and the browser caches it. A future ADR can revisit if offline play becomes a goal. |
| **Multiplayer dojo (shared progress, challenges)** | Needs new Worker message types, room state and probably D1 for persistence — a large protocol change for a single-screen lesson; single-player keeps the room's sync surface untouched. |
| **Web Worker + timeout for runaway loops** | Robust against `while True:`, but Pyodide-in-a-worker adds a second load path and message plumbing; deferred until the freeze actually bites. |

## Consequences

- Zero Worker/D1/protocol changes: `worker/` is untouched; seats, sit sync and scene travel work as before.
- First Run downloads ~10 MB from jsDelivr; subsequent runs reuse the browser cache. Offline players see a clear error, not a hang.
- Progress is per-browser, like the quality settings and emote state; clearing site data resets the course.
- Adding levels is a data-only change to `LEVELS`; the hint-complete-program convention is what the `hint` button pastes into the editor.
