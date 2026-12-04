// Pure Atari Pong game core (zero DOM / Canvas imports so Node unit tests run directly).
// Supports Solo vs CPU (3 difficulties) and Online 2P (P1 authoritative ball + P2 paddle sync).

export const PONG_W = 640;
export const PONG_H = 400;
export const PADDLE_W = 12;
export const PADDLE_H = 74;
export const PADDLE_MARGIN = 26;
export const BALL_R = 7;
export const WIN_SCORE = 7;
export const PADDLE_SPEED = 360;
export const BASE_BALL_SPEED = 300;
export const MAX_BALL_SPEED = 620;
export const SERVE_PAUSE_S = 0.65;

export const CPU_PRESETS = {
  chill: { speed: 215, deadzone: 16, error: 26 },
  classic: { speed: 295, deadzone: 10, error: 14 },
  turbo: { speed: 370, deadzone: 6, error: 5 },
};

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function createPongState({ mode = "cpu", difficulty = "classic", seed = 1 } = {}) {
  const s = {
    mode, // "cpu" | "online"
    difficulty: CPU_PRESETS[difficulty] ? difficulty : "classic",
    p1y: PONG_H / 2 - PADDLE_H / 2,
    p2y: PONG_H / 2 - PADDLE_H / 2,
    bx: PONG_W / 2,
    by: PONG_H / 2,
    vx: BASE_BALL_SPEED,
    vy: 60,
    s1: 0,
    s2: 0,
    winner: 0, // 0 = playing, 1 = P1, 2 = P2/CPU
    serveTimer: SERVE_PAUSE_S,
    serveDir: 1,
    rally: 0,
    aiTargetY: PONG_H / 2,
    rng: (seed >>> 0) || 1,
  };
  serveBall(s, 1);
  return s;
}

function nextRand(s) {
  s.rng = (Math.imul(s.rng, 1664525) + 1013904223) >>> 0;
  return s.rng / 4294967296;
}

export function serveBall(s, dir = 1) {
  s.bx = PONG_W / 2;
  s.by = PONG_H / 2;
  const ang = (nextRand(s) - 0.5) * 0.7;
  s.vx = Math.cos(ang) * BASE_BALL_SPEED * (dir >= 0 ? 1 : -1);
  s.vy = Math.sin(ang) * BASE_BALL_SPEED;
  s.serveTimer = SERVE_PAUSE_S;
  s.serveDir = dir >= 0 ? 1 : -1;
  s.rally = 0;
  s.aiTargetY = PONG_H / 2;
}

/**
 * Step Atari Pong physics by `dt` seconds.
 * @param {object} s state
 * @param {number} dt delta time in seconds
 * @param {{ p1Dir?: number, p2Dir?: number, p1TargetY?: number | null, p2TargetY?: number | null }} input
 * @returns {Array<"wall" | "paddle" | "score" | "win">} events triggered this step
 */
export function stepPong(s, dt, input = {}) {
  const events = [];
  const stepDt = Math.min(Math.max(dt, 0), 0.05);
  if (stepDt <= 0 || s.winner) return events;

  const maxPaddleY = PONG_H - PADDLE_H;
  const p1StartY = s.p1y;
  const p2StartY = s.p2y;

  // Player 1 paddle (left)
  if (typeof input.p1TargetY === "number" && Number.isFinite(input.p1TargetY)) {
    const target = clamp(input.p1TargetY - PADDLE_H / 2, 0, maxPaddleY);
    const d = target - s.p1y;
    s.p1y += clamp(d, -PADDLE_SPEED * 1.4 * stepDt, PADDLE_SPEED * 1.4 * stepDt);
  } else if (input.p1Dir) {
    s.p1y = clamp(s.p1y + Math.sign(input.p1Dir) * PADDLE_SPEED * stepDt, 0, maxPaddleY);
  }

  // Player 2 paddle (right) — CPU AI or remote/local P2
  if (s.mode === "cpu") {
    const cpu = CPU_PRESETS[s.difficulty] || CPU_PRESETS.classic;
    const desiredCenter = s.vx > 0 ? s.aiTargetY : PONG_H / 2;
    const center = s.p2y + PADDLE_H / 2;
    const diff = desiredCenter - center;
    if (Math.abs(diff) > cpu.deadzone) {
      s.p2y = clamp(s.p2y + Math.sign(diff) * cpu.speed * stepDt, 0, maxPaddleY);
    }
  } else if (typeof input.p2TargetY === "number" && Number.isFinite(input.p2TargetY)) {
    const target = clamp(input.p2TargetY - PADDLE_H / 2, 0, maxPaddleY);
    const d = target - s.p2y;
    s.p2y += clamp(d, -PADDLE_SPEED * 1.4 * stepDt, PADDLE_SPEED * 1.4 * stepDt);
  } else if (input.p2Dir) {
    s.p2y = clamp(s.p2y + Math.sign(input.p2Dir) * PADDLE_SPEED * stepDt, 0, maxPaddleY);
  }

  if (s.serveTimer > 0) {
    s.serveTimer = Math.max(0, s.serveTimer - stepDt);
    return events;
  }

  // Resolve wall and paddle contacts at the time they occur, then simulate the rest of the step.
  const p1Front = PADDLE_MARGIN + PADDLE_W;
  const p2Front = PONG_W - PADDLE_MARGIN - PADDLE_W;
  let elapsed = 0;
  let checkedP1 = false;
  let checkedP2 = false;
  while (elapsed < stepDt) {
    const remaining = stepDt - elapsed;
    let eventTime = remaining;
    let eventType = null;
    const chooseEvent = (type, time) => {
      if (time >= 0 && time <= eventTime && (eventType === null || time < eventTime)) {
        eventTime = time;
        eventType = type;
      }
    };

    if (s.vy < 0) chooseEvent("wall-top", Math.max(0, (BALL_R - s.by) / s.vy));
    else if (s.vy > 0) chooseEvent("wall-bottom", Math.max(0, (PONG_H - BALL_R - s.by) / s.vy));
    if (!checkedP1 && s.vx < 0 && s.bx + BALL_R >= PADDLE_MARGIN) {
      chooseEvent("p1", Math.max(0, (p1Front + BALL_R - s.bx) / s.vx));
    }
    if (!checkedP2 && s.vx > 0 && s.bx - BALL_R <= PONG_W - PADDLE_MARGIN) {
      chooseEvent("p2", Math.max(0, (p2Front - BALL_R - s.bx) / s.vx));
    }

    s.bx += s.vx * eventTime;
    s.by += s.vy * eventTime;
    elapsed += eventTime;

    if (eventType === "wall-top") {
      s.by = BALL_R;
      s.vy = Math.abs(s.vy);
      events.push("wall");
    } else if (eventType === "wall-bottom") {
      s.by = PONG_H - BALL_R;
      s.vy = -Math.abs(s.vy);
      events.push("wall");
    } else if (eventType === "p1" || eventType === "p2") {
      const isP1 = eventType === "p1";
      const startY = isP1 ? p1StartY : p2StartY;
      const endY = isP1 ? s.p1y : s.p2y;
      const paddleY = startY + (endY - startY) * (elapsed / stepDt);
      if (s.by + BALL_R >= paddleY && s.by - BALL_R <= paddleY + PADDLE_H) {
        const faceX = isP1 ? p1Front + BALL_R : p2Front - BALL_R;
        s.bx = faceX;
        const rel = clamp((s.by - (paddleY + PADDLE_H / 2)) / (PADDLE_H / 2), -1, 1);
        const speed = Math.min(MAX_BALL_SPEED, Math.hypot(s.vx, s.vy) * 1.06 + 10);
        const ang = rel * (Math.PI * 0.31);
        s.vx = (isP1 ? 1 : -1) * Math.cos(ang) * speed;
        s.vy = Math.sin(ang) * speed;
        s.rally++;
        if (isP1) {
          // Re-pick slight AI aim offset on each return so CPU feels natural.
          const cpu = CPU_PRESETS[s.difficulty] || CPU_PRESETS.classic;
          s.aiTargetY = clamp(s.by + (nextRand(s) - 0.5) * cpu.error * 2.2, 24, PONG_H - 24);
        }
        events.push("paddle");
      }
      if (isP1) checkedP1 = true;
      else checkedP2 = true;
    } else {
      break;
    }

    if (eventTime === 0 && eventType === null) break;
  }

  // Update AI tracking gently as ball travels right
  if (s.mode === "cpu" && s.vx > 0) {
    const cpu = CPU_PRESETS[s.difficulty] || CPU_PRESETS.classic;
    s.aiTargetY += (s.by - s.aiTargetY) * Math.min(1, stepDt * (cpu.speed / 120));
  }

  // Scoring
  if (s.bx + BALL_R < 0) {
    s.s2++;
    events.push("score");
    if (s.s2 >= WIN_SCORE) {
      s.winner = 2;
      events.push("win");
    } else {
      serveBall(s, -1);
    }
  } else if (s.bx - BALL_R > PONG_W) {
    s.s1++;
    events.push("score");
    if (s.s1 >= WIN_SCORE) {
      s.winner = 1;
      events.push("win");
    } else {
      serveBall(s, 1);
    }
  }

  return events;
}

/** Serialize lightweight authoritative snapshot for P1 -> P2 WebSocket sync (~20 Hz). */
export function packPongSnapshot(s) {
  return {
    bx: Math.round(s.bx * 10) / 10,
    by: Math.round(s.by * 10) / 10,
    vx: Math.round(s.vx * 10) / 10,
    vy: Math.round(s.vy * 10) / 10,
    p1y: Math.round(s.p1y * 10) / 10,
    s1: s.s1,
    s2: s.s2,
    w: s.winner,
    st: Math.round(s.serveTimer * 100) / 100,
  };
}

/** Apply P1 authoritative snapshot on P2 client (preserving P2's own responsive local paddle). */
export function applyPongSnapshot(s, snap) {
  if (!snap || typeof snap !== "object") return;
  if (Number.isFinite(snap.bx)) s.bx = clamp(snap.bx, -BALL_R, PONG_W + BALL_R);
  if (Number.isFinite(snap.by)) s.by = clamp(snap.by, 0, PONG_H);
  if (Number.isFinite(snap.vx)) s.vx = clamp(snap.vx, -MAX_BALL_SPEED * 1.2, MAX_BALL_SPEED * 1.2);
  if (Number.isFinite(snap.vy)) s.vy = clamp(snap.vy, -MAX_BALL_SPEED * 1.2, MAX_BALL_SPEED * 1.2);
  if (Number.isFinite(snap.p1y)) s.p1y = clamp(snap.p1y, 0, PONG_H - PADDLE_H);
  if (Number.isInteger(snap.s1)) s.s1 = clamp(snap.s1, 0, WIN_SCORE);
  if (Number.isInteger(snap.s2)) s.s2 = clamp(snap.s2, 0, WIN_SCORE);
  if (snap.w === 0 || snap.w === 1 || snap.w === 2) s.winner = snap.w;
  if (Number.isFinite(snap.st)) s.serveTimer = clamp(snap.st, 0, SERVE_PAUSE_S + 0.5);
}
