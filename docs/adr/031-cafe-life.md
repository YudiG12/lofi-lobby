# ADR 031: Life in the café: a waiter, a cat and a "hoje estou..." board

| | |
|---|---|
| **Status** | Proposed |
| **Date** | 2026-12-02 |
| **Deciders** | Gabriel Stuermer |

## Context

The café ([ADR 028](028-cafe-behind-a-door.md)) is a calm room to work in, but nothing in it answers you
and nothing helps strangers start talking. Another café, opened in a different house (pull request #131),
had grown those things; the town is small and both were coworking cafés, so they became one: this one.

## Decision

- **A waiter at the till takes your order.** He is the Waiter from Pokémon Diamond/Pearl's overworld
  sprites, the trainers' own game and size (`public/assets/cafe/waiter.png`, credited in `ATTRIBUTION.txt`
  beside it), drawn in code until the sheet loads or if it can't, like the trainers (`src/waiter.js`). He
  stands on the barista's step at the counter's right end. In front of the till, E orders a coffee: he
  answers (only you see it) and the coffee goes into your hand through the existing "hold", which
  everyone sees. The barista stays as ADR 028 made her and keeps the espresso machine.
- **By the room's clock.** The waiter's routine, the cat's, and what the waiter and the barista say
  (they take turns, and now and then one answers the other) come from the room's clock
  (`src/cafe-life.js`): every player sees the same thing with no message from the server, as the
  capybara does. The barista keeps her own loop on each screen's clock.
- **The café's cat** (the town cat's sprite, `src/cat.js`) naps on the rug and goes to sit under the
  window and under the chalkboard; E pets it.
- **A "hoje estou..." chalkboard** on the back wall, under the neon. E by it opens a panel where each
  one writes in one line what they are working on today; everyone in the café sees it live, a name with
  an account opens its profile, and it is wiped at midnight, Brasília time. Kept in the room object for
  the day (`worker/today.js`), sent only to the café, with the chat's cleaning and word filter, no
  links, a rate limit, 3 lines per network and 60 a day; the admin takes a line off with their session,
  and a ban takes the player's lines with it. Each line also shows as a stroke of chalk on the board.
- **Quiet sounds** made with Web Audio (`src/cafe-sound.js`): the espresso machine while it steams and a
  cup's clink when your coffee comes, under the radio's mute and volume, only in the café.
- **Christmas by the game's switch:** a tree under the window (solid only while it is up), a string of
  lights along the back wall, a wreath over the till and stockings on the counter.

## Alternatives considered

| Alternative | Why not |
|---|---|
| **Two cafés, one in each house** | The town is small and both were coworking cafés: one fuller café keeps people together ([VISION](../VISION.md)). |
| **The waiter in the barista's place, or with the Diamond/Pearl waitress** | The barista was approved with ADR 028: the waiter joins her. |
| **The waiter walking to your table** | Everyone must see him in the same place, so he follows the room's clock; your order is yours alone. |
| **A question card over each table** | Left out for now: the board is the café's way to get to know each other. |

## Consequences

- The build gains one 3 KB image, third-party art like the town and the trainers: the owner's call
  under [ADR 005](005-version-and-deploy-game-assets.md).
- The room stores one key a day for the board, deleted by the daily cron; the café's seats don't change.
- `src/barista.js` now says when the machine steams and gives out her body, for her lines.
