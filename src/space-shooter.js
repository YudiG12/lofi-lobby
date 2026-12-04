import "./space-shooter.css";

// "retro space shooter": a tiny arcade cabinet that opens when you sit on a
// floor cushion in front of the cabin's game console. Single-player, canvas
// pixel art, runs entirely in this browser. E (or the button) stands up.

const W = 160;
const H = 120;
const FIRE_MS = 150;
const BEST_KEY = "space-shooter-best";

const COL = {
  bg: "#0a0e1e",
  star: "#cfd8ff",
  hud: "#8fb7d8",
  ship: "#7fe3ff",
  shipDark: "#3aa8c9",
  bullet: "#ffe27a",
  shot: "#ff8a7a",
  imp: "#ff6b8a",
  brute: "#ffb35c",
  weaver: "#c58aff",
  boom: "#ffd27a",
};

function freshState() {
  return {
    mode: "title", // title | play | over
    paused: false,
    score: 0,
    best: 0,
    lives: 3,
    kills: 0,
    wave: 1,
    t: 0,
    px: W / 2,
    inv: 0,
    fire: 0,
    spawn: 900,
    bullets: [],
    shots: [],
    foes: [],
    parts: [],
    stars: Array.from({ length: 56 }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      s: 6 + Math.random() * 26,
    })),
  };
}

function element(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text) el.textContent = text;
  if (tag === "button") el.type = "button";
  return el;
}

const dist2 = (ax, ay, bx, by) => (ax - bx) * (ax - bx) + (ay - by) * (ay - by);

export function createSpaceShooter({ isActive, isOverlayBlocked, standUp }) {
  let S = freshState();
  try { S.best = Number(localStorage.getItem(BEST_KEY)) || 0; } catch {}

  const root = element("section", "glass arcade");
  root.id = "arcade";
  root.hidden = true;
  root.tabIndex = 0;
  root.setAttribute("aria-label", "retro space shooter game");

  const header = element("header");
  const title = element("h2", "", "retro space shooter");
  const pauseLabel = element("span", "level", "");
  const up = element("button", "stand", "stand up");
  const key = element("kbd", "", "E");
  key.setAttribute("aria-hidden", "true");
  up.append(key);
  up.setAttribute("aria-keyshortcuts", "E");
  up.onclick = () => { up.blur(); standUp(); };
  header.append(title, pauseLabel, up);

  const cv = element("canvas");
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext("2d");
  ctx.imageSmoothingEnabled = false;

  // on-screen pad for touch players: held pointers set the same flags as keys
  const pad = element("div", "pad");
  pad.setAttribute("aria-hidden", "true");
  const mkBtn = (label, flag) => {
    const b = element("button", "padbtn", label);
    b.addEventListener("pointerdown", (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); input[flag] = true; });
    const off = () => { input[flag] = false; };
    b.addEventListener("pointerup", off);
    b.addEventListener("pointercancel", off);
    b.addEventListener("lostpointercapture", off);
    pad.append(b);
  };
  mkBtn("◀", "left");
  mkBtn("▶", "right");
  mkBtn("fire", "fire");

  const hint = element("footer", "hint");
  hint.textContent = "← → move · space fire · enter start · p pause · E stand up";

  root.append(header, cv, pad, hint);
  document.body.append(root);

  const input = { left: false, right: false, fire: false };
  const GAME_KEYS = new Set(["arrowleft", "arrowright", "arrowup", "arrowdown", " ", "z", "a", "d", "enter", "p"]);

  function start() {
    S = freshState();
    try { S.best = Number(localStorage.getItem(BEST_KEY)) || 0; } catch {}
    S.mode = "play";
  }

  function gameOver() {
    S.mode = "over";
    if (S.score > S.best) {
      S.best = S.score;
      try { localStorage.setItem(BEST_KEY, String(S.best)); } catch {}
    }
  }

  function spawnFoe() {
    const wave = S.wave;
    const roll = Math.random();
    let kind = "imp";
    if (wave >= 3 && roll < 0.22) kind = "brute";
    else if (wave >= 2 && roll < 0.45) kind = "weaver";
    const bx = 14 + Math.random() * (W - 28);
    const base = { x: bx, bx, y: -12, t: Math.random() * 6.28, seed: Math.random() * 6.28, amp: 0, fireT: 1.5 + Math.random() * 2.5 };
    if (kind === "imp") Object.assign(base, { kind, hp: 1, score: 50, v: 26 + wave * 4, r: 9, col: COL.imp });
    else if (kind === "weaver") Object.assign(base, { kind, hp: 1, score: 80, v: 30 + wave * 4, amp: 22, r: 10, col: COL.weaver });
    else Object.assign(base, { kind, hp: 3, score: 200, v: 16 + wave * 2, r: 13, col: COL.brute });
    S.foes.push(base);
  }

  function explode(x, y, col, n = 10) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 20 + Math.random() * 60;
      S.parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.5 + Math.random() * 0.4, col });
    }
  }

  function hitPlayer() {
    if (S.inv > 0) return;
    S.lives--;
    S.inv = 1.6;
    explode(S.px, H - 16, COL.boom, 16);
    S.shots.length = 0;
    if (S.lives <= 0) gameOver();
  }

  function step(dt) {
    S.t += dt;
    for (const st of S.stars) {
      st.y += st.s * dt;
      if (st.y > H) { st.y -= H; st.x = Math.random() * W; }
    }
    for (const p of S.parts) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 30 * dt; p.life -= dt; }
    S.parts = S.parts.filter((p) => p.life > 0);
    if (S.inv > 0) S.inv -= dt;
    pauseLabel.textContent = S.mode === "play" ? (S.paused ? "paused" : `wave ${S.wave}`) : "";

    if (S.mode !== "play" || S.paused) return;

    // move
    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    S.px = Math.max(9, Math.min(W - 9, S.px + dir * 110 * dt));

    // fire: autofire, faster while holding
    S.fire -= dt * 1000;
    if (S.fire <= 0) {
      S.bullets.push({ x: S.px, y: H - 16, v: -190 });
      S.fire = input.fire ? FIRE_MS : FIRE_MS * 2.2;
    }

    // spawn enemies
    S.spawn -= dt * 1000;
    if (S.spawn <= 0) {
      spawnFoe();
      S.spawn = Math.max(320, 1300 - S.wave * 90 - S.kills * 4) * (0.7 + Math.random() * 0.6);
    }

    // enemies drift down; weavers sway around their lane
    for (const f of S.foes) {
      f.t += dt;
      f.y += f.v * dt;
      f.x = f.bx + (f.amp ? Math.sin(f.t * 2.4 + f.seed) * f.amp : 0);
      f.x = Math.max(f.r, Math.min(W - f.r, f.x));
      // occasional aimed shot
      f.fireT -= dt;
      if (f.fireT <= 0 && f.y > 0 && f.y < H - 30) {
        f.fireT = 2.2 + Math.random() * 2.4;
        if (Math.random() < 0.6) {
          const dx = S.px - f.x, dy = (H - 18) - f.y;
          const d = Math.hypot(dx, dy) || 1;
          S.shots.push({ x: f.x, y: f.y + f.r, vx: (dx / d) * 55, vy: (dy / d) * 55 });
        }
      }
    }
    S.foes = S.foes.filter((f) => f.y < H + 16);

    // bullets fly & hit
    for (const b of S.bullets) b.y += b.v * dt;
    S.bullets = S.bullets.filter((b) => b.y > -8);
    for (const b of S.bullets) {
      for (const f of S.foes) {
        if (!f.dead && dist2(b.x, b.y, f.x, f.y) < (f.r + 3) * (f.r + 3)) {
          f.hp--;
          b.dead = true;
          explode(b.x, b.y, COL.bullet, 4);
          if (f.hp <= 0) {
            f.dead = true;
            S.kills++;
            S.score += f.score;
            explode(f.x, f.y, f.col, f.kind === "brute" ? 18 : 10);
            if (S.kills % 10 === 0) S.wave++;
          }
          break;
        }
      }
    }
    S.bullets = S.bullets.filter((b) => !b.dead);
    S.foes = S.foes.filter((f) => !f.dead);

    // enemy shots fly
    for (const s of S.shots) { s.x += s.vx * dt; s.y += s.vy * dt; }
    S.shots = S.shots.filter((s) => s.x > -6 && s.x < W + 6 && s.y > -6 && s.y < H + 6);

    // collisions with the ship
    for (const s of S.shots) {
      if (dist2(s.x, s.y, S.px, H - 16) < 36) { s.dead = true; hitPlayer(); }
    }
    for (const f of S.foes) {
      if (dist2(f.x, f.y, S.px, H - 16) < (f.r + 6) * (f.r + 6)) {
        f.dead = true;
        explode(f.x, f.y, f.col, 12);
        hitPlayer();
      }
    }
    S.shots = S.shots.filter((s) => !s.dead);
    S.foes = S.foes.filter((f) => !f.dead);
  }

  // ---- drawing ----
  const px = (x, y, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(Math.round(x), Math.round(y), w, h); };

  function drawShip(x, y, col = COL.ship) {
    px(x - 1, y, 3, 2, col);            // nose
    px(x - 3, y + 2, 7, 2, col);        // wings
    px(x - 1, y + 4, 3, 3, col);        // body
    px(x - 2, y + 7, 1, 2, COL.boom);   // engine flicker
    px(x + 1, y + 7, 1, 2, COL.boom);
    px(x - 1, y + 3, 1, 1, "#ffffff");  // cockpit glint
  }

  function drawFoe(f) {
    const x = Math.round(f.x), y = Math.round(f.y);
    if (f.kind === "imp") {
      px(x - 5, y - 3, 10, 7, f.col);
      px(x - 3, y - 5, 6, 2, f.col);
      px(x - 4, y - 1, 2, 2, "#fff");
      px(x + 2, y - 1, 2, 2, "#fff");
      px(x - 2, y, 1, 1, "#20101c");
      px(x + 1, y, 1, 1, "#20101c");
    } else if (f.kind === "weaver") {
      px(x - 6, y - 3, 12, 6, f.col);
      px(x - 4, y - 6, 8, 3, f.col);
      px(x - 5, y - 1, 3, 2, "#2a1040");
      px(x + 2, y - 1, 3, 2, "#2a1040");
      px(x - 2, y, 1, 1, "#fff");
      px(x + 1, y, 1, 1, "#fff");
    } else {
      px(x - 7, y - 4, 14, 9, f.col);
      px(x - 9, y - 1, 4, 4, f.col);
      px(x + 5, y - 1, 4, 4, f.col);
      px(x - 5, y - 6, 10, 3, f.col);
      px(x - 4, y - 2, 3, 3, "#3a1408");
      px(x + 1, y - 2, 3, 3, "#3a1408");
      px(x - 3, y, 2, 2, "#ffe9a8");
      px(x + 1, y, 2, 2, "#ffe9a8");
    }
  }

  function text(str, x, y, col = COL.hud, align = "left") {
    ctx.font = "7px Silkscreen, monospace";
    ctx.textAlign = align;
    ctx.fillStyle = col;
    ctx.fillText(str, x, y);
  }

  function draw() {
    ctx.fillStyle = COL.bg;
    ctx.fillRect(0, 0, W, H);
    for (const st of S.stars) {
      ctx.globalAlpha = 0.35 + (st.s / 32) * 0.6;
      px(st.x, st.y, st.s > 24 ? 2 : 1, 1, COL.star);
    }
    ctx.globalAlpha = 1;

    for (const b of S.bullets) px(b.x - 1, b.y - 4, 2, 6, COL.bullet);
    for (const s of S.shots) px(s.x - 1, s.y - 1, 3, 3, COL.shot);
    for (const f of S.foes) drawFoe(f);
    for (const p of S.parts) px(p.x - 1, p.y - 1, 2, 2, p.col);

    if (S.mode === "play" && !(S.inv > 0 && Math.floor(S.t * 12) % 2 === 0)) {
      drawShip(S.px, H - 24);
    }

    if (S.mode === "play") {
      text(`SCORE ${String(S.score).padStart(6, "0")}`, 6, 10, COL.hud);
      for (let i = 0; i < S.lives; i++) drawShip(14 + i * 12, 16, COL.shipDark);
      text(`BEST ${String(Math.max(S.best, S.score)).padStart(6, "0")}`, W - 6, 10, COL.hud, "right");
    } else if (S.mode === "title") {
      drawShip(W / 2, H / 2 - 10);
      text("RETRO", W / 2, H / 2 - 26, COL.ship, "center");
      text("SPACE SHOOTER", W / 2, H / 2 - 16, COL.ship, "center");
      if (Math.floor(S.t * 2) % 2 === 0) text("PRESS ENTER OR TAP", W / 2, H / 2 + 6, COL.hud, "center");
      text("ARROWS MOVE - SPACE FIRES", W / 2, H / 2 + 20, COL.hud, "center");
    } else {
      text("GAME OVER", W / 2, H / 2 - 18, COL.shot, "center");
      text(`SCORE ${S.score}`, W / 2, H / 2 - 4, COL.hud, "center");
      text(`BEST ${S.best}`, W / 2, H / 2 + 6, COL.hud, "center");
      if (Math.floor(S.t * 2) % 2 === 0) text("ENTER TO PLAY AGAIN", W / 2, H / 2 + 22, COL.ship, "center");
    }
    if (S.paused && S.mode === "play") text("PAUSED", W / 2, H / 2, COL.hud, "center");
  }

  // ---- input ----
  function onKey(e, down) {
    const k = e.key.toLowerCase();
    if (k === "arrowleft" || k === "a") input.left = down;
    else if (k === "arrowright" || k === "d") input.right = down;
    else if (k === " " || k === "z" || k === "arrowup") input.fire = down;
    else return false;
    return true;
  }
  root.addEventListener("keydown", (e) => {
    const k = e.key.toLowerCase();
    if (GAME_KEYS.has(k) || k === " ") {
      e.preventDefault();
      e.stopPropagation(); // keep the lobby's own keys (stand up, chat, emotes) out of the game
    }
    if (e.repeat) return;
    if (k === "enter" || k === " ") {
      if (S.mode !== "play") { S.paused = false; start(); return; }
    }
    if (k === "p" && (S.mode === "play" || S.paused)) { S.paused = !S.paused; return; }
    onKey(e, true);
  });
  root.addEventListener("keyup", (e) => { onKey(e, false); });
  root.addEventListener("pointerdown", () => root.focus());
  cv.addEventListener("pointerdown", () => { if (S.mode !== "play") start(); });

  // clear held inputs when focus leaves, so a key never sticks
  const clearInput = () => { input.left = input.right = input.fire = false; };
  root.addEventListener("blur", clearInput);

  let raf = 0;
  let last = 0;
  function loop(now) {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    step(dt);
    draw();
    if (!root.hidden) raf = requestAnimationFrame(loop);
  }

  let wasHidden = true;
  return {
    isOpen: () => !root.hidden,
    update() {
      const show = isActive() && !isOverlayBlocked();
      if (root.hidden === show) root.hidden = !show;
      if (show && wasHidden) {
        root.focus();
        last = performance.now();
        if (!raf) raf = requestAnimationFrame(loop);
      } else if (!show && raf) {
        cancelAnimationFrame(raf);
        raf = 0;
        clearInput();
      }
      wasHidden = root.hidden;
    },
  };
}
