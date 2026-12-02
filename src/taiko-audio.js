/** Taiko's sound, synthesized with WebAudio: the backing and the player's drum. */
const midiHz = (m) => 440 * 2 ** ((m - 69) / 12);

export function createSound() {
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const master = ctx.createGain();
  const comp = Object.assign(ctx.createDynamicsCompressor(), {});
  comp.threshold.value = -10;
  comp.ratio.value = 4;
  master.connect(comp).connect(ctx.destination);
  const music = ctx.createGain();
  music.gain.value = 0.55;
  const warm = Object.assign(ctx.createBiquadFilter(), { type: "lowpass" });
  warm.frequency.value = 2600;
  music.connect(warm).connect(master);
  // each song plays into its own bus, so cutting a song also silences notes already scheduled
  let bus = music;
  const newBus = () => {
    bus = ctx.createGain();
    bus.connect(music);
  };
  const cut = () => {
    if (bus === music) return;
    const old = bus;
    old.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
    setTimeout(() => old.disconnect(), 200);
    bus = music;
  };
  const drum = ctx.createGain();
  drum.gain.value = 0.9;
  drum.connect(master);

  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const nd = noise.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  const vinyl = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
  const vd = vinyl.getChannelData(0);
  for (let i = 0; i < vd.length; i++) vd[i] = (Math.random() * 2 - 1) * 0.03 + (Math.random() < 0.0003 ? (Math.random() * 2 - 1) * 0.6 : 0);

  const gain = (out) => {
    const g = ctx.createGain();
    g.connect(out);
    return g;
  };
  const env = (g, t, peak, attack, decay) => {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  };
  const osc = (type, hz, t, dur, out) => {
    const o = Object.assign(ctx.createOscillator(), { type });
    o.frequency.setValueAtTime(hz, t);
    o.connect(out);
    o.start(t);
    o.stop(t + dur + 0.05);
    return o;
  };
  const burst = (t, dur, filter, hz, peak, out, q = 1) => {
    const s = Object.assign(ctx.createBufferSource(), { buffer: noise });
    const f = Object.assign(ctx.createBiquadFilter(), { type: filter });
    f.frequency.value = hz;
    f.Q.value = q;
    const g = gain(out);
    env(g, t, peak, 0.002, dur);
    s.connect(f).connect(g);
    s.start(t, Math.random() * 0.5);
    s.stop(t + dur + 0.05);
  };

  const voices = {
    pad({ t, notes, dur }) {
      for (const m of notes)
        for (const cents of [-6, 6]) {
          const g = gain(bus);
          g.gain.setValueAtTime(0.0001, t);
          g.gain.exponentialRampToValueAtTime(0.028, t + 0.3);
          g.gain.setValueAtTime(0.028, t + Math.max(0.3, dur - 0.25));
          g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.3);
          osc("triangle", midiHz(m), t, dur + 0.3, g).detune.value = cents;
        }
    },
    bass({ t, m, dur }) {
      const g = gain(bus);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.32, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.12, t + dur * 0.5);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc("sine", midiHz(m), t, dur, g);
      const h = gain(bus); // the octave up makes the bass audible on phone speakers
      env(h, t, 0.06, 0.005, 0.08);
      osc("triangle", midiHz(m) * 2, t, 0.1, h);
    },
    keys({ t, m, dur }) {
      const len = Math.max(0.35, dur + 0.25);
      const g = gain(bus);
      env(g, t, 0.11, 0.006, len);
      osc("sine", midiHz(m), t, len, g);
      const h = gain(bus);
      env(h, t, 0.035, 0.003, 0.22);
      osc("sine", midiHz(m) * 2, t, 0.3, h);
      const tine = gain(bus);
      env(tine, t, 0.012, 0.002, 0.06);
      osc("triangle", midiHz(m) * 4, t, 0.08, tine);
    },
    hat({ t, vel = 0.04 }) {
      burst(t, 0.03, "highpass", 7500, vel, bus);
    },
    stick({ t }) {
      const g = gain(bus);
      env(g, t, 0.22, 0.001, 0.05);
      osc("square", 1500, t, 0.06, g);
    },
  };
  const hits = {
    don(t = ctx.currentTime) {
      const g = gain(drum);
      env(g, t, 0.9, 0.002, 0.32);
      const o = osc("sine", 150, t, 0.36, g);
      o.frequency.exponentialRampToValueAtTime(68, t + 0.14);
      const b = gain(drum);
      env(b, t, 0.25, 0.001, 0.05);
      osc("triangle", 260, t, 0.06, b).frequency.exponentialRampToValueAtTime(140, t + 0.05);
      burst(t, 0.05, "lowpass", 700, 0.3, drum);
    },
    ka(t = ctx.currentTime) {
      burst(t, 0.035, "bandpass", 2400, 0.55, drum, 4);
      const g = gain(drum);
      env(g, t, 0.22, 0.001, 0.045);
      osc("triangle", 1100, t, 0.06, g);
      const h = gain(drum);
      env(h, t, 0.08, 0.001, 0.03);
      osc("sine", 1650, t, 0.05, h);
    },
  };
  let crackle = null;
  return {
    ctx,
    hit: (kind) => hits[kind](),
    play: (e, when) => voices[e.voice]({ ...e, t: when }),
    newBus,
    cut,
    // immediate, so a muted game is silent from its very first hit
    setVolume(v) {
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.setValueAtTime(v, ctx.currentTime);
    },
    vinyl(on) {
      crackle?.stop();
      crackle = null;
      if (!on) return;
      crackle = Object.assign(ctx.createBufferSource(), { buffer: vinyl, loop: true });
      crackle.connect(music);
      crackle.start();
    },
  };
}
