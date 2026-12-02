/**
 * Taiko: the drum rhythm game at the café's cabinet (ADR 031). Runs entirely in the browser; only a
 * score the player chooses to share leaves it, as a chat line.
 */
import "./taiko.css";
import { SONGS, SCALE, buildSong, GOOD, OK, points, accuracy, rankOf, shareText, drain } from "./taiko-songs.js";
import { createSound } from "./taiko-audio.js";
import { createTaikoView } from "./taiko-draw.js";
import { buddyMeta } from "./buddies.js";

const KEYS = { f: "don", j: "don", d: "ka", k: "ka" };
const SIDE = { f: -1, j: 1, d: -1, k: 1 };
const bestKey = (song) => `taiko-best-${song.id}`;
const SONG_KEY = "taiko-song";

/**
 * While open, the game takes every key, so the trainer doesn't walk, chat or sit.
 * @param {{volume?: () => number, onHit?: (kind: string) => void, onClose?: (byUser: boolean) => void, onShare?: (text: string) => boolean, partner?: () => string, mobile?: boolean}} opts
 *   onShare returns whether the line was sent; partner returns the buddy id ("" falls back to Pikachu)
 */
export function createTaiko({ volume = () => 0.8, onHit = () => {}, onClose = () => {}, onShare = () => false, partner = () => "", mobile = false } = {}) {
  const root = Object.assign(document.createElement("div"), { id: "taiko", hidden: true });
  root.innerHTML = `
    <div class="cab" role="dialog" aria-label="taiko">
      <header><b>taiko</b><span class="song" aria-live="polite"></span><button type="button" class="close" aria-label="close">×</button></header>
      <div class="screen">
        <canvas></canvas>
        <div class="actions" hidden><p class="sr" aria-live="polite"></p><button type="button" class="retry">↻ play again</button><button type="button" class="share">share score in chat</button></div>
      </div>
      <footer>${mobile ? "tap the middle of the drum for <i class='don'>red</i>, its edge for <i class='ka'>blue</i>" : "<kbd>F</kbd><kbd>J</kbd> middle <i class='don'>red</i> · <kbd>D</kbd><kbd>K</kbd> edge <i class='ka'>blue</i> · <kbd>Esc</kbd> leave"}</footer>
    </div>`;
  document.body.append(root);
  const canvas = root.querySelector("canvas");
  const songLabel = root.querySelector(".song");
  const actions = root.querySelector(".actions");
  const shareBtn = root.querySelector(".share");
  const retryBtn = root.querySelector(".retry");
  const summary = root.querySelector(".actions .sr"); // the result for screen readers: the canvas has no text
  const view = createTaikoView(canvas);
  root.querySelector(".close").addEventListener("click", () => close(true));
  // not mid-song: on a phone the margin around the cabinet is easy to hit while drumming
  root.addEventListener("pointerdown", (e) => e.target === root && phase !== "play" && close(true));

  const readBest = (song) => {
    try {
      return Number(localStorage.getItem(bestKey(song))) || 0;
    } catch {
      return 0;
    }
  };
  let selected = 0;
  try {
    selected = Math.max(0, SONGS.findIndex((s) => s.id === localStorage.getItem(SONG_KEY)));
  } catch {}
  const noteCounts = SONGS.map((s) => buildSong(s).notes.length);
  const bests = SONGS.map(readBest);

  let sound = null;
  let open = false;
  let phase = "title"; // title | play | result
  let play = null;
  let stats = null;
  let newBest = false;
  let shared = false;
  let buddy = buddyMeta("pikachu");
  let raf = 0,
    timer = 0;

  new ResizeObserver(() => open && view.layout()).observe(canvas);

  // Notes are judged on the audio clock minus the output latency, and the song is scheduled a little
  // ahead of it, so timing doesn't depend on frame rate.
  const latency = () => (sound ? sound.ctx.outputLatency || sound.ctx.baseLatency || 0 : 0);
  const now = () => (play ? sound.ctx.currentTime - play.start - latency() : 0);
  function schedule() {
    if (!play) return;
    const horizon = sound.ctx.currentTime + 0.25;
    while (play.next < play.events.length && play.start + play.events[play.next].t < horizon) {
      const e = play.events[play.next++];
      sound.play(e, play.start + e.t);
    }
  }

  function setLabel() {
    const s = SONGS[selected];
    songLabel.textContent = `♪ ${s.title} · ${s.level} · ${s.bpm} bpm`;
  }
  function choose(i) {
    selected = (i + SONGS.length) % SONGS.length;
    try {
      localStorage.setItem(SONG_KEY, SONGS[selected].id);
    } catch {}
    setLabel();
  }
  function toTitle() {
    stop();
    phase = "title";
    actions.hidden = true;
  }

  function wakeSound() {
    sound ??= createSound();
    sound.setVolume(volume());
    sound.ctx.resume();
  }

  function start() {
    wakeSound();
    sound.cut();
    sound.newBus();
    const song = SONGS[selected];
    const built = buildSong(song);
    play = { song, ...built, notes: built.notes.map((n) => ({ ...n, state: 0 })), next: 0, start: sound.ctx.currentTime + 0.35 };
    stats = { score: 0, combo: 0, maxCombo: 0, good: 0, ok: 0, miss: 0, energy: 1, failed: false };
    newBest = false;
    shared = false;
    actions.hidden = true;
    view.reset();
    phase = "play";
    setLabel();
    sound.vinyl(true);
    clearInterval(timer);
    timer = setInterval(schedule, 25);
    schedule();
  }
  function stop() {
    clearInterval(timer);
    timer = 0;
    sound?.vinyl(false);
    sound?.cut();
  }
  /** @param {boolean} [failed] the partner ran out of energy: no best score */
  function finish(failed = false) {
    if (phase !== "play") return;
    stats.failed = failed;
    stats.acc = accuracy(stats);
    stats.rank = rankOf(stats.acc);
    stats.fullCombo = !failed && stats.miss === 0 && stats.combo === play.notes.length;
    const i = SONGS.indexOf(play.song);
    stop();
    if (failed) {
      // a falling phrase instead of an abrupt cut
      sound.newBus();
      const at = sound.ctx.currentTime + 0.05;
      [SCALE[4], SCALE[2], SCALE[1], SCALE[0]].forEach((m, k) => sound.play({ voice: "keys", m, dur: k === 3 ? 0.9 : 0.25 }, at + k * 0.2));
    }
    if (!failed && stats.score > bests[i]) {
      newBest = true;
      bests[i] = stats.score;
      try {
        localStorage.setItem(bestKey(play.song), String(stats.score));
      } catch {}
    }
    phase = "result";
    shareBtn.disabled = false;
    shareBtn.textContent = "share score in chat";
    retryBtn.textContent = failed ? "↻ try again" : "↻ play again";
    actions.hidden = false;
    summary.textContent = `${play.song.title}: ${failed ? `${buddy.label} got tired` : `rank ${stats.rank}`}, ${stats.score} points, ${Math.round(stats.acc * 100)}% accuracy, max combo ${stats.maxCombo}`;
    if (!failed && (stats.rank === "S" || stats.fullCombo)) view.cheer("result");
  }
  shareBtn.addEventListener("click", () => {
    shareBtn.blur();
    if (shared || phase !== "result") return;
    if (!onShare(shareText(play.song, stats, buddy.label))) return void (shareBtn.textContent = "chat is not available");
    shared = true;
    shareBtn.disabled = true;
    shareBtn.textContent = "shared ✓";
  });
  retryBtn.addEventListener("click", () => {
    if (phase !== "result") return;
    retryBtn.blur();
    start();
  });
  for (const b of [shareBtn, retryBtn]) b.addEventListener("pointerdown", (e) => e.stopPropagation());

  function judge(kind, side) {
    const t = now();
    view.struck(kind, side);
    sound.hit(kind);
    onHit(kind);
    // notes already past their window are misses first, or a hit could jump ahead of them between frames
    for (const m of play.notes) if (m.state === 0 && t - m.t > OK) miss(m);
    if (phase !== "play") return;
    const n = play.notes.find((n) => n.state === 0 && n.t > t - OK);
    if (!n || Math.abs(n.t - t) > OK) return;
    if (n.kind !== kind) return miss(n);
    const good = Math.abs(n.t - t) <= GOOD;
    n.state = 1;
    stats.combo++;
    stats.maxCombo = Math.max(stats.maxCombo, stats.combo);
    stats[good ? "good" : "ok"]++;
    stats.energy = drain(stats.energy, good ? "good" : "ok");
    stats.score += points(good, stats.combo);
    view.judged(good ? "good" : "ok", kind);
    if (stats.combo % 25 === 0) view.cheer("drum");
    else if (stats.combo % 10 === 0) view.hop();
  }
  function miss(n) {
    if (phase !== "play") return;
    n.state = 2;
    stats.miss++;
    stats.combo = 0;
    stats.energy = drain(stats.energy, "miss");
    view.judged("miss", n.kind);
    if (stats.energy <= 0) finish(true);
  }

  // off a song a drum hit only sounds: songs start with space, a song card or the retry button
  function press(kind, side) {
    if (phase === "play") return judge(kind, side);
    wakeSound();
    sound.hit(kind);
    view.struck(kind, side);
    onHit(kind);
  }
  function onKey(e) {
    if (!open || e.ctrlKey || e.metaKey || e.altKey) return;
    e.stopImmediatePropagation();
    const k = e.key.toLowerCase();
    if (k === "escape") {
      e.preventDefault();
      return phase === "title" ? close(true) : toTitle();
    }
    if (e.repeat) return;
    if (phase === "title" && (k === "arrowleft" || k === "arrowright" || k === "a" || k === "s" || k === "1" || k === "2")) {
      e.preventDefault();
      return choose(k === "1" ? 0 : k === "2" ? 1 : selected + (k === "arrowleft" || k === "a" ? -1 : 1));
    }
    if (KEYS[k]) return e.preventDefault(), press(KEYS[k], SIDE[k]);
    if (k === " " && e.target instanceof HTMLButtonElement) return; // a focused button keeps its own space
    if (k === " " && phase !== "play") e.preventDefault(), start();
  }
  addEventListener("keydown", onKey, true);
  // a hidden tab throttles the scheduler and the frames: the song can't go on, and coming back would
  // count every passed note as a miss
  document.addEventListener("visibilitychange", () => document.hidden && phase === "play" && toTitle());
  canvas.addEventListener("pointerdown", (e) => {
    const r = canvas.getBoundingClientRect();
    const x = e.clientX - r.left,
      y = e.clientY - r.top;
    if (phase === "title") {
      const i = view.songAt(x, y, SONGS.length);
      if (i >= 0) {
        // with a mouse the first click chooses, a second one plays; a tap plays at once
        if (i !== selected && !mobile) return choose(i);
        choose(i);
        return start();
      }
    }
    const hit = view.drumAt(x, y);
    if (hit) press(hit.kind, hit.side);
  });

  let last = performance.now();
  function frame() {
    raf = requestAnimationFrame(frame);
    const ms = performance.now();
    const dt = Math.min(0.05, (ms - last) / 1000);
    last = ms;
    const t = phase === "play" ? now() : 0;
    if (phase === "play") {
      for (const n of play.notes) if (n.state === 0 && t - n.t > OK) miss(n);
      if (phase === "play" && t > play.length) finish();
    }
    const song = SONGS[selected];
    view.frame(
      {
        phase,
        t,
        beatFrac: phase === "play" ? (((t / play.beat) % 1) + 1) % 1 : 0,
        songs: SONGS.map((s, i) => ({ title: s.title, level: s.level, bpm: s.bpm, notes: noteCounts[i], best: bests[i] })),
        selected,
        song: play && phase !== "title" ? { title: play.song.title, level: play.song.level, bpm: play.song.bpm, beat: play.beat, length: play.length, lead: play.lead, bars: play.bars, notes: play.notes } : null,
        stats,
        best: Math.max(bests[SONGS.indexOf(play && phase !== "title" ? play.song : song)], stats?.score ?? 0),
        newBest,
        partner: { id: buddy.id, name: buddy.label },
        mobile,
      },
      dt,
    );
  }

  function show() {
    if (open) return;
    open = true;
    root.hidden = false;
    phase = "title";
    stats = null;
    play = null;
    actions.hidden = true;
    buddy = buddyMeta(partner()) ?? buddyMeta("pikachu");
    setLabel();
    view.layout();
    last = performance.now();
    frame();
  }
  /** @param {boolean} [byUser] Esc or ×, as opposed to the game pausing */
  function close(byUser = false) {
    if (!open) return;
    open = false;
    root.hidden = true;
    cancelAnimationFrame(raf);
    stop();
    play = null;
    sound?.ctx.suspend();
    phase = "title";
    onClose(byUser);
  }
  if (import.meta.env.DEV) window.__taiko = { now, notes: () => play?.notes, press, phase: () => phase, choose, finish: (failed) => finish(failed), stats: () => stats };
  return { open: show, close, isOpen: () => open };
}
