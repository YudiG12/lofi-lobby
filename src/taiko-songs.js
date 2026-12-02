/**
 * Taiko's songs and scoring. Pure (no WebAudio, no DOM), so the tests can check them.
 *
 * One character per sixteenth note:
 * - mel: a digit is a note of SCALE, "-" holds the one before, "." is silence
 * - drum: d = center (don), k = rim (ka), "." = nothing
 * The backing has no drums: the player is the drummer, and the bass plays on the dons.
 */

// C major pentatonic: fits every chord used here
export const SCALE = [67, 69, 72, 74, 76, 79, 81, 84, 86, 88];
const CHORDS = {
  F: { pad: [57, 60, 64, 65], bass: 41 },
  Em: { pad: [55, 59, 62, 64], bass: 40 },
  Dm: { pad: [53, 57, 60, 62], bass: 38 },
  C: { pad: [52, 55, 59, 62], bass: 36 },
  Am: { pad: [57, 60, 64, 67], bass: 45 },
  G: { pad: [55, 59, 62, 65], bass: 43 },
};
export const STEPS = 16;

/**
 * @typedef {{chord: string, mel?: string, drum?: string}} Bar
 * @typedef {{id: string, title: string, level: string, levelPt: string, bpm: number, swing: number, bars: Bar[]}} Song
 */
/** @type {Song[]} */
export const SONGS = [
  {
    id: "matsuri",
    title: "lofi matsuri",
    level: "easy",
    levelPt: "fácil",
    bpm: 80,
    swing: 0.12, // delays the off sixteenths
    bars: [
      { chord: "Dm" },
      { chord: "C" }, // count-in
      { chord: "F", mel: "4-------2-------", drum: "d.......d......." },
      { chord: "Em", mel: "3-------5-------", drum: "d.......k......." },
      { chord: "Dm", mel: "1-------2-------", drum: "d.......d......." },
      { chord: "C", mel: "2---4---5-------", drum: "d...k...k......." },
      { chord: "F", mel: "4-------2---1---", drum: "d.......d...k..." },
      { chord: "Em", mel: "3-------5---4---", drum: "d.......k...k..." },
      { chord: "Dm", mel: "1---2---3---2---", drum: "d...k...d...k..." },
      { chord: "C", mel: "2---------------", drum: "d..............." },
      { chord: "F", mel: "4-5-4---2---1---", drum: "d.k.d...d...k..." },
      { chord: "Em", mel: "3-4-5---4-------", drum: "d.k.k...d......." },
      { chord: "Dm", mel: "1-2-3---5---3---", drum: "d.k.d...k...d..." },
      { chord: "C", mel: "2---4-5-4-------", drum: "d...k.k.d......." },
      { chord: "F", mel: "6---5---4-5-4---", drum: "d...k...d.k.d..." },
      { chord: "Em", mel: "5---4---3-4-5---", drum: "d...k...d.k.k..." },
      { chord: "Dm", mel: "3-2-1-2-3---5---", drum: "d.k.d.k.d...k..." },
      { chord: "C", mel: "4-------2-------", drum: "d.......d......." },
      { chord: "F", mel: "2---------------" },
      { chord: "C" },
    ],
  },
  {
    id: "hanabi",
    title: "hanabi",
    level: "hard",
    levelPt: "difícil",
    bpm: 112,
    swing: 0,
    bars: [
      { chord: "C" },
      { chord: "G" }, // count-in
      { chord: "Am", mel: "6---5---4---2---", drum: "d...k...d...k..." },
      { chord: "F", mel: "4---2---1-2-4---", drum: "d...k...d.k.d..." },
      { chord: "C", mel: "2---4---5---7---", drum: "d...k...d...k..." },
      { chord: "G", mel: "6-5-4-3-2---3-2-", drum: "d.k.d.k.d...kkk." },
      { chord: "Am", mel: "6---7-6-5---4---", drum: "d...dkd.k...d..." },
      { chord: "F", mel: "4-5-4-2-1---2---", drum: "d.k.d.k.d...k.k." },
      { chord: "C", mel: "2-4-5-7-6-5-4---", drum: "d.k.d.k.ddk.d..." },
      { chord: "G", mel: "5---4-3-2-3-5---", drum: "d...kk..dkd.k..." },
      { chord: "Am", mel: "7-6-5-6-7---9---", drum: "dkd.dkd.d.k.d..." },
      { chord: "F", mel: "8-7-6-5-4---5---", drum: "dkdkd.k.d.k.d..." },
      { chord: "C", mel: "4-5-7-5-4-2-4---", drum: "d.kkd.kkd.k.d.k." },
      { chord: "G", mel: "3---4---5---6---", drum: "ddk.ddk.ddk.kkkk" },
      { chord: "Am", mel: "7---6-7-9-7-6---", drum: "d.k.dkd.dkd.k..." },
      { chord: "F", mel: "5-4-5-6-7---6---", drum: "dkdkdkd.d.k.d.k." },
      { chord: "C", mel: "4-2-4-5-7-5-7-9-", drum: "d.k.d.k.dkdkdkdk" },
      { chord: "Am", mel: "6-------7---6---", drum: "d.......d...d..." },
      { chord: "Am", mel: "6---------------" },
      { chord: "Am" },
    ],
  },
];

/** @param {Song} song @param {number} bar @param {number} step 0..15 @returns {number} seconds */
export function stepTime(song, bar, step) {
  const s = 60 / song.bpm / 4;
  return (bar * STEPS + step) * s + (step % 2 ? song.swing * s : 0);
}

/**
 * events: { t, voice: "pad" | "bass" | "keys" | "hat" | "stick", m?, dur?, vel? }, sorted by t
 * @param {Song} song
 */
export function buildSong(song) {
  const beat = 60 / song.bpm;
  const barLen = beat * 4;
  const step = beat / 4;
  const events = [];
  const notes = [];
  const first = song.bars.findIndex((b) => b.drum);
  const last = song.bars.findLastIndex((b) => b.drum);
  song.bars.forEach((bar, b) => {
    const ch = CHORDS[bar.chord];
    const t0 = b * barLen;
    const end = b === song.bars.length - 1;
    events.push({ t: t0, voice: "pad", notes: ch.pad, dur: end ? barLen * 0.9 : barLen });
    if (b >= 1 && b <= last + 1) for (let s = 0; s < STEPS; s += 2) events.push({ t: stepTime(song, b, s), voice: "hat", vel: s % 4 ? 0.025 : 0.05 });
    if (b === first - 1) for (let i = 0; i < 4; i++) events.push({ t: t0 + i * beat, voice: "stick" });
    if (bar.drum)
      for (let s = 0; s < STEPS; s += 2)
        if (bar.drum[s] === "d") events.push({ t: stepTime(song, b, s), voice: "bass", m: ch.bass + (s % 8 ? 12 : 0), dur: step * 2.6 });
    if (b === last + 1) events.push({ t: t0, voice: "bass", m: ch.bass, dur: barLen });
    if (bar.mel)
      for (let s = 0; s < STEPS; s++) {
        const d = bar.mel[s];
        if (d < "0" || d > "9") continue;
        let len = 1;
        while (s + len < STEPS && bar.mel[s + len] === "-") len++;
        events.push({ t: stepTime(song, b, s), voice: "keys", m: SCALE[Number(d)], dur: Math.min(len * step, beat * 2) });
      }
    if (bar.drum) for (let s = 0; s < STEPS; s++) if (bar.drum[s] !== ".") notes.push({ t: stepTime(song, b, s), kind: bar.drum[s] === "d" ? "don" : "ka" });
  });
  events.sort((a, b) => a.t - b.t);
  return {
    events,
    notes,
    beat,
    lead: first * barLen,
    length: song.bars.length * barLen,
    bars: song.bars.map((_, b) => b * barLen).filter((t) => t >= first * barLen && t <= (last + 1) * barLen),
  };
}

// timing windows, in seconds either side of the note
export const GOOD = 0.05;
export const OK = 0.11;
export const points = (good, combo) => (good ? 100 : 50) + Math.min(Math.floor(combo / 10), 5) * 10;
const RANKS = [
  [0.95, "S"],
  [0.85, "A"],
  [0.7, "B"],
  [0.5, "C"],
  [0, "D"],
];
export const accuracy = ({ good, ok, miss }) => (good + ok + miss ? (good + ok * 0.5) / (good + ok + miss) : 0);
export const rankOf = (acc) => RANKS.find(([a]) => acc >= a)[1];

// The partner's energy (0..1) is how a song is lost: 13 straight misses empty it, two goods pay back a miss.
export const ENERGY = { miss: 0.08, good: 0.04, ok: 0.02 };
export const drain = (energy, result) => Math.min(1, Math.max(0, energy + (result === "miss" ? -ENERGY.miss : ENERGY[result])));

const BRAG = {
  full: "full combo, ninguém me para 🥁✨",
  S: "rank S, o tambor é meu 🥁",
  A: "mandei bem 🥁",
  B: "nada mal 🥁",
  C: "ainda tô aquecendo kkk",
  D: "o tambor venceu dessa vez kkk",
};
/** Must stay under the chat's 140 characters. */
export function shareText(song, { score, rank, fullCombo, failed }, partner = "Pikachu") {
  const brag = failed ? `meu ${partner} cansou antes do fim kkk` : BRAG[fullCombo ? "full" : rank];
  return `Acabei de fazer ${score.toLocaleString("pt-BR")} pontos no taiko-lobby (${song.title}, ${song.levelPt}): ${brag}`;
}

