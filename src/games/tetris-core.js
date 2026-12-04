// Pure solo Tetris engine (zero DOM / Canvas imports so Node unit tests run directly).
// Classic 10x20 board with 7-bag randomizer, wall kicks, ghost projection, hold piece, and level gravity.

export const TETRIS_COLS = 10;
export const TETRIS_ROWS = 20;
export const TETRIS_HIDDEN_ROWS = 2;
export const TETRIS_TOTAL_ROWS = TETRIS_ROWS + TETRIS_HIDDEN_ROWS;

export const PIECE_TYPES = ["I", "O", "T", "S", "Z", "J", "L"];

export const PIECE_COLORS = {
  I: "#4be4f2",
  O: "#f7d84b",
  T: "#c166f5",
  S: "#58e06c",
  Z: "#f25555",
  J: "#4b89ff",
  L: "#f7973e",
};

// 4 rotation states per piece in local (x, y) offsets within a 4x4 (or 3x3) box
export const SHAPES = {
  I: [
    [[0, 1], [1, 1], [2, 1], [3, 1]],
    [[2, 0], [2, 1], [2, 2], [2, 3]],
    [[0, 2], [1, 2], [2, 2], [3, 2]],
    [[1, 0], [1, 1], [1, 2], [1, 3]],
  ],
  O: [
    [[1, 0], [2, 0], [1, 1], [2, 1]],
    [[1, 0], [2, 0], [1, 1], [2, 1]],
    [[1, 0], [2, 0], [1, 1], [2, 1]],
    [[1, 0], [2, 0], [1, 1], [2, 1]],
  ],
  T: [
    [[1, 0], [0, 1], [1, 1], [2, 1]],
    [[1, 0], [1, 1], [2, 1], [1, 2]],
    [[0, 1], [1, 1], [2, 1], [1, 2]],
    [[1, 0], [0, 1], [1, 1], [1, 2]],
  ],
  S: [
    [[1, 0], [2, 0], [0, 1], [1, 1]],
    [[1, 0], [1, 1], [2, 1], [2, 2]],
    [[1, 1], [2, 1], [0, 2], [1, 2]],
    [[0, 0], [0, 1], [1, 1], [1, 2]],
  ],
  Z: [
    [[0, 0], [1, 0], [1, 1], [2, 1]],
    [[2, 0], [1, 1], [2, 1], [1, 2]],
    [[0, 1], [1, 1], [1, 2], [2, 2]],
    [[1, 0], [0, 1], [1, 1], [0, 2]],
  ],
  J: [
    [[0, 0], [0, 1], [1, 1], [2, 1]],
    [[1, 0], [2, 0], [1, 1], [1, 2]],
    [[0, 1], [1, 1], [2, 1], [2, 2]],
    [[1, 0], [1, 1], [0, 2], [1, 2]],
  ],
  L: [
    [[2, 0], [0, 1], [1, 1], [2, 1]],
    [[1, 0], [1, 1], [1, 2], [2, 2]],
    [[0, 1], [1, 1], [2, 1], [0, 2]],
    [[0, 0], [1, 0], [1, 1], [1, 2]],
  ],
};

const LINE_POINTS = [0, 100, 300, 500, 800];
const KICKS_NORMAL = [[0, 0], [-1, 0], [1, 0], [0, -1], [-1, -1], [1, -1], [0, 1]];
const KICKS_I = [[0, 0], [-1, 0], [1, 0], [-2, 0], [2, 0], [0, -1], [0, 1]];

function nextRand(s) {
  s.rng = (Math.imul(s.rng, 1664525) + 1013904223) >>> 0;
  return s.rng / 4294967296;
}

function refillBag(s) {
  const bag = [...PIECE_TYPES];
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(nextRand(s) * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  s.queue.push(...bag);
}

export function gravityIntervalMs(level) {
  return Math.max(75, Math.round(800 * Math.pow(0.84, Math.max(0, level - 1))));
}

export function createTetrisState({ seed = 1337, now = 0 } = {}) {
  const board = Array.from({ length: TETRIS_TOTAL_ROWS }, () => Array(TETRIS_COLS).fill(null));
  const s = {
    board,
    queue: [],
    current: null,
    hold: null,
    holdUsed: false,
    score: 0,
    lines: 0,
    level: 1,
    over: false,
    paused: false,
    dropTimerMs: 0,
    startedAt: now,
    elapsedMs: 0,
    lastClear: 0,
    rng: (seed >>> 0) || 1,
  };
  refillBag(s);
  refillBag(s);
  spawnNext(s);
  return s;
}

export function pieceCells(piece, x = piece.x, y = piece.y, rot = piece.rot) {
  const offs = SHAPES[piece.type][rot & 3];
  return offs.map(([ox, oy]) => [x + ox, y + oy]);
}

export function fits(board, piece, x, y, rot = piece.rot) {
  for (const [cx, cy] of pieceCells(piece, x, y, rot)) {
    if (cx < 0 || cx >= TETRIS_COLS || cy >= TETRIS_TOTAL_ROWS) return false;
    if (cy >= 0 && board[cy][cx]) return false;
  }
  return true;
}

export function ghostY(s) {
  if (!s.current) return 0;
  let y = s.current.y;
  while (fits(s.board, s.current, s.current.x, y + 1, s.current.rot)) y++;
  return y;
}

function spawnPiece(s, type) {
  const p = { type, rot: 0, x: 3, y: 0 };
  if (!fits(s.board, p, p.x, p.y, p.rot)) {
    s.current = p;
    s.over = true;
    return false;
  }
  s.current = p;
  s.dropTimerMs = 0;
  return true;
}

function spawnNext(s) {
  if (s.queue.length < 7) refillBag(s);
  const type = s.queue.shift();
  s.holdUsed = false;
  return spawnPiece(s, type);
}

export function moveTetris(s, dx, dy = 0) {
  if (s.over || s.paused || !s.current) return false;
  if (!fits(s.board, s.current, s.current.x + dx, s.current.y + dy, s.current.rot)) return false;
  s.current.x += dx;
  s.current.y += dy;
  if (dy > 0) {
    s.score += dy;
    s.dropTimerMs = 0;
  }
  return true;
}

export function rotateTetris(s, dir = 1) {
  if (s.over || s.paused || !s.current) return false;
  const nextRot = (s.current.rot + (dir >= 0 ? 1 : 3)) & 3;
  const kicks = s.current.type === "I" ? KICKS_I : KICKS_NORMAL;
  for (const [kx, ky] of kicks) {
    if (fits(s.board, s.current, s.current.x + kx, s.current.y + ky, nextRot)) {
      s.current.x += kx;
      s.current.y += ky;
      s.current.rot = nextRot;
      return true;
    }
  }
  return false;
}

export function holdTetris(s) {
  if (s.over || s.paused || !s.current || s.holdUsed) return false;
  const curType = s.current.type;
  s.holdUsed = true;
  if (s.hold) {
    const swap = s.hold;
    s.hold = curType;
    spawnPiece(s, swap);
  } else {
    s.hold = curType;
    if (s.queue.length < 7) refillBag(s);
    spawnPiece(s, s.queue.shift());
  }
  return true;
}

function lockCurrent(s) {
  const p = s.current;
  if (!p) return 0;
  const cells = pieceCells(p);
  if (cells.some(([, cy]) => cy < 0)) {
    s.over = true;
    return 0;
  }
  let aboveTop = true;
  for (const [cx, cy] of cells) {
    if (cy >= 0 && cy < TETRIS_TOTAL_ROWS && cx >= 0 && cx < TETRIS_COLS) {
      s.board[cy][cx] = p.type;
    }
    if (cy >= TETRIS_HIDDEN_ROWS) aboveTop = false;
  }
  if (aboveTop) {
    s.over = true;
    return 0;
  }

  // Clear filled rows
  let cleared = 0;
  for (let r = TETRIS_TOTAL_ROWS - 1; r >= 0; r--) {
    if (s.board[r].every(Boolean)) {
      s.board.splice(r, 1);
      s.board.unshift(Array(TETRIS_COLS).fill(null));
      cleared++;
      r++;
    }
  }
  s.lastClear = cleared;
  if (cleared > 0) {
    s.score += (LINE_POINTS[cleared] || 800) * s.level;
    s.lines += cleared;
    s.level = Math.min(99, 1 + Math.floor(s.lines / 10));
  }
  spawnNext(s);
  return cleared;
}

export function hardDropTetris(s) {
  if (s.over || s.paused || !s.current) return { dropped: 0, cleared: 0 };
  const gy = ghostY(s);
  const dropped = gy - s.current.y;
  s.current.y = gy;
  s.score += dropped * 2;
  const cleared = lockCurrent(s);
  return { dropped, cleared };
}

/**
 * Advance Tetris gravity timer by `dtMs` milliseconds.
 * @returns {{ locked: boolean, cleared: number, over: boolean }}
 */
export function stepTetris(s, dtMs) {
  if (s.over || s.paused || !s.current) return { locked: false, cleared: 0, over: s.over };
  const stepMs = Math.min(Math.max(dtMs, 0), 100);
  s.elapsedMs += stepMs;
  s.dropTimerMs += stepMs;
  const interval = gravityIntervalMs(s.level);
  if (s.dropTimerMs < interval) return { locked: false, cleared: 0, over: false };
  s.dropTimerMs -= interval;
  if (fits(s.board, s.current, s.current.x, s.current.y + 1, s.current.rot)) {
    s.current.y++;
    return { locked: false, cleared: 0, over: false };
  }
  const cleared = lockCurrent(s);
  return { locked: true, cleared, over: s.over };
}
