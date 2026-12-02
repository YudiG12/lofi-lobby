# ADR 031: A taiko cabinet in the café, played in the browser

| | |
|---|---|
| **Status** | Proposed |
| **Date** | 2026-12-02 |
| **Deciders** | ryanfurt12 |

## Context

People sit in the café for a long time ([ADR 028](028-cafe-behind-a-door.md)). A small game to play in
a break fits there, as long as it keeps the place calm ([VISION](../VISION.md)): whoever doesn't play
must be able to ignore it, and it should give people something to talk about, not pull them away.

A first version stood by the pond and made its song from a random melody, with a chart unrelated to
it: the notes felt arbitrary.

## Decision

- **A cabinet against the café's back wall**, between the window and the bookshelf, built in code
  like the rides (`src/taiko-machine.js`). Its spot and footprint are layout data
  (`TAIKO_CAB`, `TAIKO_SPOT` in `src/cafe-layout.js`), solid like the tables. Its idle screen plays a
  demo by the room's clock, so everyone sees the same thing without a message. **E** in front of the
  drum opens the game.
- **All in the browser.** The game (`src/taiko.js`) sends nothing while you play: no score, no
  position, no message. The best score per song is kept in `localStorage`. The radio pauses while the
  game is open and comes back when it closes.
- **Two songs, easy and hard, written by hand** (`src/taiko-songs.js`): one string of sixteenths per
  bar for the melody and one for the drum, side by side. The **player is the song's drummer**: the
  backing has no drums of its own, the bass plays on the dons that fall on eighths, the melody lands
  on the notes and a soft hi-hat keeps the time. The easy song has nothing faster than eighths and
  every note sits on a melody or bass note; the hard one fills the gaps with sixteenth runs. Tests
  check both rules.
- **The sound is made with WebAudio** (`src/taiko-audio.js`): pad, bass, soft keys, hi-hat, vinyl
  crackle through a low-pass, and the player's drum. Events are scheduled ahead on the AudioContext's
  clock, and the notes are judged on the same clock minus the output latency.
- **Sharing is a choice.** The result has a "share score in chat" button that sends one ordinary chat
  line (`Acabei de fazer N pontos no taiko-lobby (song, level): …`, a different ending per rank) to
  the chat that is open, global or local. It goes through the same path and limits as anything typed.
- **A song can be lost, gently.** The player's partner Pokémon (the buddy chosen on the start screen,
  Pikachu without one) stands by the drum with an energy bar: a miss costs 0.08, a good hit gives back
  0.04, an ok 0.02. Missing everything ends a song after 13 notes; two good hits make up for a miss.
  At zero the partner falls asleep, the music stops on a soft falling phrase, the result says it got
  tired and no best score is kept. The shared line then says the partner got tired, by name.
- **Pokémon, not a generic festival.** The notes are Poké Balls (center) and Great Balls (rim), the
  drum is painted as a Poké Ball, and the partner sways to the beat, hops at every tenth hit in a row
  and on a good result, using the buddy sprite sheets already in `public/assets/buddies/`.
- **The screen is drawn apart from the rules** (`src/taiko-draw.js` gets a state each frame).

## Alternatives considered

| Alternative | Why not |
|---|---|
| **By the pond, as before** | The pond's edge is for fishing and stones; its prompts overlapped. |
| **Scores on the server, a leaderboard** | Needs storage and checks a modified client can fool; the chat line is enough to compare. |
| **A generated chart** | Notes that don't follow the music were the problem to fix. |
| **Audio files for the songs** | Assets to version and load, and the notes would have to be timed against a recording. |
| **No way to lose** | Missing every note and still reaching the end made the notes not matter. |
| **A song that stops at the first misses, or a harsh "game over"** | Not calm; the partner falling asleep says the same thing softly. |
| **Sending the share automatically** | A chat line nobody chose to send is noise for everyone else in the room. |

## Consequences

- Nothing on the server changes: the share is a normal chat message.
- Other players don't hear or see a game being played, only the cabinet's demo and the drum bouncing
  on the player's own screen.
- A new song is a new entry in `SONGS`; the tests keep it in time.
