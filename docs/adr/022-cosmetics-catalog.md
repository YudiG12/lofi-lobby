# ADR 022: A catalog of pieces on the trainer look

| | |
|---|---|
| **Status** | Proposed |
| **Date** | 2026-11-30 |
| **Deciders** | Arthur Vasconcellos |

## Context

[PR #53](https://github.com/YudiG12/lofi-lobby/pull/53) adds a trainer **look**: skin, hair, top and bottom colours, plus headphones and glasses, drawn in code on the current sheets. The server keeps five small integers. The browser saves the look, and the room broadcasts it. That pull request is still open, and its ADR number (013) is already the roller coaster on `main`, so when the look lands here its ADR becomes 021.

[Issue #54](https://github.com/YudiG12/lofi-lobby/issues/54) asks which clothes come next. The first slice is two **pieces** from a **catalog**, so the one after them is another id. A **contributor piece** uses the check the game already has: the server's count of merged pull requests (`prs`), at least one.

## Decision

- **The catalog is a list of piece ids on the look.** The worn pieces travel inside `look` as up to 4 small integers. Duplicates and unknown ids are dropped, and order does not matter. Id 1 is the public scarf. Id 2 is the gold headphones. Ids 3 and 4 are not pieces yet, so the server drops them.
- **Both pieces are drawn in code**, on every frame, on both trainers. The scarf is one deep red, at the neck, over the white scarf already on the female sheet. It stacks with glasses and with either headphone pair. The gold headphones reuse the headphone drawing. Wearing them leaves the teal pair off. Each piece records that it is drawn in this game. There is no credits screen.
- **The gold headphones are a contributor piece.** The server leaves id 2 on the look only while `prs` is at least 1, and it ignores a count the client sends. There is no unlock row. The look screen shows "Scarf" to everyone and "Gold headphones" only then. The server still strips id 2 when `prs` is under 1.
- **The look everyone sees is the one the server kept**, including on your own trainer. A stripped piece comes out of the saved look, so a reload does not put it back.
- **Saving matches the look from #53.** The browser keeps it, and the room broadcasts it, including to someone who joins later. The same shared sheet cache applies, with the piece list as part of the look. The account, the profile portrait and the friends list stay on trainer and cap.

## Alternatives considered

| Alternative | Why not |
|---|---|
| **Two more bits beside headphones and glasses** | Fits these two pieces and runs out on the next ones. The catalog is the part worth keeping. |
| **One bitmask integer** | Same limit, one word later. A short list of ids grows by adding an id. |
| **A saved unlock on the account** | The badge already appears and disappears with `prs`. A stored unlock would keep the gold headphones after that count dropped. |
| **Write the pieces onto the account and the profile** | The portrait and the friends list know trainer and cap. Teaching them the whole look is a later change. |
| **New art, or a vendored pack** | Pixelarticons, Pixmojis, LPC and a profile frame need their own licenses and, for LPC, a different body. These two pieces do not. |

## Consequences

- This work sits on current `main` with the look from #53 brought along ([ADR 021](021-trainer-look-drawn-in-code.md)). It does not start from `feat/trainer-look` alone: that branch has no accounts, and `main` has no look.
- A reload sends the look again once the server has counted merged pull requests, so gold headphones stay for someone who still qualifies. Until that count arrives, other players see the look without that piece.
- A modified client can ask for id 2. Players see it only when the server's own `prs` allows it.
- The fifth piece needs a wider list. The third and fourth do not.
