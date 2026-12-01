# ADR 024: Kept fish, rarer with longer focus, and a traveling tailor who trades hats for them

|              |                 |
| ------------ | --------------- |
| **Status**   | Proposed        |
| **Date**     | 2026-11-30      |
| **Deciders** | Pedro Peixoto   |

## Context

The fishing pomodoro gave a fish on every pull, but the fish was drawn in the browser and the catch log lived in its `localStorage`: nothing about it was real to anyone else, and a longer focus only unlocked one species (the koi). Fish had no use once caught, and the only thing a trainer could change about their look was the colour of the cap.

## Decision

- **The pull mechanic stays.** Cast, focus, a bite when the minutes are over, a minute to press **E** and pull. Reeling in early, walking away or being too slow still loses the fish.
- **Rarer with longer focus.** Every species has a rarity (`common`, `uncommon`, `rare`, `epic`, `legendary`, `RARITIES` in `src/fish-species.js`). A tier only bites from some minutes on (10, 25, 50, 90) and its share grows with the minutes (`tierOdds`); inside a tier, night, rain and the Lago still choose the species. 13 species (6 new: silver minnow, striped bass, river pike, ghost carp, old sturgeon, aurora koi), all drawn in code.
- **The room draws the fish, not the browser.** On `{ t: "fish", on: true }` the room keeps, per browser, when the line went out and for how many minutes (`line:<hash>` in its storage; a reconnect with the same line id keeps the start). On a pull (`{ t: "fish", on: false, pull: true }`) it checks by its own clock that the minutes passed and that the minute to pull has not, then draws the species and a size.
- **Every fish has a key of its own.** `KOI-4F7Q-9XKD`: the species' code and 8 random characters (Crockford's base 32), the primary key of the `fish` table in D1, so no two fish share one. A traded fish keeps its row (`gone_at`, `gone_for`), so its key is never given again.
- **Whose fish.** An account's (`a:<n>`) or, for a guest, the browser's (`k:` + SHA-256 of its player key, which never leaves the room). When a browser logs in, its fish and hats become its account's.
- **The bag.** **I** or the bag button opens it anywhere: every species (??? until caught, with when it bites), the hats you own (a click wears one) and each fish you have with its key. The minutes box shows the same species log, now from the room.
- **The traveling tailor.** Once a day (Brasília time) the room draws a start between 09:00 and 22:00 and three offers, and keeps them (`tailor` in its storage). For that hour the tailor stands by the pond's left shore with a rack of the day's hats; the room tells the town when they arrive (heartbeat alarm) and anyone who comes in meanwhile. **E** next to the stall opens the offers: each an exclusive hat for some fish (easy, medium, hard: commons and uncommons, a rare, an epic or legendary). The room checks the visit, the distance, that you don't have that hat and that you have the fish, then marks those fish traded and gives the hat in one D1 batch, one trade at a time. The admin can call the tailor now with `/tailor`.
- **Exclusive hats are new shapes, not colours.** Crown, fisher's bucket hat, wizard hat, top hat and straw hat (`EXCLUSIVE_CAPS` in `src/tailor.js`), each in pixel art at the trainers' size. In every frame of the trainer's sheet the cap is found as before (`recolorCap`); the hat is drawn with its brim on the cap's lowest full row, centred on the head (the face just under the cap), and what is left of the cap is cleared. They follow the 5 free cap colours in the list of caps (numbers 5 to 9), so the rest of the game (profiles, other players) needs nothing new.
- **Only for who owns it.** The room shows an exclusive hat only after checking the `wardrobe` table (`capFor`, `wearOwnedCap`); anything else is worn as the trainer's own cap. The start screen and the top card show only the hats you own.

## Alternatives considered

| Alternative | Why not |
| --- | --- |
| Keep drawing the fish in the browser and send it | Anyone could send any fish; a key the client makes isn't unique. |
| A fish for any reel in, rarer the longer the line was out | Changes the pomodoro: the owner asked to keep the pull. |
| The tailor at a fixed time, or a time anyone can compute from the date | Not a surprise: the room draws it with `crypto.getRandomValues` and keeps it. |
| New hats as recoloured caps | The owner asked for new designs, not colours. |
| Hats as separate meshes over the head | Would need their own depth, a pose per direction and per step, and every player's sprite to carry them; painting them into the sheet once costs nothing per frame. |

## Consequences

- Fish caught before this change (the browser's `fish-log`) are not moved: they were never checked, so they can't become kept fish.
- A night or rain catch relies on the player's own sky (both are drawn by each browser), the same power as changing the computer's clock.
- The pomodoro needs a connection to keep a fish: a pull while offline is lost.
- Local testing: `FISH_MINUTE_MS=1000` in `.dev.vars` makes a minute of line last a second on the room, to match the client's `?fast`.
