// The café's sounds, made in code with Web Audio (no files), quiet under the radio: the espresso machine
// hissing while the barista makes coffee, and a cup's clink when you get yours. Only inside the café,
// following the radio's mute and volume; silent while the game is paused or the tab is hidden.
// Browsers only start audio after a click or a key on the page.

const LEVEL = 0.35; // at the radio's full volume

export function createCafeSound() {
  let ctx = null, master = null, noise = null, hiss = null, active = false;
  // the audio context, once the page has had a click or a key (null until then)
  function ready() {
    if (ctx) {
      if (ctx.state === "suspended") ctx.resume().catch(() => {});
      return true;
    }
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return false;
    try {
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = 0;
      master.connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    } catch {
      ctx = null;
      return false;
    }
    return true;
  }
  // the machine's hiss: filtered noise on a loop, faded in and out
  function setBrewing(on) {
    if (on && !hiss) {
      const src = ctx.createBufferSource();
      src.buffer = noise;
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = "highpass";
      f.frequency.value = 2500;
      f.Q.value = 0.7;
      const g = ctx.createGain();
      const t = ctx.currentTime;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.07, t + 0.6);
      src.connect(f).connect(g).connect(master);
      src.start();
      hiss = { src, g };
    } else if (!on && hiss) {
      const { src, g } = hiss;
      const t = ctx.currentTime;
      g.gain.cancelScheduledValues(t);
      g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      src.stop(t + 0.55);
      hiss = null;
    }
  }
  // A hidden tab draws no frames, so update() would never hear it should be quiet: the tab says so
  // itself. Everything stops at once; the next frame, with the tab back, starts it again.
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden || !ctx) return;
    active = false;
    setBrewing(false);
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setValueAtTime(0, ctx.currentTime);
  });
  return {
    /** Every frame. @param {{active: boolean, muted: boolean, volume: number, brewing: boolean}} o volume 0..100 (the radio's) */
    update({ active: on, muted, volume, brewing }) {
      if (!on && !ctx) return;
      if (!ready()) return;
      active = on;
      master.gain.setTargetAtTime(on && !muted ? LEVEL * (volume / 100) : 0, ctx.currentTime, 0.3);
      setBrewing(on && brewing);
    },
    /** A cup set down on the counter: two short high pings. */
    clink() {
      if (!active || !ready()) return;
      const t = ctx.currentTime;
      for (const [freq, at] of [[2600, 0], [3300, 0.09]]) {
        const o = ctx.createOscillator();
        const g = ctx.createGain();
        o.frequency.value = freq;
        g.gain.setValueAtTime(0.0001, t + at);
        g.gain.exponentialRampToValueAtTime(0.15, t + at + 0.005);
        g.gain.exponentialRampToValueAtTime(0.0001, t + at + 0.35);
        o.connect(g).connect(master);
        o.start(t + at);
        o.stop(t + at + 0.4);
      }
    },
  };
}
