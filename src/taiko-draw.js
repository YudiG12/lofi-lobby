/**
 * Taiko's screen: draws the state src/taiko.js passes to `frame(state, dt)` every frame; no game rules.
 * - phase: "title" | "play" | "result"; t: song clock in seconds; beatFrac: 0..1 through the beat
 * - songs, selected: the title screen's choice
 * - song.notes[].state: 0 coming, 1 hit, 2 missed; song.lead: when the first note's bar starts
 * - stats: score, combo, counts, acc, rank, fullCombo, energy (0..1), failed
 * - best, newBest, partner: { id, name } (src/buddies.js), mobile
 */
import { buddyMeta } from "./buddies.js";

export const COL = { don: "#f0563c", ka: "#5ab4ff", good: "#ffc95a", ok: "#F2F2F5", miss: "#8a8ea3", ink: "#1b1b24", gold: "#ffc95a" };
const APPROACH = 1.7; // seconds from the lane's right end to the target
const CREAM = "#f4ead2";
const LACQUER = "#8c2a22";
const DIM = "#9a9db0";
// height of the HTML buttons over the result (taiko.css: .actions)
const ACTIONS_H = 66;
const PIXEL = "'Pixelify Sans', Silkscreen";
const BALL_WHITE = "#f4f1ea";
const GREAT_BLUE = "#3f86e0";
const GREAT_RED = "#e8473c";
const TICK = 1000 / 60; // sprite sheet durations are in 60 fps ticks
const FOOT = 7; // buddy frames are centered on the body: the feet sit ~7px below the middle

// reduced motion drops the decoration (confetti, the lane's flash), never the notes
const calm = matchMedia("(prefers-reduced-motion: reduce)");

/** @param {HTMLCanvasElement} canvas */
export function createTaikoView(canvas) {
  const c = canvas.getContext("2d");
  const fx = { energy: 1, hopAt: -9, judge: null, drum: { "-1don": -9, "1don": -9, "-1ka": -9, "1ka": -9 }, flying: [], bursts: [], confetti: [], lane: { at: -9, kind: "don" } };
  const petals = Array.from({ length: 14 }, (_, i) => ({ x: Math.random(), y: Math.random(), s: 0.6 + Math.random() * 0.8, p: i }));
  const stars = Array.from({ length: 34 }, (_, i) => ({ x: Math.random(), y: Math.random() * 0.6, p: i * 1.7, big: i % 7 === 0 }));
  let s = null;
  let shown = { phase: "", at: 0 }; // for easing a phase in

  let W = 0,
    H = 0,
    L = null,
    sky = null; // the static background, repainted only on resize
  function layout() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    const r = canvas.getBoundingClientRect();
    W = r.width;
    H = r.height;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const narrow = W < 560;
    if (narrow) {
      const laneY = H * 0.3;
      const dr = Math.min(W * 0.28, H * 0.2, 110);
      L = { narrow, laneY, laneH: 70, x0: 8, x1: W - 8, target: 52, drum: { x: W / 2, y: H * 0.72, r: dr } };
      // the energy box goes up by the score: under the lane the drum sticks need the room
      L.partner = { x: Math.max(28, L.drum.x - L.drum.r - 36), feet: L.drum.y + L.drum.r * 0.95, scale: 1.5 };
      L.energy = { x: 12, y: 52, w: Math.min(210, W - 178) };
    } else {
      const dr = Math.min(58, H * 0.19);
      const laneY = H * 0.56;
      L = { narrow, laneY, laneH: 76, x0: 28 + dr * 2 + 14, x1: W - 14, drum: { x: 28 + dr, y: laneY, r: dr } };
      L.target = L.x0 + 46;
      L.partner = { x: L.drum.x, feet: H - 14, scale: 2 };
      L.energy = { x: L.x0, y: laneY + L.laneH / 2 + 16, w: 210 };
    }
    sky = paintSky(dpr);
  }

  // shared by drawing and by hit-testing taps
  function songCards(n) {
    const gap = 16;
    let left, right, top, bottom;
    if (L.narrow) {
      (left = 12), (right = W - 12), (top = 76), (bottom = L.drum.y - L.drum.r - 34);
    } else {
      (left = L.x0), (right = L.x1), (top = 78), (bottom = H - 50);
    }
    const w = Math.min(230, (right - left - (n - 1) * gap) / n),
      h = Math.max(84, Math.min(L.narrow ? 112 : 126, bottom - top));
    const y = Math.round((top + bottom) / 2 - h / 2);
    const x0 = (left + right) / 2 - (n * w + (n - 1) * gap) / 2;
    return Array.from({ length: n }, (_, i) => ({ x: Math.round(x0 + i * (w + gap)), y, w: Math.round(w), h: Math.round(h) }));
  }

  const noteX = (t, tn) => L.target + ((tn - t) / APPROACH) * (L.x1 - L.target);
  const ease = (k) => 1 - (1 - Math.min(1, Math.max(0, k))) ** 3;
  function circle(x, y, r, fill) {
    c.beginPath();
    c.arc(x, y, Math.max(0, r), 0, Math.PI * 2);
    c.fillStyle = fill;
    c.fill();
  }
  function disc(x, y, r, fill, ring = "#F2F2F5") {
    circle(x, y, r + 3, COL.ink);
    circle(x, y, r, ring);
    circle(x, y, r - 3, fill);
    circle(x - r * 0.3, y - r * 0.32, r * 0.22, "rgba(255,255,255,.35)");
  }
  // don: Poké Ball, ka: Great Ball; its red marks tell them apart without relying on colour
  function note(x, y, kind, k = 1) {
    const r = 19 * k;
    x = Math.round(x);
    y = Math.round(y);
    circle(x, y, r + 3, COL.ink);
    c.save();
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.clip();
    c.fillStyle = BALL_WHITE;
    c.fillRect(x - r, y, r * 2, r);
    c.fillStyle = kind === "don" ? COL.don : GREAT_BLUE;
    c.fillRect(x - r, y - r, r * 2, r);
    if (kind === "ka") {
      c.fillStyle = GREAT_RED;
      for (const side of [-1, 1]) {
        c.beginPath();
        c.moveTo(x + side * r * 0.28, y - r);
        c.lineTo(x + side * r * 1.05, y - r * 0.55);
        c.lineTo(x + side * r * 1.05, y - r * 0.2);
        c.lineTo(x + side * r * 0.5, y - r);
        c.fill();
      }
    }
    c.fillStyle = "rgba(255,255,255,.3)";
    c.fillRect(x - r * 0.62, y - r * 0.7, r * 0.3, r * 0.3);
    c.fillStyle = "rgba(0,0,0,.12)";
    c.fillRect(x - r, y + r * 0.55, r * 2, r * 0.45);
    c.restore();
    const band = Math.max(2, Math.round(3.2 * k));
    c.fillStyle = COL.ink;
    c.fillRect(x - r, y - band / 2, r * 2, band);
    circle(x, y, r * 0.36 + 1, COL.ink);
    circle(x, y, r * 0.28, BALL_WHITE);
    circle(x, y, r * 0.14, "rgba(0,0,0,.12)");
  }
  function text(str, x, y, size, col, align = "center", font = "Silkscreen", shadow = COL.ink) {
    c.font = `${size}px ${font}, monospace`;
    c.textAlign = align;
    c.textBaseline = "middle";
    if (shadow) {
      c.fillStyle = shadow;
      c.fillText(str, x + Math.max(1, Math.round(size / 10)), y + Math.max(1, Math.round(size / 10)));
    }
    c.fillStyle = col;
    c.fillText(str, x, y);
  }
  function small(str, x, y, col = DIM, align = "center", size = 9) {
    c.font = `${size}px Silkscreen, monospace`;
    c.textAlign = align;
    c.textBaseline = "middle";
    c.fillStyle = col;
    c.fillText(str, x, y);
  }
  function panel(x, y, w, h, { fill = "#15111f", border = "rgba(255,201,90,.55)", band = null, bandH = 0 } = {}) {
    c.fillStyle = "rgba(0,0,0,.35)";
    c.fillRect(x + 4, y + 5, w, h);
    c.fillStyle = fill;
    c.fillRect(x, y, w, h);
    if (band) {
      c.fillStyle = band;
      c.fillRect(x, y, w, bandH);
      c.fillStyle = "rgba(0,0,0,.25)";
      c.fillRect(x, y + bandH, w, 2);
    }
    c.strokeStyle = border;
    c.lineWidth = 2;
    c.strokeRect(x + 1, y + 1, w - 2, h - 2);
    c.strokeStyle = "rgba(255,255,255,.06)";
    c.lineWidth = 1;
    c.strokeRect(x + 4.5, y + 4.5, w - 9, h - 9);
  }

  function paintSky(dpr) {
    const cv = document.createElement("canvas");
    cv.width = Math.max(1, Math.round(W * dpr));
    cv.height = Math.max(1, Math.round(H * dpr));
    const g = cv.getContext("2d");
    g.scale(dpr, dpr);
    const grad = g.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, "#151129");
    grad.addColorStop(0.55, "#251a3c");
    grad.addColorStop(1, "#3a2340");
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);
    const haze = g.createRadialGradient(W * 0.6, H * 1.05, 10, W * 0.6, H * 1.05, Math.max(W, H) * 0.7);
    haze.addColorStop(0, "rgba(255,150,90,.22)");
    haze.addColorStop(1, "rgba(255,150,90,0)");
    g.fillStyle = haze;
    g.fillRect(0, 0, W, H);
    const mx = L.narrow ? 34 : W - 200, // clear of the score and the lane
      my = 66;
    const mg = g.createRadialGradient(mx, my, 4, mx, my, 46);
    mg.addColorStop(0, "rgba(255,240,200,.18)");
    mg.addColorStop(1, "rgba(255,240,200,0)");
    g.fillStyle = mg;
    g.fillRect(mx - 50, my - 50, 100, 100);
    g.fillStyle = "#f3e6c4";
    g.beginPath();
    g.arc(mx, my, 13, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#e2d2aa";
    g.fillRect(mx - 5, my - 3, 4, 3);
    g.fillRect(mx + 3, my + 4, 3, 3);
    const base = H - 4;
    let x = -10,
      i = 0;
    while (x < W + 10) {
      const w = 46 + ((i * 37) % 30),
        h = 18 + ((i * 53) % 16);
      g.fillStyle = "#130d1d";
      g.fillRect(x + 4, base - h, w - 8, h);
      g.beginPath();
      g.moveTo(x, base - h);
      g.lineTo(x + w / 2, base - h - 10);
      g.lineTo(x + w, base - h);
      g.fill();
      g.fillStyle = "rgba(255,180,90,.45)";
      g.fillRect(x + 8, base - h + 5, w - 16, 4);
      g.fillStyle = i % 2 ? "rgba(224,83,61,.7)" : "rgba(242,176,74,.7)";
      g.fillRect(x + w / 2 - 2, base - h - 2, 4, 5);
      x += w + 6;
      i++;
    }
    const tx = W * 0.84,
      th = 46;
    g.fillStyle = "#1a1020";
    g.fillRect(tx - 18, base - th, 4, th);
    g.fillRect(tx + 14, base - th, 4, th);
    g.fillRect(tx - 26, base - th - 6, 52, 5);
    g.fillRect(tx - 20, base - th + 6, 40, 3);
    g.fillRect(tx - 2, base - th, 4, 8);
    g.fillStyle = "#130d1d";
    g.fillRect(0, base, W, 4);
    return cv;
  }

  function drawBackground(ms) {
    if (sky) c.drawImage(sky, 0, 0, W, H);
    for (const st of stars) {
      const a = 0.25 + 0.3 * (0.5 + 0.5 * Math.sin(ms / 1600 + st.p));
      c.fillStyle = `rgba(242,235,210,${a.toFixed(2)})`;
      const sz = st.big ? 2 : 1;
      c.fillRect(Math.round(st.x * W), Math.round(st.y * H), sz, sz);
    }
    c.fillStyle = "rgba(255,170,190,.3)";
    for (const p of petals) {
      const x = ((p.x * W + ms * 0.012 * p.s + Math.sin(ms / 900 + p.p) * 12) % (W + 20)) - 10;
      const y = ((p.y * H + ms * 0.02 * p.s) % (H + 20)) - 10;
      c.fillRect(Math.round(x), Math.round(y), 4 * p.s, 3 * p.s);
    }
    const n = Math.max(4, Math.floor(W / 120));
    const sag = (u) => 10 + Math.sin(u * Math.PI) * 12;
    c.strokeStyle = "rgba(255,255,255,.16)";
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(0, sag(0));
    for (let i = 1; i <= 24; i++) c.lineTo((i / 24) * W, sag(i / 24));
    c.stroke();
    const glow = s.phase === "play" ? 1 - s.beatFrac : 0.35;
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n;
      c.save();
      c.translate(Math.round(u * W), Math.round(sag(u)));
      c.rotate(Math.sin(ms / 1100 + i * 1.3) * 0.07);
      const lg = c.createRadialGradient(0, 15, 2, 0, 15, 30);
      lg.addColorStop(0, `rgba(255,170,90,${(0.2 + glow * 0.16).toFixed(3)})`);
      lg.addColorStop(1, "rgba(255,170,90,0)");
      c.fillStyle = lg;
      c.fillRect(-30, -15, 60, 60);
      c.fillStyle = COL.ink;
      c.fillRect(-1, 0, 2, 4);
      c.fillRect(-6, 3, 12, 3);
      c.fillRect(-6, 25, 12, 3);
      c.fillStyle = i % 2 ? "#e0533d" : "#f2b04a";
      c.fillRect(-9, 7, 18, 17);
      c.fillRect(-8, 6, 16, 19);
      c.fillStyle = "rgba(255,240,200,.35)";
      c.fillRect(-4, 9, 8, 13);
      c.fillStyle = "rgba(0,0,0,.18)";
      for (const ry of [11, 15, 19]) c.fillRect(-9, ry, 18, 1);
      c.fillStyle = i % 2 ? "#b03a2a" : "#c98a2e";
      c.fillRect(-1, 28, 2, 4);
      c.restore();
    }
  }

  function drawLane() {
    const { laneY: y, laneH: h, x0, x1, target } = L;
    const song = s.phase === "play" ? s.song : null;
    const t = s.t;
    c.fillStyle = "#3a1410";
    c.fillRect(x0 - 3, y - h / 2 - 6, x1 - x0 + 6, h + 12);
    c.fillStyle = "rgba(10,8,18,.92)";
    c.fillRect(x0, y - h / 2, x1 - x0, h);
    c.fillStyle = "rgba(255,255,255,.035)";
    c.fillRect(x0, y - h / 2, target + 30 - x0, h);
    c.fillStyle = "rgba(255,255,255,.04)";
    c.fillRect(x0, y - 1, x1 - x0, 2);
    const flash = Math.max(0, 1 - (performance.now() - fx.lane.at) / 160);
    if (flash) {
      c.fillStyle = fx.lane.kind === "don" ? `rgba(240,86,60,${flash * 0.16})` : `rgba(90,180,255,${flash * 0.16})`;
      c.fillRect(x0, y - h / 2, x1 - x0, h);
    }
    c.fillStyle = "#c99a3e";
    c.fillRect(x0 - 3, y - h / 2 - 6, x1 - x0 + 6, 2);
    c.fillRect(x0 - 3, y + h / 2 + 4, x1 - x0 + 6, 2);
    c.fillStyle = "rgba(201,154,62,.35)";
    c.fillRect(x0, y - h / 2 - 1, x1 - x0, 1);
    c.fillRect(x0, y + h / 2, x1 - x0, 1);
    if (song)
      for (const bt of song.bars) {
        const x = noteX(t, bt);
        if (x < target - 2 || x > x1) continue;
        c.fillStyle = "rgba(255,255,255,.12)";
        c.fillRect(Math.round(x), y - h / 2, 2, h);
      }
    const pulse = song ? 1 + 0.08 * Math.max(0, 1 - s.beatFrac * 3) : 1;
    circle(target, y, 24, "rgba(255,255,255,.05)");
    c.lineWidth = 3;
    c.strokeStyle = "rgba(255,255,255,.55)";
    c.beginPath();
    c.arc(target, y, 24 * pulse, 0, Math.PI * 2);
    c.stroke();
    c.lineWidth = 2;
    c.strokeStyle = "rgba(255,255,255,.18)";
    c.beginPath();
    c.arc(target, y, 15, 0, Math.PI * 2);
    c.stroke();
    fx.bursts = fx.bursts.filter((b) => performance.now() - b.at < 260);
    for (const b of fx.bursts) {
      const k = (performance.now() - b.at) / 260;
      c.strokeStyle = b.good ? `rgba(255,201,90,${1 - k})` : `rgba(242,242,245,${1 - k})`;
      c.lineWidth = 4 * (1 - k) + 1;
      c.beginPath();
      c.arc(target, y, 24 + k * 22, 0, Math.PI * 2);
      c.stroke();
    }
    if (!song) return;
    // drawn back to front so the next note is on top
    c.save();
    c.beginPath();
    c.rect(x0, y - h / 2, x1 - x0, h);
    c.clip();
    for (let i = song.notes.length - 1; i >= 0; i--) {
      const n = song.notes[i];
      if (n.state === 1) continue;
      const x = noteX(t, n.t);
      if (x > x1 + 30 || x < x0 - 30) continue;
      c.globalAlpha = n.state === 2 ? 0.35 : 1;
      note(x, y + (n.state === 2 ? Math.min(14, (t - n.t) * 40) : 0), n.kind);
    }
    c.restore();
    c.globalAlpha = 1;
  }

  function drawDrum() {
    const { x, y, r } = L.drum;
    const ms = performance.now();
    const hitK = (side) => Math.max(0, 1 - (ms - Math.max(fx.drum[`${side}don`], fx.drum[`${side}ka`])) / 140);
    for (const side of [-1, 1]) {
      const k = hitK(side);
      const tip = { x: x + side * r * (0.75 - 0.3 * k), y: y - r * (0.9 - 0.55 * k) };
      const end = { x: x + side * r * 1.35, y: y - r * (1.55 - 0.35 * k) };
      c.lineCap = "round";
      c.strokeStyle = COL.ink;
      c.lineWidth = Math.max(6, r * 0.14);
      c.beginPath();
      c.moveTo(end.x, end.y);
      c.lineTo(tip.x, tip.y);
      c.stroke();
      c.strokeStyle = "#e8d6a8";
      c.lineWidth = Math.max(3, r * 0.09);
      c.stroke();
      c.strokeStyle = "#b8312a";
      c.beginPath();
      c.moveTo(end.x, end.y);
      c.lineTo(end.x + (tip.x - end.x) * 0.2, end.y + (tip.y - end.y) * 0.2);
      c.stroke();
      c.lineCap = "butt";
    }
    circle(x, y + 5, r + 8, "rgba(0,0,0,.3)");
    circle(x, y, r + 6, COL.ink);
    c.save();
    c.beginPath();
    c.arc(x, y, r + 2, 0, Math.PI * 2);
    c.clip();
    c.fillStyle = "#d8402e";
    c.fillRect(x - r - 2, y - r - 2, r * 2 + 4, r + 2);
    c.fillStyle = BALL_WHITE;
    c.fillRect(x - r - 2, y, r * 2 + 4, r + 2);
    c.fillStyle = "rgba(255,255,255,.22)";
    c.fillRect(x - r * 0.8, y - r * 0.86, r * 0.34, r * 0.12);
    c.fillStyle = "rgba(0,0,0,.1)";
    c.fillRect(x - r - 2, y + r * 0.6, r * 2 + 4, r);
    c.fillStyle = COL.ink;
    c.fillRect(x - r - 2, y - Math.round(r * 0.09), r * 2 + 4, Math.round(r * 0.18));
    c.restore();
    const head = r * 0.78;
    circle(x, y, head + Math.max(3, r * 0.07), COL.ink);
    const hg = c.createRadialGradient(x - head * 0.3, y - head * 0.35, head * 0.1, x, y, head);
    hg.addColorStop(0, "#fbf8f0");
    hg.addColorStop(1, "#dcd6cc");
    circle(x, y, head, hg);
    c.strokeStyle = "rgba(0,0,0,.12)";
    c.lineWidth = 2;
    c.beginPath();
    c.arc(x, y, r * 0.62, 0, Math.PI * 2);
    c.stroke();
    for (const side of [-1, 1])
      for (const kind of ["don", "ka"]) {
        const k = Math.max(0, 1 - (ms - fx.drum[`${side}${kind}`]) / 140);
        if (!k) continue;
        c.save();
        c.beginPath();
        c.rect(side < 0 ? x - r - 8 : x, y - r - 8, r + 8, r * 2 + 16);
        c.clip();
        c.beginPath();
        if (kind === "don") c.arc(x, y, r * 0.62, 0, Math.PI * 2);
        else c.arc(x, y, r + 6, 0, Math.PI * 2), c.arc(x, y, head, 0, Math.PI * 2, true);
        c.fillStyle = kind === "don" ? `rgba(240,86,60,${0.7 * k})` : `rgba(90,170,255,${0.85 * k})`;
        c.fill("evenodd");
        c.restore();
      }
    c.fillStyle = "rgba(0,0,0,.12)";
    c.fillRect(x - 1, y - head, 2, head * 2);
    if (s.phase === "play" && s.stats.combo >= 3) {
      text(String(s.stats.combo), x, y - 4, Math.round(r * 0.42), COL.ink, "center", PIXEL, "rgba(255,255,255,.5)");
      small("combo", x, y + r * 0.3, "rgba(27,27,36,.7)", "center", Math.round(r * 0.16));
    }
  }

  const sheets = new Map(); // "<id>/<anim>" -> { img, cfg, ok }
  function sheet(id, anim) {
    const key = `${id}/${anim}`;
    let e = sheets.get(key);
    if (!e) {
      const cfg = buddyMeta(id)?.anims[anim];
      if (!cfg) return null;
      e = { img: new Image(), cfg, ok: false };
      e.img.onload = () => (e.ok = true);
      e.img.src = `/assets/buddies/${id}/${cfg.file}`;
      sheets.set(key, e);
    }
    return e.ok ? e : null;
  }
  function column(cfg, ticks) {
    const total = cfg.durations.reduce((a, b) => a + b, 0);
    let t = ((ticks % total) + total) % total;
    for (let i = 0; i < cfg.durations.length; i++) if ((t -= cfg.durations[i]) < 0) return i;
    return 0;
  }
  // rows face: 0 front, 1 front-right, 7 front-left
  function sprite(sh, col, row, x, feet, scale, squash = 1) {
    const { frameWidth: fw, frameHeight: fh } = sh.cfg;
    const w = fw * scale,
      h = fh * scale * squash;
    c.imageSmoothingEnabled = false;
    c.drawImage(sh.img, col * fw, Math.min(row, sh.cfg.rows - 1) * fh, fw, fh, Math.round(x - w / 2), Math.round(feet - FOOT * scale * squash - h / 2), Math.round(w), Math.round(h));
  }
  function drawPartner(ms) {
    const id = s.partner?.id;
    if (!id) return;
    const { x, scale } = L.partner;
    // on a phone the result's buttons reach the partner's corner
    const feet = L.narrow && s.phase === "result" ? Math.min(L.partner.feet, H - ACTIONS_H - 12) : L.partner.feet;
    const st = s.stats;
    const failed = s.phase === "result" && st?.failed;
    const tired = s.phase === "play" && fx.energy < 0.3;
    c.fillStyle = "rgba(0,0,0,.28)";
    c.beginPath();
    c.ellipse(x, feet - scale, 10 * scale, 3 * scale, 0, 0, Math.PI * 2);
    c.fill();
    if (failed) {
      const sh = sheet(id, "sleep");
      if (sh) sprite(sh, column(sh.cfg, ms / TICK), 0, x, feet, scale);
      for (let i = 0; i < 3; i++) {
        const k = ((ms / 1800 + i / 3) % 1 + 1) % 1;
        c.globalAlpha = Math.sin(k * Math.PI) * 0.8;
        small("z", x + 8 * scale + k * 10 * scale, feet - 18 * scale - k * 16 * scale, CREAM, "center", Math.round(8 + 6 * k));
      }
      c.globalAlpha = 1;
      return;
    }
    const hopMs = sheet(id, "hop") ? sheet(id, "hop").cfg.durations.reduce((a, b) => a + b, 0) * TICK : 400;
    let hopK = (ms - fx.hopAt) / hopMs;
    if (s.phase === "result" && !failed && (st?.rank === "S" || st?.rank === "A" || st?.rank === "B")) hopK = ((ms - shown.at) % (hopMs * 2.2)) / hopMs;
    const hop = hopK >= 0 && hopK < 1 && sheet(id, "hop");
    if (hop) return sprite(hop, column(hop.cfg, hopK * hopMs / TICK), 0, x, feet, scale);
    const idle = sheet(id, "idle");
    if (!idle) return;
    if (s.phase === "play" && !tired) {
      const n = Math.floor(s.t / s.song.beat);
      const up = Math.sin(Math.PI * s.beatFrac);
      const squash = s.beatFrac < 0.12 ? 0.92 : 1;
      sprite(idle, column(idle.cfg, ms / TICK), n % 2 ? 1 : 7, x, feet - up * 3 * scale, scale, squash);
      return;
    }
    sprite(idle, column(idle.cfg, ms / TICK / (tired ? 2 : 1)), 0, x, feet, scale);
    if (tired) {
      const k = (ms / 1400) % 1;
      const dx = x + 9 * scale,
        dy = feet - 24 * scale + k * 6 * scale;
      c.globalAlpha = 1 - k;
      c.fillStyle = "#9fd4ff";
      c.fillRect(Math.round(dx), Math.round(dy), 2 * scale, 3 * scale);
      c.fillRect(Math.round(dx + scale * 0.5), Math.round(dy - scale), scale, scale);
      c.globalAlpha = 1;
    }
  }

  function drawEnergy(ms, dt) {
    const e = s.stats?.energy ?? 1;
    fx.energy += (e - fx.energy) * Math.min(1, dt * 8);
    const { x, y, w } = L.energy;
    const h = 30;
    c.fillStyle = "rgba(0,0,0,.35)";
    c.fillRect(x + 3, y + 4, w, h);
    c.fillStyle = COL.ink;
    c.fillRect(x - 2, y - 2, w + 4, h + 4);
    c.fillStyle = CREAM;
    c.fillRect(x, y, w, h);
    c.fillStyle = "rgba(0,0,0,.08)";
    c.fillRect(x, y + h - 3, w, 3);
    small((s.partner?.name ?? "").toUpperCase(), x + 8, y + 9, COL.ink, "left", 10);
    small("energy", x + w - 8, y + 9, "#7a6a4a", "right", 8);
    const bx = x + 8,
      by = y + 18,
      bw = w - 16,
      bh = 6;
    c.fillStyle = COL.ink;
    c.fillRect(bx - 1, by - 1, bw + 2, bh + 2);
    c.fillStyle = "#4a4458";
    c.fillRect(bx, by, bw, bh);
    const k = Math.max(0, Math.min(1, fx.energy));
    const col = k > 0.5 ? "#58c86a" : k > 0.25 ? "#f2c13a" : "#ee5a3c";
    if (k <= 0.25) c.globalAlpha = 0.75 + 0.25 * Math.sin(ms / 400);
    c.fillStyle = col;
    c.fillRect(bx, by, Math.round(bw * k), bh);
    c.fillStyle = "rgba(255,255,255,.35)";
    c.fillRect(bx, by, Math.round(bw * k), 2);
    c.globalAlpha = 1;
  }

  function drawHud() {
    const pad = 16;
    const top = L.narrow ? 70 : 64;
    if (s.phase === "play") {
      const pw = 132,
        px = W - pad - pw,
        py = top - 20;
      c.fillStyle = "rgba(10,8,18,.72)";
      c.fillRect(px, py, pw, 44);
      c.fillStyle = "#c99a3e";
      c.fillRect(px, py, pw, 2);
      text(String(s.stats.score).padStart(6, "0"), W - pad - 10, top, 22, "#F2F2F5", "right", PIXEL);
      small(`best ${String(s.best).padStart(6, "0")}`, W - pad - 10, top + 16, DIM, "right");
    }
    const p = s.phase === "play" ? Math.min(1, Math.max(0, s.t / s.song.length)) : s.phase === "result" ? 1 : 0;
    if (s.phase !== "title") {
      c.fillStyle = "rgba(255,255,255,.1)";
      c.fillRect(pad, H - 12, W - pad * 2, 3);
      c.fillStyle = COL.gold;
      c.fillRect(pad, H - 12, (W - pad * 2) * p, 3);
    }
    if (fx.judge) {
      const k = (performance.now() - fx.judge.at) / 450;
      if (k < 1) {
        c.globalAlpha = 1 - k * k;
        text(fx.judge.text, L.target, L.laneY - L.laneH / 2 - 18 - k * 14, 16, fx.judge.col);
        c.globalAlpha = 1;
      }
    }
    fx.flying = fx.flying.filter((f) => performance.now() - f.at < 420);
    for (const f of fx.flying) {
      const k = (performance.now() - f.at) / 420;
      const x = L.target + (W - 60 - L.target) * k;
      const y = L.laneY - Math.sin(k * Math.PI) * (L.laneY - top + 40) + (top - L.laneY) * k;
      c.globalAlpha = 1 - k * 0.5;
      note(x, y, f.kind, 0.8);
      c.globalAlpha = 1;
    }
  }

  function drawConfetti(dt) {
    fx.confetti = fx.confetti.filter((p) => performance.now() - p.at < 1600);
    for (const p of fx.confetti) {
      p.vy += 520 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      c.fillStyle = p.col;
      c.globalAlpha = Math.max(0, 1 - (performance.now() - p.at) / 1600);
      const k = 3 + Math.abs(Math.sin(performance.now() / 120 + p.spin)) * 3;
      c.fillRect(Math.round(p.x), Math.round(p.y), k, 4);
    }
    c.globalAlpha = 1;
  }

  function pips(x, y, song, on) {
    const n = Math.max(1, Math.min(5, Math.round((song.bpm - 56) / 14)));
    for (let i = 0; i < 5; i++) {
      const px = x + (i - 2) * 13;
      circle(px, y, 5, COL.ink);
      circle(px, y, 4, i < n ? (n >= 4 ? COL.don : "#7dff8a") : "rgba(255,255,255,.12)");
      if (i < n && on) circle(px - 1, y - 1, 1.2, "rgba(255,255,255,.6)");
    }
  }

  function drawTitle(ms) {
    const cards = songCards(s.songs.length);
    const mid = cards[0].x + (cards.at(-1).x + cards.at(-1).w - cards[0].x) / 2;
    text("choose a song", mid, cards[0].y - 18, 12, CREAM);
    s.songs.forEach((song, i) => {
      const { x, w, h } = cards[i];
      const on = i === s.selected;
      const y = cards[i].y - (on ? 3 + Math.round(Math.sin(ms / 700) * 1.5) : 0);
      c.globalAlpha = on ? 1 : 0.78;
      const bandH = 34;
      panel(x, y, w, h, { fill: on ? "#221a33" : "#17121f", border: on ? COL.gold : "rgba(255,255,255,.16)", band: on ? LACQUER : "#33253a", bandH });
      text(song.title, x + w / 2, y + bandH / 2 + 1, L.narrow ? 15 : 18, on ? CREAM : "#c9c3d3", "center", PIXEL);
      const row = (k) => y + bandH + ((h - bandH) * k) / 4;
      small(song.level, x + w / 2, row(0.85), i ? COL.don : "#7dff8a", "center", 10);
      pips(x + w / 2, row(1.75), song, on);
      small(`${song.bpm} bpm · ${song.notes} notes`, x + w / 2, row(2.55));
      small(song.best ? `best ${song.best}` : "not played yet", x + w / 2, row(3.3), song.best ? COL.gold : "#6e6a80");
      if (on) {
        c.fillStyle = COL.gold;
        for (const [ax, dir] of [[x - 8, -1], [x + w + 8, 1]])
          for (let k = 0; k < 5; k++) c.fillRect(ax + dir * k, y + h / 2 - 5 + k, 2, 10 - 2 * k);
      }
      c.globalAlpha = 1;
    });
    const hint = s.mobile ? "tap a song to play" : "← → to choose · space to play";
    c.globalAlpha = 0.6 + 0.4 * Math.sin(ms / 500);
    text(hint, mid, cards[0].y + cards[0].h + 18, 10, COL.gold);
    c.globalAlpha = 1;
  }

  function drawPlayCall() {
    const cx = L.narrow ? W / 2 : (L.target + L.x1) / 2,
      cy = L.laneY;
    const { lead, beat } = s.song;
    if (s.t < lead && s.t > lead - beat * 4) {
      const k = (s.t - (lead - beat * 4)) / beat;
      const word = ["3", "2", "1", "go!"][Math.floor(k)] ?? "";
      const f = k % 1;
      c.globalAlpha = Math.min(1, 1.6 - f * 1.4);
      text(word, cx, cy - 2, Math.round(40 * (1.2 - 0.2 * ease(f * 3))), COL.gold, "center", PIXEL);
      c.globalAlpha = 1;
    } else if (s.t < lead - beat * 4) {
      text(s.song.title, cx, cy - 9, 18, CREAM, "center", PIXEL);
      small(`${s.song.level} · ${s.song.bpm} bpm · get ready`, cx, cy + 13, DIM, "center", 10);
    }
  }

  function drawResult(ms) {
    const k = ease((ms - shown.at) / 200);
    c.fillStyle = `rgba(6,5,12,${(0.68 * k).toFixed(3)})`;
    c.fillRect(0, 0, W, H);
    const st = s.stats;
    const narrow = L.narrow;
    const w = Math.min(460, W - 24),
      h = Math.min(narrow ? 186 : 196, H - ACTIONS_H - 16);
    const x = Math.round(W / 2 - w / 2),
      y = Math.round((narrow ? Math.min(40, H * 0.06) : Math.max(8, (H - ACTIONS_H - h) / 2)) + (1 - k) * 10);
    c.globalAlpha = k;
    const bandH = 32;
    panel(x, y, w, h, { fill: "#15111f", border: COL.gold, band: LACQUER, bandH });
    text(s.song.title, x + 16, y + bandH / 2 + 1, 16, CREAM, "left", PIXEL);
    small(s.song.level, x + w - 16, y + bandH / 2, s.song.level === "hard" ? "#ffb08a" : "#a8f0b0", "right", 10);
    const rankCol = { S: COL.gold, A: "#7dff8a", B: COL.ka, C: "#F2F2F5", D: COL.miss }[st.rank] ?? "#F2F2F5";
    const sr = narrow ? 32 : 40,
      sx = x + 16 + sr + 4,
      sy = y + bandH + 12 + sr;
    circle(sx, sy + 3, sr + 2, "rgba(0,0,0,.4)");
    circle(sx, sy, sr + 2, rankCol);
    circle(sx, sy, sr - 2, "#211830");
    text(st.failed ? "zz" : st.rank ?? "", sx, sy + 2, Math.round(sr * (st.failed ? 0.9 : 1.3)), st.failed ? DIM : rankCol, "center", PIXEL);
    if (st.failed || s.newBest || st.fullCombo) {
      const label = st.failed ? "tired out" : st.fullCombo ? "full combo!" : "new best!";
      const ry = sy + sr + 16;
      c.fillStyle = st.failed ? "#33253a" : LACQUER;
      c.fillRect(sx - sr - 6, ry - 8, sr * 2 + 12, 16);
      small(label, sx, ry + 1, st.failed ? CREAM : COL.gold, "center", 9);
    }
    const lx = sx + sr + 22,
      rx = x + w - 16;
    let ry = y + bandH + 22;
    small("score", lx, ry, DIM, "left", 10);
    text(String(st.score), rx, ry, 22, COL.gold, "right", PIXEL);
    ry += 30;
    const rows = [
      ["accuracy", `${Math.round((st.acc ?? 0) * 100)}%`],
      ["max combo", String(st.maxCombo)],
    ];
    for (const [kk, v] of rows) {
      small(kk, lx, ry, DIM, "left", 10);
      small(v, rx, ry, "#F2F2F5", "right", 11);
      ry += 20;
    }
    small("good / ok / miss", lx, ry, DIM, "left", 10);
    const parts = [[String(st.miss), COL.miss], [" / ", DIM], [String(st.ok), COL.ok], [" / ", DIM], [String(st.good), COL.good]];
    let px = rx;
    c.font = "11px Silkscreen, monospace";
    for (const [str, col] of parts) {
      small(str, px, ry, col, "right", 11);
      px -= c.measureText(str).width;
    }
    const total = Math.max(1, st.good + st.ok + st.miss);
    let bx = lx;
    const bw = rx - lx;
    ry += 16;
    c.fillStyle = COL.ink;
    c.fillRect(lx - 1, ry - 1, bw + 2, 7);
    for (const [n, col] of [[st.good, COL.good], [st.ok, COL.ok], [st.miss, "#4a4660"]]) {
      const w2 = Math.round((n / total) * bw);
      c.fillStyle = col;
      c.fillRect(bx, ry, w2, 5);
      bx += w2;
    }
    c.fillStyle = "rgba(255,255,255,.06)";
    c.fillRect(x + 12, y + h - 26, w - 24, 1);
    c.globalAlpha = k * (0.65 + 0.35 * Math.sin(ms / 500));
    const name = (s.partner?.name ?? "your partner").toLowerCase();
    const keys = s.mobile ? "" : ` · space: ${st.failed ? "try" : "play"} again · esc: songs`;
    small(st.failed ? `${name} needs a rest${keys}` : s.mobile ? "play again or share, below" : keys.slice(3), x + w / 2, y + h - 13, COL.gold, "center", 9);
    c.globalAlpha = 1;
  }

  return {
    layout,
    /** @param {object} state @param {number} dt seconds */
    frame(state, dt) {
      s = state;
      if (!L || !W) layout();
      const ms = performance.now();
      if (s.phase !== shown.phase) shown = { phase: s.phase, at: ms };
      drawBackground(ms);
      if (s.phase !== "title") drawLane();
      drawDrum();
      if (s.phase === "play") drawEnergy(ms, dt);
      if (s.phase !== "result") drawPartner(ms);
      drawHud();
      if (s.phase === "title") drawTitle(ms);
      else if (s.phase === "play") drawPlayCall();
      else drawResult(ms), drawPartner(ms); // over the result's dark scrim
      drawConfetti(dt);
    },
    /** side: -1 left, 1 right */
    struck(kind, side) {
      fx.drum[`${side}${kind}`] = performance.now();
      if (!calm.matches) fx.lane = { at: performance.now(), kind };
    },
    judged(result, kind) {
      const at = performance.now();
      fx.judge = { text: result, col: COL[result], at };
      if (result === "miss") return;
      fx.flying.push({ kind, at });
      fx.bursts.push({ kind, at, good: result === "good" });
    },
    /** @param {"drum" | "result"} where */
    cheer(where) {
      fx.hopAt = performance.now();
      if (!L || calm.matches) return;
      const big = where === "result";
      const x = big ? W / 2 : L.drum.x,
        y = big ? H * 0.4 : L.drum.y;
      const cols = [COL.don, COL.ka, COL.gold, "#7dff8a", "#F2F2F5"];
      for (let i = 0; i < (big ? 60 : 24); i++)
        fx.confetti.push({ x, y, vx: (Math.random() - 0.5) * 340, vy: -120 - Math.random() * 260, col: cols[i % cols.length], at: performance.now(), spin: Math.random() * 6 });
    },
    hop() {
      fx.hopAt = performance.now();
    },
    reset() {
      fx.flying.length = fx.bursts.length = fx.confetti.length = 0;
      fx.energy = 1;
      fx.hopAt = -9;
      fx.judge = null;
    },
    /** @returns {{kind: string, side: number} | null} */
    drumAt(x, y) {
      if (!L) return null;
      const d = L.drum;
      const dist = Math.hypot(x - d.x, y - d.y);
      return dist < d.r * 1.15 ? { kind: dist < d.r * 0.62 ? "don" : "ka", side: x < d.x ? -1 : 1 } : null;
    },
    /** @returns {number} the song card's index, or -1 */
    songAt(x, y, count) {
      return songCards(count).findIndex((r) => x >= r.x && x <= r.x + r.w && y >= r.y - 4 && y <= r.y + r.h);
    },
  };
}
