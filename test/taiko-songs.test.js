import { test } from "node:test";
import assert from "node:assert/strict";
import { SONGS, STEPS, buildSong, stepTime, accuracy, rankOf, points, shareText, drain } from "../src/taiko-songs.js";

test("every bar is a whole bar of sixteenths, written with known characters", () => {
  for (const song of SONGS)
    song.bars.forEach((bar, i) => {
      for (const [key, ok] of [["mel", /^[0-9.-]+$/], ["drum", /^[dk.]+$/]]) {
        if (!bar[key]) continue;
        assert.equal(bar[key].length, STEPS, `${song.id} bar ${i} ${key}`);
        assert.match(bar[key], ok, `${song.id} bar ${i} ${key}`);
      }
    });
});

test("one easy song and one hard song, the hard one denser and faster", () => {
  const [easy, hard] = SONGS;
  assert.equal(easy.level, "easy");
  assert.equal(hard.level, "hard");
  const ne = buildSong(easy).notes,
    nh = buildSong(hard).notes;
  assert.ok(hard.bpm > easy.bpm);
  assert.ok(nh.length / buildSong(hard).length > (ne.length / buildSong(easy).length) * 1.5);
});

test("the easy song has nothing faster than eighth notes", () => {
  for (const bar of SONGS[0].bars) if (bar.drum) for (let s = 1; s < STEPS; s += 2) assert.equal(bar.drum[s], ".");
});

test("every note is heard: the melody starts a note there, or the bass plays it", () => {
  for (const song of SONGS) {
    const { events, notes } = buildSong(song);
    const heard = events.filter((e) => e.voice === "keys" || e.voice === "bass").map((e) => e.t);
    const sounding = new Set(heard.map((t) => t.toFixed(4)));
    // the drum's sixteenth runs fill in between melody notes: they only need a heard note within a beat
    const beat = 60 / song.bpm;
    for (const n of notes) {
      const near = heard.some((t) => Math.abs(t - n.t) <= beat / 2 + 1e-6);
      assert.ok(near, `${song.id} note at ${n.t.toFixed(2)}s has nothing under it`);
    }
    // and the easy song's notes sit exactly on a melody or bass note
    if (song.level === "easy") for (const n of notes) assert.ok(sounding.has(n.t.toFixed(4)), `${song.id} note at ${n.t.toFixed(2)}s`);
  }
});

test("the bass plays every don that falls on an eighth", () => {
  for (const song of SONGS) {
    const { events, notes } = buildSong(song);
    const bass = new Set(events.filter((e) => e.voice === "bass").map((e) => e.t.toFixed(4)));
    song.bars.forEach((bar, b) => {
      if (!bar.drum) return;
      for (let s = 0; s < STEPS; s += 2) if (bar.drum[s] === "d") assert.ok(bass.has(stepTime(song, b, s).toFixed(4)));
    });
    assert.ok(notes.length > 0);
  }
});

test("a count-in of four clicks right before the first note", () => {
  for (const song of SONGS) {
    const { events, notes, lead, beat } = buildSong(song);
    const sticks = events.filter((e) => e.voice === "stick").map((e) => e.t);
    assert.equal(sticks.length, 4);
    assert.ok(Math.abs(sticks[3] + beat - lead) < 1e-9);
    assert.ok(Math.abs(notes[0].t - lead) < 1e-9);
  }
});

test("the notes and events come in time order, inside the song", () => {
  for (const song of SONGS) {
    const { events, notes, length } = buildSong(song);
    for (let i = 1; i < events.length; i++) assert.ok(events[i].t >= events[i - 1].t);
    for (let i = 1; i < notes.length; i++) assert.ok(notes[i].t > notes[i - 1].t);
    assert.ok(notes.at(-1).t < length - 60 / song.bpm);
  }
});

test("score, accuracy and rank", () => {
  assert.equal(points(true, 0), 100);
  assert.equal(points(false, 0), 50);
  assert.equal(points(true, 100), 150); // the combo bonus stops at +50
  assert.equal(accuracy({ good: 0, ok: 0, miss: 0 }), 0);
  assert.equal(accuracy({ good: 2, ok: 2, miss: 0 }), 0.75);
  assert.equal(rankOf(1), "S");
  assert.equal(rankOf(0.9), "A");
  assert.equal(rankOf(0.1), "D");
});

test("the shared line names the score and the song, fits the chat, and changes with how it went", () => {
  const lines = ["S", "A", "B", "C", "D"].map((rank) => shareText(SONGS[1], { score: 123456, rank }));
  lines.push(shareText(SONGS[1], { score: 123456, rank: "S", fullCombo: true }));
  for (const l of lines) {
    assert.ok(l.startsWith("Acabei de fazer 123.456 pontos no taiko-lobby"), l);
    assert.ok(l.includes("hanabi") && l.includes("difícil"));
    assert.ok(l.length <= 140);
  }
  assert.equal(new Set(lines).size, lines.length);
});

test("the partner's energy: missing everything ends a song early, playing well never does", () => {
  for (const song of SONGS) {
    const { notes } = buildSong(song);
    let e = 1,
      n = 0;
    while (e > 0) (e = drain(e, "miss")), n++;
    assert.ok(n <= 15 && n < notes.length / 3, `${song.id}: ${n} misses to lose`);
    // a miss every third note, the rest good: still standing at the end
    e = 1;
    notes.forEach((_, i) => (e = drain(e, i % 3 === 2 ? "miss" : "good")));
    assert.ok(e > 0.5, `${song.id} ends at ${e}`);
  }
  assert.equal(drain(1, "good"), 1); // it never goes over full
});

test("a song lost says the partner got tired, by name", () => {
  const l = shareText(SONGS[0], { score: 4200, rank: "D", failed: true }, "Squirtle");
  assert.ok(l.startsWith("Acabei de fazer 4.200 pontos no taiko-lobby (lofi matsuri, fácil)"), l);
  assert.ok(l.includes("Squirtle"));
  assert.ok(l.length <= 140);
});
