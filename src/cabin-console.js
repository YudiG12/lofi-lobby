// Retro CRT TV Console Overlay inside the Lakeside Cabin:
// Cartridge 1: Atari Pong (Solo vs CPU + Online 2P when two players sit on cushions P1/P2)
// Cartridge 2: Solo Tetris with a casual, unverified global Top-10 (Durable Object)
// Cartridge 3: Literal 1993 MS-DOS DOOM (lazy-loaded js-dos v8 WASM) + instant offline 2.5D fallback
import "./cabin-console.css";
import {
  PONG_W,
  PONG_H,
  PADDLE_W,
  PADDLE_H,
  PADDLE_MARGIN,
  BALL_R,
  createPongState,
  stepPong,
  serveBall,
  packPongSnapshot,
  applyPongSnapshot,
} from "./games/pong-core.js";
import {
  TETRIS_COLS,
  TETRIS_ROWS,
  TETRIS_HIDDEN_ROWS,
  PIECE_COLORS,
  SHAPES,
  createTetrisState,
  pieceCells,
  ghostY,
  moveTetris,
  rotateTetris,
  holdTetris,
  hardDropTetris,
  stepTetris,
} from "./games/tetris-core.js";
import { createDoomState, stepDoom } from "./games/doom-core.js";
import { createDoomRenderer } from "./games/doom-render.js";

const JSDOS_CSS_URL = "https://cdn.jsdelivr.net/npm/js-dos@8.5.4/dist/js-dos.css";
const JSDOS_JS_URL = "https://cdn.jsdelivr.net/npm/js-dos@8.5.4/dist/js-dos.js";
const JSDOS_CSS_INTEGRITY = "sha384-Nqtz7DRVQ5aSpm4BYwp2cSB2Zx6Ub0HlwBNEN5XHPTP/2U4IKIQZe8s3ynQBfqFt";
const JSDOS_JS_INTEGRITY = "sha384-grf1+bjul1v7Lq5bgBfgalz8R4/pQ+kfVWhPNxID8IPjcfhw9Y3J8orxbNg8z+qm";
const DOOM_BUNDLE_URL = "https://v8.js-dos.com/bundles/doom.jsdos";
const DOOM_BUNDLE_INTEGRITY = "sha384-B/dXmkJvW+Ers6QN3zMe875G4eU7O1nz6LQxXoxxcFdOBYKCzonQo719fIw8LL8M";
const DOOM_STARTUP_TIMEOUT_MS = 60_000;

function createDoomSandboxDocument() {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <link rel="stylesheet" href="${JSDOS_CSS_URL}" integrity="${JSDOS_CSS_INTEGRITY}" crossorigin="anonymous">
  <style>html,body,#dos{width:100%;height:100%;margin:0;overflow:hidden;background:#05070d}#dos{position:relative}</style>
</head>
<body>
  <div id="dos"></div>
  <script>
    (() => {
      let player = null;
      let failed = false;
      let backendStarted = false;
      let bundleBlobUrl = "";
      const report = (type, extra = {}) => parent.postMessage({ type, ...extra }, "*");
      const releaseBundleUrl = () => {
        if (!bundleBlobUrl) return;
        URL.revokeObjectURL(bundleBlobUrl);
        bundleBlobUrl = "";
      };
      const fail = (reason) => {
        if (failed) return;
        failed = true;
        releaseBundleUrl();
        report("error", { reason: String(reason || "js-dos failed") });
      };
      window.addEventListener("error", (event) => fail(event.message));
      window.addEventListener("unhandledrejection", (event) => fail(event.reason));
      window.addEventListener("message", async (event) => {
        if (event.source !== parent || !event.data || typeof event.data !== "object") return;
        const message = event.data;
        try {
          if (message.type === "capture") player?.setMouseCapture?.(message.value === true);
          else if (message.type === "volume" && Number.isFinite(message.value)) player?.setVolume?.(Math.max(0, Math.min(1, message.value)));
          else if (message.type === "stop") {
            document.exitPointerLock?.();
            await player?.stop?.();
            player = null;
          }
        } catch {}
      });
      const script = document.createElement("script");
      script.src = ${JSON.stringify(JSDOS_JS_URL)};
      script.integrity = ${JSON.stringify(JSDOS_JS_INTEGRITY)};
      script.crossOrigin = "anonymous";
      script.async = true;
      script.addEventListener("error", () => fail("js-dos script failed"), { once: true });
      script.addEventListener("load", async () => {
        try {
          if (typeof window.Dos !== "function") throw new Error("Dos unavailable");
          const response = await fetch(${JSON.stringify(DOOM_BUNDLE_URL)}, { credentials: "omit", mode: "cors" });
          if (!response.ok) throw new Error("DOOM bundle request failed");
          const bundle = await response.arrayBuffer();
          const digest = await crypto.subtle.digest("SHA-384", bundle);
          const hash = btoa(String.fromCharCode(...new Uint8Array(digest)));
          if (hash !== ${JSON.stringify(DOOM_BUNDLE_INTEGRITY.slice("sha384-".length))}) throw new Error("DOOM bundle integrity check failed");
          bundleBlobUrl = URL.createObjectURL(new Blob([bundle], { type: "application/octet-stream" }));
          player = window.Dos(document.getElementById("dos"), {
            url: bundleBlobUrl,
            kiosk: true,
            autoStart: true,
            workerThread: true,
            offscreenCanvas: typeof OffscreenCanvas !== "undefined",
            renderBackend: "webgl",
            imageRendering: "pixelated",
            fastForwardOnBoot: true,
            mouseSensitivity: 0.55,
            noCursor: true,
            volume: 0.45,
            onEvent: (name, ci) => {
              if (name === "ci-ready" && ci && typeof ci.sendMouseRelativeMotion === "function") {
                const sendMotion = ci.sendMouseRelativeMotion.bind(ci);
                ci.sendMouseRelativeMotion = (dx) => sendMotion(dx, 0);
              }
              if (name === "bndError" || name === "error") {
                fail(ci?.message || ci || "DOOM backend failed");
              } else if (name === "emu-ready") {
                try { player?.setNoCloud?.(true); } catch {}
              } else if (name === "ci-ready") {
                if (!ci) {
                  fail("DOOM backend started without a command interface");
                  return;
                }
                backendStarted = true;
                try {
                  const events = ci?.events?.();
                  events?.onMessage?.((type, ...args) => {
                    if (type === "error") fail(args.map(String).join(" ") || "DOOM backend failed");
                  });
                  events?.onExit?.(() => {
                    if (!backendStarted) fail("DOOM backend exited before startup");
                  });
                } catch {}
                try { player?.setNoCloud?.(true); } catch {}
                report("ready");
                releaseBundleUrl();
              } else if (name === "bnd-play") {
                try { player?.setNoCloud?.(true); } catch {}
              }
            },
          });
        } catch (error) {
          fail(error?.message || error);
        }
      }, { once: true });
      document.head.append(script);
    })();
  </script>
</body>
</html>`;
}

// Soft, unobtrusive retro Web Audio beeps (muted cleanly by user toggle so lofi radio stays calm)
function createRetroSfx() {
  let ctx = null;
  let muted = false;
  const beep = (freq, dur = 0.06, type = "square", gainVal = 0.045) => {
    if (muted) return;
    try {
      ctx ||= new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === "suspended") ctx.resume().catch(() => {});
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(gainVal, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + dur + 0.01);
    } catch {}
  };
  return {
    isMuted: () => muted,
    toggle: () => (muted = !muted),
    paddle: () => beep(520, 0.05, "square", 0.04),
    wall: () => beep(320, 0.04, "square", 0.03),
    score: () => beep(240, 0.14, "sawtooth", 0.045),
    win: () => {
      beep(523, 0.09, "square", 0.045);
      setTimeout(() => beep(659, 0.09, "square", 0.045), 95);
      setTimeout(() => beep(784, 0.15, "square", 0.045), 190);
    },
    clear: (n) => beep(n >= 4 ? 880 : 540 + n * 70, 0.11, "square", 0.045),
    drop: () => beep(170, 0.035, "triangle", 0.04),
    shoot: () => beep(135, 0.09, "sawtooth", 0.05),
    hit: () => beep(260, 0.06, "square", 0.04),
    hurt: () => beep(110, 0.14, "sawtooth", 0.05),
    pickup: () => beep(720, 0.08, "triangle", 0.04),
  };
}

/**
 * Mount the Cabin Retro Console CRT overlay.
 * @param {{
 *   send: (msg: object) => void,
 *   getSeat: () => number,
 *   getOtherOnSeat: (seatId: number) => { id: string, name: string } | null,
 *   getPlayerName: () => string,
 * }} deps
 */
export function setupCabinConsole({ send, getSeat, getOtherOnSeat, getPlayerName, touch = false }) {
  const sfx = createRetroSfx();
  const doomRenderer = createDoomRenderer();

  const root = document.createElement("div");
  root.id = "cabin-console";
  root.hidden = true;
  root.classList.toggle("touch-controls", touch);
  root.innerHTML = `
    <div class="crt-shell" role="dialog" aria-modal="true" aria-label="Cabin Retro Console">
      <div class="crt-bar">
        <div class="crt-brand"><span class="crt-led"></span><span>CABIN CRT-64 · RETRO CONSOLE</span></div>
        <div class="crt-actions">
          <button type="button" class="crt-btn" data-act="back" hidden>◀ cartridges</button>
          <button type="button" class="crt-btn" data-act="mute" title="Toggle retro SFX">🔊 sfx</button>
          <button type="button" class="crt-btn" data-act="close">✕ close</button>
        </div>
      </div>
      <div class="crt-screen">
        <div class="crt-menu" data-view="menu">
          <div class="crt-menu-title">INSERT CARTRIDGE — SELECT A GAME</div>
          <div class="crt-carts">
            <button type="button" class="crt-cart" data-cart="pong">
              <span class="crt-cart-tag">1972 · 1P / 2P ONLINE</span>
              <h3>ATARI PONG</h3>
              <p>Classic CRT paddle rally. Play Solo vs CPU or challenge a friend sitting on cushions P1 &amp; P2.</p>
              <div class="crt-cart-meta" data-pong-meta>Solo vs CPU · Online 2P ready</div>
            </button>
            <button type="button" class="crt-cart" data-cart="tetris">
              <span class="crt-cart-tag">CASUAL · UNVERIFIED TOP 10</span>
              <h3>TETRIS</h3>
              <p>10×20 classic blocks with 7-bag, ghost piece &amp; hold. Share an unverified score on the global Top 10.</p>
              <div class="crt-cart-meta" data-tetris-meta>👑 Top #1: loading…</div>
            </button>
            <button type="button" class="crt-cart" data-cart="doom">
              <span class="crt-cart-tag">1993 · REAL MS-DOS</span>
              <h3>DOOM (1993)</h3>
              <p>Literally runs original 1993 DOOM in DOSBox WebAssembly (+ Mini-DOOM with full ↑↓ mouselook).</p>
              <div class="crt-cart-meta">Mouse turn (novert) · Arrows · Click shoot</div>
            </button>
          </div>
        </div>

        <div class="crt-stage" data-view="stage" hidden>
          <div class="crt-subbar">
            <div class="crt-subbar-group" data-subbar-left></div>
            <div class="crt-subbar-group" data-subbar-right></div>
          </div>
          <div class="crt-body">
            <canvas class="crt-canvas" width="640" height="400"></canvas>
            <div class="crt-dos-mount" data-dos-mount hidden></div>
            <aside class="tetris-side" data-tetris-side hidden>
              <h4><span>GLOBAL TOP 10 · UNVERIFIED</span><span data-rank-status>TOP 10</span></h4>
              <ol class="tetris-rank-list" data-rank-list></ol>
            </aside>
          </div>
        </div>
      </div>
      <div class="crt-footer">
        <span data-controls-hint>Pick a cartridge to start playing on the cabin CRT TV.</span>
        <span data-esc-hint><kbd>ESC</kbd> back / close</span>
      </div>
    </div>
  `;
  document.body.append(root);

  const elScreen = root.querySelector(".crt-screen");
  const elMenu = root.querySelector('[data-view="menu"]');
  const elStage = root.querySelector('[data-view="stage"]');
  const btnBack = root.querySelector('[data-act="back"]');
  const btnMute = root.querySelector('[data-act="mute"]');
  const btnClose = root.querySelector('[data-act="close"]');
  if (touch) root.querySelectorAll('.crt-cart:not([data-cart="pong"])').forEach((button) => (button.hidden = true));
  const elSubLeft = root.querySelector("[data-subbar-left]");
  const elSubRight = root.querySelector("[data-subbar-right]");
  const elPongMeta = root.querySelector("[data-pong-meta]");
  const elTetrisMeta = root.querySelector("[data-tetris-meta]");
  const elTetrisSide = root.querySelector("[data-tetris-side]");
  const elRankList = root.querySelector("[data-rank-list]");
  const elRankStatus = root.querySelector("[data-rank-status]");
  const elHint = root.querySelector("[data-controls-hint]");
  const elEscHint = root.querySelector("[data-esc-hint]");
  const elDosMount = root.querySelector("[data-dos-mount]");
  const canvas = root.querySelector("canvas");
  const ctx = canvas.getContext("2d");

  let open = false;
  let triggerElement = null;
  let activeGame = null; // null | "pong" | "tetris" | "doom-dos" | "doom-mini"
  let rafId = 0;
  let lastFrame = 0;
  const held = new Set();
  const newProtocolToken = () => {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
  };

  function ensureTick() {
    if (!open || rafId) return;
    lastFrame = performance.now();
    rafId = requestAnimationFrame(tick);
  }
  function stopTick() {
    if (!rafId) return;
    cancelAnimationFrame(rafId);
    rafId = 0;
  }
  function releasePointerLock() {
    if (document.pointerLockElement) {
      try { document.exitPointerLock?.(); } catch {}
    }
  }

  // js-dos v8 literal 1993 DOOM lifecycle
  let dosInstance = null;
  let dosMountGen = 0;
  let dosMouseLock = true;

  async function stopDos({ invalidate = true } = {}) {
    const gen = invalidate ? ++dosMountGen : dosMountGen;
    releasePointerLock();
    const inst = dosInstance;
    dosInstance = null;
    if (gen === dosMountGen) {
      elDosMount.hidden = true;
      elDosMount.replaceChildren();
      elScreen.dataset.mode = "";
    }
    if (inst) {
      try { await inst.stop?.(); } catch {}
    }
    if (gen !== dosMountGen) return; // a newer start or stop owns the mount now
    elDosMount.hidden = true;
    elDosMount.innerHTML = "";
    elScreen.dataset.mode = "";
  }

  // Game states
  let pong = createPongState();
  let pongOnlineRole = 0; // 0 = cpu, 1 = P1 (seat 5), 2 = P2 (seat 6)
  let pongSession = "";
  let pongPeerSession = "";
  const pongPendingLeaves = new Map();
  let pongOpponentReady = false;
  let pongLocalReady = false;
  let pongReadyRetryAt = 0;
  let pongMatchStarted = false;
  let pongRemotePaddleY = PONG_H / 2 - PADDLE_H / 2;
  let pongLastSync = 0;
  let pongPointerY = null;

  let tetris = createTetrisState({ now: performance.now() });
  let tetrisSubmitted = false;
  let tetrisRunSubmissionId = "";
  const tetrisPendingSubmissions = loadPendingTetrisSubmissions();
  let tetrisTop = [];
  let tetrisLastRank = 0;

  let doom = createDoomState(0);
  let doomShootQueued = false;
  let doomInteractQueued = false;
  let doomMouseYaw = 0;
  let doomMousePitch = 0;

  function loadPendingTetrisSubmissions() {
    const pending = new Map();
    try {
      const rows = JSON.parse(localStorage.getItem("cabin-tetris-pending") || "[]");
      if (!Array.isArray(rows)) return pending;
      for (const row of rows.slice(-10)) {
        if (!/^[a-f0-9]{32}$/i.test(row?.submissionId || "") || !row.payload || typeof row.payload !== "object") continue;
        pending.set(row.submissionId, { ...row.payload, retryAt: 0 });
      }
    } catch {}
    return pending;
  }

  function savePendingTetrisSubmissions() {
    try {
      const rows = [...tetrisPendingSubmissions].slice(-10).map(([submissionId, payload]) => ({
        submissionId,
        payload: { score: payload.score, lines: payload.lines, level: payload.level, durationMs: payload.durationMs },
      }));
      localStorage.setItem("cabin-tetris-pending", JSON.stringify(rows));
    } catch {}
  }

  function leaveOnlinePongIfActive() {
    if (activeGame === "pong" && pongOnlineRole && pongSession) {
      const session = pongSession;
      pongPendingLeaves.set(session, { retryAt: 0, timer: 0 });
      sendPongLeave(session);
    }
    pongOnlineRole = 0;
    pongSession = "";
    pongPeerSession = "";
    pongOpponentReady = false;
    pongLocalReady = false;
    pongMatchStarted = false;
  }

  function renderRankList() {
    if (tetrisTop.length) {
      const champ = tetrisTop[0];
      elTetrisMeta.textContent = `👑 #1 ${champ.name} — ${champ.score.toLocaleString()} pts`;
    } else {
      elTetrisMeta.textContent = "👑 No champion yet — claim #1!";
    }
    const me = (getPlayerName() || "").trim().toLowerCase();
    elRankList.innerHTML = "";
    if (!tetrisTop.length) {
      const li = document.createElement("li");
      li.className = "tetris-rank-empty";
      li.textContent = "Finish a game to claim #1!";
      elRankList.append(li);
      return;
    }
    tetrisTop.forEach((entry, idx) => {
      const li = document.createElement("li");
      if (idx === 0) li.classList.add("top1");
      if (me && String(entry.name || "").trim().toLowerCase() === me) li.classList.add("me");
      const pos = document.createElement("span");
      pos.className = "tetris-rank-pos";
      pos.textContent = idx === 0 ? "👑" : `#${idx + 1}`;
      const name = document.createElement("span");
      name.className = "tetris-rank-name";
      name.textContent = entry.name || "trainer";
      if (entry.color) name.style.color = entry.color;
      const score = document.createElement("span");
      score.className = "tetris-rank-score";
      score.textContent = Number(entry.score || 0).toLocaleString();
      li.append(pos, name, score);
      elRankList.append(li);
    });
  }

  function updatePongMenuMeta() {
    const seat = getSeat();
    const onCushion = seat === 5 || seat === 6;
    const peerSeat = seat === 5 ? 6 : 5;
    const peer = onCushion ? getOtherOnSeat(peerSeat) : null;
    if (onCushion && peer) {
      elPongMeta.textContent = `2P Online Ready vs ${peer.name}!`;
    } else if (onCushion) {
      elPongMeta.textContent = "Seated on P1/P2 · Solo CPU or wait for 2P";
    } else {
      elPongMeta.textContent = "Solo vs CPU · Sit on cushions P1/P2 for 2P";
    }
  }

  function showMenu() {
    leaveOnlinePongIfActive();
    stopDos();
    stopTick();
    activeGame = null;
    held.clear();
    canvas.hidden = false;
    elMenu.hidden = false;
    elStage.hidden = true;
    btnBack.hidden = true;
    elTetrisSide.hidden = true;
    elHint.textContent = touch
      ? "Tap Atari Pong to play. Move your paddle by dragging or tapping the screen."
      : "Pick a cartridge to start playing on the cabin CRT TV.";
    elEscHint.innerHTML = touch ? "✕ closes the console" : `<kbd>ESC</kbd> back / close`;
    updatePongMenuMeta();
    renderRankList();
    root.querySelector('.crt-cart:not([hidden])')?.focus();
  }

  function startPong(mode = "cpu", difficulty = "classic") {
    leaveOnlinePongIfActive();
    stopDos();
    activeGame = "pong";
    canvas.hidden = false;
    elMenu.hidden = true;
    elStage.hidden = false;
    btnBack.hidden = false;
    elTetrisSide.hidden = true;
    canvas.width = PONG_W;
    canvas.height = PONG_H;
    pongPointerY = null;

    const seat = getSeat();
    if (mode === "online" && (seat === 5 || seat === 6)) {
      pongOnlineRole = seat === 5 ? 1 : 2;
      // Wait for explicit "ready" / "state" handshake so we never play against an idle cushion sitter
      pongOpponentReady = false;
      pongLocalReady = false;
      pongMatchStarted = false;
      pong = createPongState({ mode: "online", seed: Date.now() & 0xffff });
      pongSession = newProtocolToken();
      pongPeerSession = "";
      sendPongReady();
    } else {
      pongOnlineRole = 0;
      pongSession = "";
      pongPeerSession = "";
      pongOpponentReady = false;
      pongLocalReady = false;
      pongMatchStarted = false;
      pong = createPongState({ mode: "cpu", difficulty, seed: Date.now() & 0xffff });
    }
    renderPongSubbar();
    elHint.innerHTML = touch
      ? "Drag or tap the screen to move your paddle."
      : `<kbd>W</kbd>/<kbd>S</kbd> or <kbd>↑</kbd>/<kbd>↓</kbd> (or mouse) move paddle · <kbd>Space</kbd> rematch`;
    elEscHint.innerHTML = touch ? "Tap ◀ to return · ✕ close" : `<kbd>ESC</kbd> back / close`;
    ensureTick();
  }

  function sendPongReady() {
    if (!pongOnlineRole) return;
    send({ t: "pong", kind: "ready", session: pongSession });
    pongReadyRetryAt = performance.now() + 800;
  }

  function sendPongLeave(session) {
    const pending = pongPendingLeaves.get(session);
    if (!pending) return;
    send({ t: "pong", kind: "leave", session });
    pending.retryAt = performance.now() + 1_200;
    clearTimeout(pending.timer);
    pending.timer = setTimeout(() => sendPongLeave(session), 1_200);
  }

  function maybeStartOnlinePong() {
    if (!pongOnlineRole || !pongLocalReady || !pongOpponentReady || pongMatchStarted) return;
    pongMatchStarted = true;
    if (pongOnlineRole === 1) {
      pong = createPongState({ mode: "online", seed: Date.now() & 0xffff });
      serveBall(pong, 1);
      send({ t: "pong", kind: "state", session: pongSession, snap: packPongSnapshot(pong) });
    }
  }

  function requestPongRestart() {
    if (pong.mode === "cpu" || pongOnlineRole === 1) {
      pong = createPongState({ mode: pong.mode, difficulty: pong.difficulty, seed: Date.now() & 0xffff });
      if (pongOnlineRole === 1) send({ t: "pong", kind: "state", session: pongSession, snap: packPongSnapshot(pong) });
    } else if (pongOnlineRole === 2) {
      send({ t: "pong", kind: "rematch", session: pongSession });
    }
  }

  function renderPongSubbar() {
    elSubLeft.innerHTML = "";
    elSubRight.innerHTML = "";
    const addBtn = (parent, text, isActive, onClick) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `crt-btn${isActive ? " active" : ""}`;
      b.textContent = text;
      b.onclick = onClick;
      parent.append(b);
    };
    addBtn(elSubLeft, "CPU Chill", pong.mode === "cpu" && pong.difficulty === "chill", () => startPong("cpu", "chill"));
    addBtn(elSubLeft, "CPU Classic", pong.mode === "cpu" && pong.difficulty === "classic", () => startPong("cpu", "classic"));
    addBtn(elSubLeft, "CPU Turbo", pong.mode === "cpu" && pong.difficulty === "turbo", () => startPong("cpu", "turbo"));
    const seat = getSeat();
    const canOnline = seat === 5 || seat === 6;
    const onlineBtn = document.createElement("button");
    onlineBtn.type = "button";
    onlineBtn.className = `crt-btn${pong.mode === "online" ? " active" : ""}`;
    onlineBtn.textContent = canOnline ? "Online 2P (Cushions)" : "Online 2P (Sit P1/P2)";
    onlineBtn.disabled = !canOnline;
    onlineBtn.style.opacity = canOnline ? "1" : "0.5";
    onlineBtn.onclick = () => canOnline && startPong("online");
    elSubLeft.append(onlineBtn);

    addBtn(elSubRight, "↻ Restart", false, requestPongRestart);
  }

  function startTetris() {
    leaveOnlinePongIfActive();
    stopDos();
    activeGame = "tetris";
    canvas.hidden = false;
    elMenu.hidden = true;
    elStage.hidden = false;
    btnBack.hidden = false;
    elTetrisSide.hidden = false;
    canvas.width = 400;
    canvas.height = 440;
    tetris = createTetrisState({ seed: (Date.now() ^ Math.floor(Math.random() * 1e6)) >>> 0, now: performance.now() });
    tetrisSubmitted = false;
    tetrisRunSubmissionId = newProtocolToken();
    tetrisLastRank = 0;
    elRankStatus.textContent = "TOP 10";
    send({ t: "tetris-top" });
    renderRankList();

    elSubLeft.innerHTML = `<span><b>TETRIS · CASUAL TOP 10</b> · Unverified scores</span>`;
    elSubRight.innerHTML = "";
    const pauseBtn = document.createElement("button");
    pauseBtn.type = "button";
    pauseBtn.className = "crt-btn";
    pauseBtn.textContent = "⏸ Pause (P)";
    pauseBtn.onclick = () => {
      if (!tetris.over) tetris.paused = !tetris.paused;
    };
    const restartBtn = document.createElement("button");
    restartBtn.type = "button";
    restartBtn.className = "crt-btn";
    restartBtn.textContent = "↻ New Game";
    restartBtn.onclick = () => startTetris();
    elSubRight.append(pauseBtn, restartBtn);
    elHint.innerHTML = `<kbd>←</kbd><kbd>→</kbd> move · <kbd>↑</kbd>/<kbd>Z</kbd> rotate · <kbd>↓</kbd> soft · <kbd>Space</kbd> hard drop · <kbd>C</kbd> hold`;
    elEscHint.innerHTML = `<kbd>ESC</kbd> back / close`;
    ensureTick();
  }

  function renderDoomSubbar(mode) {
    elSubLeft.innerHTML = "";
    elSubRight.innerHTML = "";
    const mkBtn = (parent, text, isActive, onClick) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = `crt-btn${isActive ? " active" : ""}`;
      b.textContent = text;
      b.onclick = onClick;
      parent.append(b);
      return b;
    };
    mkBtn(elSubLeft, "🔥 DOOM 1993 (MS-DOS)", mode === "doom-dos", () => startDoomDos());
    mkBtn(elSubLeft, "⚡ Mini-DOOM (Freelook ↑↓)", mode === "doom-mini", () => startDoomMini(doom.levelIndex));

    if (mode === "doom-dos") {
      const btnMouse = mkBtn(elSubRight, "🖱 Mouse Lock", dosMouseLock, () => {
        dosMouseLock = !dosMouseLock;
        btnMouse.classList.toggle("active", dosMouseLock);
        try { dosInstance?.setMouseCapture?.(dosMouseLock); } catch {}
        btnMouse.blur();
      });
      mkBtn(elSubRight, "↻ Reboot DOS", false, () => startDoomDos());
    } else {
      for (let i = 0; i < 3; i++) {
        mkBtn(elSubLeft, `E1M${i + 1}`, i === doom.levelIndex, () => startDoomMini(i));
      }
      mkBtn(elSubRight, "🗺 Map (M)", false, () => (doom.showMap = !doom.showMap));
      mkBtn(elSubRight, "↻ Restart (R)", false, () => startDoomMini(doom.levelIndex));
    }
  }

  async function startDoomDos() {
    leaveOnlinePongIfActive();
    const myGen = ++dosMountGen;
    await stopDos({ invalidate: false });
    if (!open || myGen !== dosMountGen) return;
    stopTick();
    dosMouseLock = true;
    activeGame = "doom-dos";
    elScreen.dataset.mode = "doom-dos";
    elMenu.hidden = true;
    elStage.hidden = false;
    btnBack.hidden = false;
    elTetrisSide.hidden = true;
    canvas.hidden = true;
    elDosMount.hidden = false;
    elDosMount.innerHTML = `<div class="crt-dos-status">BOOTING MS-DOS · LOADING DOOM (1993)…<br><small>Shareware Episode 1: Knee-Deep in the Dead</small></div>`;
    renderDoomSubbar("doom-dos");
    elHint.innerHTML = `Click screen to lock mouse · <kbd>Arrows</kbd> move · <kbd>Click</kbd>/<kbd>Ctrl</kbd> fire · <kbd>Space</kbd> open · <kbd>Esc</kbd> release`;
    elEscHint.innerHTML = `Use <b>◀ cartridges</b> or <b>✕ close</b> to exit`;

    elDosMount.innerHTML = "";
    const frame = document.createElement("iframe");
    frame.className = "crt-dos-frame";
    frame.title = "DOOM 1993 sandboxed player";
    frame.setAttribute("sandbox", "allow-scripts allow-pointer-lock");
    frame.referrerPolicy = "no-referrer";
    const sendToFrame = (type, value) => frame.contentWindow?.postMessage({ type, value }, "*");
    let disposed = false;
    const cleanup = () => {
      if (disposed) return;
      disposed = true;
      clearTimeout(startupTimer);
      window.removeEventListener("message", onFrameMessage);
    };
    const dosHandle = {
      stop() {
        cleanup();
        frame.contentWindow?.postMessage({ type: "stop" }, "*");
        frame.remove();
      },
      setMouseCapture: (value) => sendToFrame("capture", value),
      setVolume: (value) => sendToFrame("volume", value),
      setNoCloud: () => {},
    };
    const onFrameMessage = (event) => {
      if (event.source !== frame.contentWindow || event.origin !== "null" || !event.data || typeof event.data !== "object") return;
      if (event.data.type === "ready") {
        clearTimeout(startupTimer);
        dosHandle.setMouseCapture(dosMouseLock);
        dosHandle.setVolume(sfx.isMuted() ? 0 : 0.45);
        return;
      }
      if (event.data.type === "error" && open && activeGame === "doom-dos" && myGen === dosMountGen) {
        cleanup();
        // Keep 1993 DOOM available through the offline mini-DOOM if the isolated emulator fails.
        startDoomMini(0);
      }
    };
    window.addEventListener("message", onFrameMessage);
    const startupTimer = setTimeout(() => {
      if (!open || activeGame !== "doom-dos" || myGen !== dosMountGen) return;
      cleanup();
      startDoomMini(0);
    }, DOOM_STARTUP_TIMEOUT_MS);
    dosInstance = dosHandle;
    elDosMount.append(frame);
    frame.srcdoc = createDoomSandboxDocument();
  }

  function startDoomMini(levelIdx = 0) {
    leaveOnlinePongIfActive();
    stopDos();
    activeGame = "doom-mini";
    elScreen.dataset.mode = "";
    canvas.hidden = false;
    elMenu.hidden = true;
    elStage.hidden = false;
    btnBack.hidden = false;
    elTetrisSide.hidden = true;
    canvas.width = 640;
    canvas.height = 400;
    doom = createDoomState(levelIdx);
    doomShootQueued = false;
    doomInteractQueued = false;
    doomMouseYaw = 0;
    doomMousePitch = 0;
    renderDoomSubbar("doom-mini");
    elHint.innerHTML = `Click screen for Mouse Look (↑↓←→) · <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> move · <kbd>Click</kbd>/<kbd>Space</kbd> shoot · <kbd>M</kbd> map`;
    elEscHint.innerHTML = `<kbd>ESC</kbd> unlock / back`;
    ensureTick();
  }

  function submitTetrisIfOver() {
    if (!tetris.over || tetrisSubmitted) return;
    if (tetris.score <= 0 || tetris.elapsedMs < 2000) {
      tetrisSubmitted = true;
      return;
    }
    tetrisSubmitted = true;
    tetrisPendingSubmissions.set(tetrisRunSubmissionId, {
      score: tetris.score,
      lines: tetris.lines,
      level: tetris.level,
      durationMs: Math.round(tetris.elapsedMs),
    });
    savePendingTetrisSubmissions();
    flushPendingTetrisSubmissions(performance.now(), true);
  }

  function flushPendingTetrisSubmissions(now = performance.now(), force = false) {
    for (const [submissionId, payload] of tetrisPendingSubmissions) {
      if (!force && now < payload.retryAt) continue;
      clearTimeout(payload.timer);
      const sent = send({
        t: "tetris-score",
        submissionId,
        score: payload.score,
        lines: payload.lines,
        level: payload.level,
        durationMs: payload.durationMs,
      });
      const retryDelay = sent ? 5_000 : 1_000;
      payload.retryAt = now + retryDelay;
      payload.timer = setTimeout(() => flushPendingTetrisSubmissions(performance.now(), true), retryDelay);
      if (submissionId === tetrisRunSubmissionId && activeGame === "tetris") {
        elRankStatus.textContent = sent ? "SAVING…" : "WAITING FOR CONNECTION…";
      }
    }
  }

  // ---- Renderers for Pong & Tetris ----
  function drawPong() {
    ctx.fillStyle = "#06090f";
    ctx.fillRect(0, 0, PONG_W, PONG_H);
    ctx.fillStyle = "rgba(180, 255, 198, 0.25)";
    for (let y = 10; y < PONG_H; y += 22) ctx.fillRect(PONG_W / 2 - 2, y, 4, 12);

    ctx.fillStyle = "#9effb3";
    ctx.font = "bold 46px monospace";
    ctx.textAlign = "center";
    ctx.fillText(String(pong.s1), PONG_W * 0.28, 62);
    ctx.fillText(String(pong.s2), PONG_W * 0.72, 62);

    ctx.fillStyle = "rgba(158, 255, 179, 0.55)";
    ctx.font = "bold 11px monospace";
    ctx.fillText(pongOnlineRole === 2 ? "P1 (REMOTE)" : "P1", PONG_W * 0.28, 82);
    ctx.fillText(
      pong.mode === "cpu" ? `CPU · ${pong.difficulty.toUpperCase()}` : pongOnlineRole === 2 ? "P2 (YOU)" : "P2 (REMOTE)",
      PONG_W * 0.72,
      82,
    );

    ctx.fillStyle = "#9effb3";
    ctx.fillRect(PADDLE_MARGIN, Math.round(pong.p1y), PADDLE_W, PADDLE_H);
    ctx.fillRect(PONG_W - PADDLE_MARGIN - PADDLE_W, Math.round(pong.p2y), PADDLE_W, PADDLE_H);
    ctx.fillStyle = "#e8fff0";
    ctx.fillRect(Math.round(pong.bx - BALL_R), Math.round(pong.by - BALL_R), BALL_R * 2, BALL_R * 2);

    if (pong.mode === "online" && (!pongLocalReady || !pongOpponentReady)) {
      ctx.fillStyle = "rgba(6, 9, 15, 0.8)";
      ctx.fillRect(110, 160, 420, 76);
      ctx.strokeStyle = "#7cf292";
      ctx.strokeRect(110, 160, 420, 76);
      ctx.fillStyle = "#9effb3";
      ctx.font = "bold 15px monospace";
      ctx.fillText("WAITING FOR PLAYER 2…", PONG_W / 2, 194);
      ctx.font = "11px monospace";
      ctx.fillStyle = "#c9d7e8";
      ctx.fillText("Have a friend sit on the other floor cushion & open Pong", PONG_W / 2, 218);
    } else if (pong.winner) {
      ctx.fillStyle = "rgba(6, 9, 15, 0.84)";
      ctx.fillRect(140, 148, 360, 100);
      ctx.strokeStyle = "#ffd666";
      ctx.strokeRect(140, 148, 360, 100);
      ctx.fillStyle = "#ffd666";
      ctx.font = "bold 22px monospace";
      const label =
        pong.mode === "cpu"
          ? pong.winner === 1
            ? "YOU WIN!"
            : "CPU WINS!"
          : pong.winner === pongOnlineRole
            ? "YOU WIN!"
            : `PLAYER ${pong.winner} WINS!`;
      ctx.fillText(label, PONG_W / 2, 190);
      ctx.fillStyle = "#d9e4f5";
      ctx.font = "12px monospace";
      ctx.fillText("Press SPACE to play again", PONG_W / 2, 224);
    }
  }

  function drawMiniPiece(type, ox, oy, cell) {
    if (!type) return;
    ctx.fillStyle = PIECE_COLORS[type];
    for (const [x, y] of SHAPES[type][0]) {
      ctx.fillRect(ox + x * cell, oy + y * cell, cell - 1, cell - 1);
    }
  }

  function drawTetris() {
    ctx.fillStyle = "#070b14";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const cell = 20;
    const bx = 96;
    const by = 20;
    const bw = TETRIS_COLS * cell;
    const bh = TETRIS_ROWS * cell;

    ctx.fillStyle = "#0c1220";
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = "rgba(130, 180, 255, 0.12)";
    ctx.lineWidth = 1;
    for (let x = 1; x < TETRIS_COLS; x++) {
      ctx.beginPath();
      ctx.moveTo(bx + x * cell, by);
      ctx.lineTo(bx + x * cell, by + bh);
      ctx.stroke();
    }
    for (let y = 1; y < TETRIS_ROWS; y++) {
      ctx.beginPath();
      ctx.moveTo(bx, by + y * cell);
      ctx.lineTo(bx + bw, by + y * cell);
      ctx.stroke();
    }

    const drawBlock = (gx, gy, col, alpha = 1) => {
      const vy = gy - TETRIS_HIDDEN_ROWS;
      if (vy < 0 || vy >= TETRIS_ROWS) return;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = col;
      ctx.fillRect(bx + gx * cell + 1, by + vy * cell + 1, cell - 2, cell - 2);
      if (alpha > 0.5) {
        ctx.fillStyle = "rgba(255,255,255,0.28)";
        ctx.fillRect(bx + gx * cell + 1, by + vy * cell + 1, cell - 2, 3);
      }
      ctx.globalAlpha = 1;
    };

    for (let r = TETRIS_HIDDEN_ROWS; r < TETRIS_ROWS + TETRIS_HIDDEN_ROWS; r++) {
      for (let c = 0; c < TETRIS_COLS; c++) {
        const t = tetris.board[r][c];
        if (t) drawBlock(c, r, PIECE_COLORS[t]);
      }
    }

    if (tetris.current && !tetris.over) {
      const gy = ghostY(tetris);
      for (const [cx, cy] of pieceCells(tetris.current, tetris.current.x, gy)) {
        drawBlock(cx, cy, PIECE_COLORS[tetris.current.type], 0.25);
      }
      for (const [cx, cy] of pieceCells(tetris.current)) {
        drawBlock(cx, cy, PIECE_COLORS[tetris.current.type], 1);
      }
    }

    ctx.strokeStyle = "#4f7ec9";
    ctx.lineWidth = 2;
    ctx.strokeRect(bx - 1, by - 1, bw + 2, bh + 2);

    ctx.fillStyle = "#95a7cc";
    ctx.font = "bold 11px monospace";
    ctx.textAlign = "left";
    ctx.fillText("HOLD (C)", 14, 34);
    ctx.fillStyle = "#101728";
    ctx.fillRect(14, 42, 68, 52);
    ctx.strokeStyle = "#2b3b5c";
    ctx.strokeRect(14, 42, 68, 52);
    drawMiniPiece(tetris.hold, 22, 54, 13);

    const stat = (label, value, y) => {
      ctx.fillStyle = "#8a9cc2";
      ctx.font = "bold 10px monospace";
      ctx.fillText(label, 14, y);
      ctx.fillStyle = "#f2f6ff";
      ctx.font = "bold 15px monospace";
      ctx.fillText(String(value), 14, y + 18);
    };
    stat("SCORE", tetris.score, 128);
    stat("LINES", tetris.lines, 178);
    stat("LEVEL", tetris.level, 228);

    ctx.fillStyle = "#95a7cc";
    ctx.font = "bold 11px monospace";
    ctx.fillText("NEXT", 312, 34);
    ctx.fillStyle = "#101728";
    ctx.fillRect(312, 42, 74, 168);
    ctx.strokeStyle = "#2b3b5c";
    ctx.strokeRect(312, 42, 74, 168);
    for (let i = 0; i < 3; i++) {
      drawMiniPiece(tetris.queue[i], 322, 54 + i * 52, 13);
    }

    if (tetris.paused || tetris.over) {
      ctx.fillStyle = "rgba(6, 10, 18, 0.84)";
      ctx.fillRect(bx + 10, by + 135, bw - 20, 118);
      ctx.strokeStyle = tetris.over ? "#ff7066" : "#ffd666";
      ctx.strokeRect(bx + 10, by + 135, bw - 20, 118);
      ctx.textAlign = "center";
      ctx.fillStyle = tetris.over ? "#ff7c73" : "#ffd666";
      ctx.font = "bold 20px monospace";
      ctx.fillText(tetris.over ? "GAME OVER" : "PAUSED", bx + bw / 2, by + 172);
      ctx.fillStyle = "#e2ebff";
      ctx.font = "bold 12px monospace";
      if (tetris.over) {
        ctx.fillText(`SCORE: ${tetris.score.toLocaleString()}`, bx + bw / 2, by + 198);
        const note = tetrisLastRank > 0 ? `UNVERIFIED #${tetrisLastRank} GLOBAL` : "Press ENTER to retry";
        ctx.fillStyle = tetrisLastRank > 0 ? "#ffd666" : "#9eb2d9";
        ctx.fillText(note, bx + bw / 2, by + 224);
      } else {
        ctx.fillText("Press P to resume", bx + bw / 2, by + 206);
      }
    }
  }

  // ---- Main 60 fps loop while overlay is open ----
  function tick(now) {
    if (!open || !activeGame || activeGame === "doom-dos") {
      rafId = 0;
      return;
    }
    const dt = Math.min(0.05, Math.max(0.001, (now - (lastFrame || now)) / 1000));
    lastFrame = now;
    flushPendingTetrisSubmissions(now);

    if (activeGame === "pong") {
      const up = held.has("w") || held.has("arrowup");
      const down = held.has("s") || held.has("arrowdown");
      const dir = (down ? 1 : 0) - (up ? 1 : 0);

      if (pong.mode === "cpu") {
        const ev = stepPong(pong, dt, { p1Dir: dir, p1TargetY: pongPointerY });
        for (const e of ev) sfx[e]?.();
      } else {
        if (pongOnlineRole && !pongLocalReady && now >= pongReadyRetryAt) sendPongReady();
        if (pongLocalReady && pongOpponentReady) {
        if (pongOnlineRole === 1) {
          const ev = stepPong(pong, dt, {
            p1Dir: dir,
            p1TargetY: pongPointerY,
            p2TargetY: pongRemotePaddleY + PADDLE_H / 2,
          });
          for (const e of ev) sfx[e]?.();
          if (!pong.winner && now - pongLastSync > 45) {
            pongLastSync = now;
            send({ t: "pong", kind: "state", session: pongSession, snap: packPongSnapshot(pong) });
          } else if (ev.includes("win")) {
            send({ t: "pong", kind: "state", session: pongSession, snap: packPongSnapshot(pong) });
          }
        } else if (pongOnlineRole === 2) {
          // P2 moves own paddle smoothly & predicts ball motion without overwriting authoritative score/winner
          const savedS1 = pong.s1,
            savedS2 = pong.s2,
            savedW = pong.winner;
          const ev = stepPong(pong, dt, {
            p1TargetY: pong.p1y + PADDLE_H / 2,
            p2Dir: dir,
            p2TargetY: pongPointerY,
          });
          pong.s1 = savedS1;
          pong.s2 = savedS2;
          pong.winner = savedW;
          for (const e of ev) if (e === "paddle" || e === "wall") sfx[e]?.();
          if (now - pongLastSync > 45) {
            pongLastSync = now;
            send({ t: "pong", kind: "paddle", session: pongSession, y: Math.round(pong.p2y * 10) / 10 });
          }
        }
        }
      }
      drawPong();
    } else if (activeGame === "tetris") {
      const res = stepTetris(tetris, dt * 1000);
      if (res.cleared) sfx.clear(res.cleared);
      else if (res.locked) sfx.drop();
      if (res.over) submitTetrisIfOver();
      drawTetris();
    } else if (activeGame === "doom-mini") {
      const forward = (held.has("w") || held.has("arrowup") ? 1 : 0) - (held.has("s") || held.has("arrowdown") ? 1 : 0);
      const strafe = (held.has("d") ? 1 : 0) - (held.has("a") ? 1 : 0);
      const turn = (held.has("arrowright") || held.has("e") ? 1 : 0) - (held.has("arrowleft") || held.has("q") ? 1 : 0);
      const turnDelta = doomMouseYaw;
      const pitchDelta = doomMousePitch;
      doomMouseYaw = 0;
      doomMousePitch = 0;
      const ev = stepDoom(doom, dt, {
        forward,
        strafe,
        turn,
        turnDelta,
        pitchDelta,
        shoot: doomShootQueued || held.has(" "),
        interact: doomInteractQueued,
      });
      doomShootQueued = false;
      doomInteractQueued = false;
      for (const e of ev) {
        if (e === "shoot") sfx.shoot();
        else if (e === "hit" || e === "kill") sfx.hit();
        else if (e === "hurt" || e === "dead") sfx.hurt();
        else if (e === "pickup" || e === "door" || e === "victory") sfx.pickup();
        else if (e === "next-level") {
          sfx.pickup();
          renderDoomSubbar("doom-mini");
        }
      }
      doomRenderer.render(ctx, canvas.width, canvas.height, doom, now);
    }

    rafId = requestAnimationFrame(tick);
  }

  // ---- Input Handling (100% isolated from lofi-lobby; passes keys straight to DOSBox during DOOM 1993) ----
  function onKeyDown(e) {
    if (!open) return;

    if (e.key === "Tab") {
      const focusable = [...root.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), iframe:not([tabindex="-1"]), [tabindex]:not([tabindex="-1"])')]
        .filter((el) => !el.hidden && el.getAttribute("aria-hidden") !== "true" && el.getClientRects().length > 0);
      if (!focusable.length) {
        e.preventDefault();
      } else {
        const first = focusable[0];
        const last = focusable.at(-1);
        if (e.shiftKey && (document.activeElement === first || !root.contains(document.activeElement))) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && (document.activeElement === last || !root.contains(document.activeElement))) {
          e.preventDefault();
          first.focus();
        }
      }
    }
    if (["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName)) return;
    // Let literal 1993 DOOM (js-dos v8) receive all keyboard input directly
    if (activeGame === "doom-dos") return;

    // Allow browser shortcuts (Ctrl+R, Ctrl+W, Ctrl+C, Alt+Tab, etc.) while keeping them out of lofi-lobby
    if (e.ctrlKey || e.metaKey || e.altKey) {
      e.stopImmediatePropagation();
      return;
    }

    // Isolate ALL plain keys from leaking into lofi-lobby behind the CRT overlay (both menu and active games)
    e.stopImmediatePropagation();
    const k = e.key.toLowerCase();

    if (k === "escape") {
      e.preventDefault();
      if (activeGame) showMenu();
      else close();
      return;
    }
    if (!activeGame) {
      if (k.startsWith("arrow")) e.preventDefault();
      return;
    }

    if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) {
      e.preventDefault();
    }

    if (activeGame === "pong") {
      held.add(k);
      pongPointerY = null;
      if (k === " " && pong.winner) requestPongRestart();
    } else if (activeGame === "tetris") {
      if (k === "p" && !e.repeat && !tetris.over) tetris.paused = !tetris.paused;
      else if (k === "enter" && tetris.over) startTetris();
      else if (!tetris.paused && !tetris.over) {
        if (k === "arrowleft" || k === "a") moveTetris(tetris, -1, 0);
        else if (k === "arrowright" || k === "d") moveTetris(tetris, 1, 0);
        else if (k === "arrowdown" || k === "s") moveTetris(tetris, 0, 1);
        else if ((k === "arrowup" || k === "w" || k === "x") && !e.repeat) rotateTetris(tetris, 1);
        else if (k === "z" && !e.repeat) rotateTetris(tetris, -1);
        else if ((k === "c" || k === "shift") && !e.repeat) holdTetris(tetris);
        else if (k === " " && !e.repeat) {
          const r = hardDropTetris(tetris);
          if (r.cleared) sfx.clear(r.cleared);
          else sfx.drop();
          if (tetris.over) submitTetrisIfOver();
        }
      }
    } else if (activeGame === "doom-mini") {
      held.add(k);
      if (k === " " && !e.repeat) doomShootQueued = true;
      if (k === "e" && !e.repeat) doomInteractQueued = true;
      if (k === "m" && !e.repeat) doom.showMap = !doom.showMap;
      if (k === "r" && !e.repeat) startDoomMini(doom.levelIndex);
    }
  }

  function onKeyUp(e) {
    if (!open || activeGame === "doom-dos") return;
    held.delete(e.key.toLowerCase());
  }

  addEventListener("keydown", onKeyDown, true);
  addEventListener("keyup", onKeyUp, true);
  addEventListener("blur", () => held.clear());
  document.addEventListener("focusin", (event) => {
    if (!open || root.contains(event.target)) return;
    const target = root.querySelector('.crt-cart:not([hidden])') || btnClose;
    target.focus({ preventScroll: true });
  });

  document.addEventListener("mousemove", (e) => {
    if (!open || activeGame !== "doom-mini") return;
    if (document.pointerLockElement !== canvas) return;
    doomMouseYaw += e.movementX * 0.0028;
    doomMousePitch -= e.movementY * 0.0042;
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!open || activeGame !== "pong") return;
    const r = canvas.getBoundingClientRect();
    pongPointerY = ((e.clientY - r.top) / r.height) * PONG_H;
  });
  canvas.addEventListener("pointerdown", (e) => {
    if (!open) return;
    if (activeGame === "doom-mini") {
      if (document.pointerLockElement !== canvas) {
        try { canvas.requestPointerLock?.()?.catch?.(() => {}); } catch {}
      }
      doomShootQueued = true;
    } else if (activeGame === "pong") {
      const r = canvas.getBoundingClientRect();
      pongPointerY = ((e.clientY - r.top) / r.height) * PONG_H;
    }
  });

  root.querySelectorAll(".crt-cart").forEach((btn) => {
    btn.addEventListener("click", () => {
      const c = btn.dataset.cart;
      if (c === "pong") startPong("cpu", "classic");
      else if (c === "tetris") startTetris();
      else if (c === "doom") startDoomDos();
    });
  });
  btnBack.addEventListener("click", () => showMenu());
  btnMute.addEventListener("click", () => {
    const m = sfx.toggle();
    btnMute.textContent = m ? "🔇 muted" : "🔊 sfx";
    try { dosInstance?.setVolume?.(m ? 0 : 0.45); } catch {}
    btnMute.blur();
  });
  btnClose.addEventListener("click", () => close());
  root.addEventListener("click", (e) => {
    if (e.target === root) close();
  });

  function show(initialGame = null) {
    if (open) return;
    triggerElement = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    open = true;
    root.hidden = false;
    btnClose.focus({ preventScroll: true });
    lastFrame = performance.now();
    send({ t: "tetris-top" });
    flushPendingTetrisSubmissions(performance.now(), true);
    if (initialGame === "pong") startPong("cpu", "classic");
    else if (!touch && initialGame === "tetris") startTetris();
    else if (!touch && initialGame === "doom") startDoomDos();
    else showMenu();
  }

  function close() {
    if (!open) return;
    leaveOnlinePongIfActive();
    stopDos();
    stopTick();
    open = false;
    activeGame = null;
    held.clear();
    root.hidden = true;
    const returnFocus = triggerElement;
    triggerElement = null;
    if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
  }

  /** Handle incoming WebSocket messages (`tetris-top`, `pong`). */
  function onMessage(m) {
    if (m.t === "tetris-top") {
      if (Array.isArray(m.top)) tetrisTop = m.top;
      renderRankList();
    } else if (m.t === "tetris-result") {
      const pending = tetrisPendingSubmissions.get(m.submissionId);
      if (!pending) return;
      if (Array.isArray(m.top)) {
        tetrisTop = m.top;
        renderRankList();
      }
      if (m.status === "retry") {
        pending.retryAt = performance.now() + Math.max(500, Number(m.retryAfterMs) || 1_000);
        if (m.submissionId === tetrisRunSubmissionId) elRankStatus.textContent = "RETRYING…";
      } else if (["ranked", "not-ranked", "rejected"].includes(m.status)) {
        clearTimeout(pending.timer);
        tetrisPendingSubmissions.delete(m.submissionId);
        savePendingTetrisSubmissions();
        if (m.submissionId === tetrisRunSubmissionId) {
          tetrisLastRank = m.status === "ranked" && Number.isInteger(m.rank) ? m.rank : 0;
          elRankStatus.textContent = m.status === "ranked" ? `NEW #${m.rank}!` : m.status === "not-ranked" ? "OUTSIDE TOP 10" : "SCORE REJECTED";
        }
      }
    } else if (m.t === "pong") {
      if (m.kind === "leave-ack") {
        const pending = pongPendingLeaves.get(m.session);
        if (pending && m.accepted === true) {
          clearTimeout(pending.timer);
          pongPendingLeaves.delete(m.session);
        }
        return;
      }
      if (activeGame !== "pong" || !pongOnlineRole) return;
      if (m.kind === "ready-ack") {
        if (m.session !== pongSession) return;
        pongLocalReady = m.ready === true;
        pongOpponentReady = m.peerReady === true;
        maybeStartOnlinePong();
      } else if (m.kind === "ready") {
        pongPeerSession = typeof m.session === "string" ? m.session : "";
        pongOpponentReady = true;
        maybeStartOnlinePong();
      } else if (m.kind === "rematch" && pongOnlineRole === 1) {
        if (pongPeerSession && m.session !== pongPeerSession) return;
        pong = createPongState({ mode: "online", seed: Date.now() & 0xffff });
        serveBall(pong, 1);
        send({ t: "pong", kind: "state", session: pongSession, snap: packPongSnapshot(pong) });
      } else if (m.kind === "leave") {
        if (pongPeerSession && m.session && m.session !== pongPeerSession) return;
        pongPeerSession = "";
        pongOpponentReady = false;
        pongLocalReady = false;
        pongMatchStarted = false;
        pongReadyRetryAt = 0;
      } else if (m.kind === "paddle" && pongOnlineRole === 1 && Number.isFinite(m.y)) {
        if (pongPeerSession && m.session !== pongPeerSession) return;
        pongRemotePaddleY = Math.max(0, Math.min(PONG_H - PADDLE_H, m.y));
      } else if (m.kind === "state" && pongOnlineRole === 2 && m.snap) {
        if (pongPeerSession && m.session !== pongPeerSession) return;
        const prevS1 = pong.s1,
          prevS2 = pong.s2,
          prevW = pong.winner;
        applyPongSnapshot(pong, m.snap);
        if (!prevW && pong.winner) sfx.win();
        else if (pong.s1 > prevS1 || pong.s2 > prevS2) sfx.score();
      }
    }
  }

  function onSocketOpen() {
    for (const session of pongPendingLeaves.keys()) sendPongLeave(session);
    flushPendingTetrisSubmissions(performance.now(), true);
    if (activeGame === "pong" && pongOnlineRole) {
      pongLocalReady = false;
      pongOpponentReady = false;
      pongPeerSession = "";
      pongMatchStarted = false;
      pongReadyRetryAt = 0;
      sendPongReady();
    }
  }

  return {
    show,
    close,
    isOpen: () => open,
    activeGame: () => (activeGame === "doom-dos" || activeGame === "doom-mini" ? "doom" : activeGame),
    onMessage,
    onSocketOpen,
  };
}
