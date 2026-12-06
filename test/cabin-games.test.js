import test from "node:test";
import assert from "node:assert/strict";
import {
  PONG_W,
  PONG_H,
  PADDLE_H,
  WIN_SCORE,
  MAX_BALL_SPEED,
  createPongState,
  stepPong,
  packPongSnapshot,
  applyPongSnapshot,
} from "../src/games/pong-core.js";
import {
  TETRIS_COLS,
  TETRIS_TOTAL_ROWS,
  PIECE_TYPES,
  createTetrisState,
  moveTetris,
  rotateTetris,
  holdTetris,
  hardDropTetris,
  stepTetris,
  ghostY,
} from "../src/games/tetris-core.js";
import {
  TETRIS_TOP_LIMIT,
  validateTetrisRun,
  mergeTetrisTop,
} from "../src/games/tetris-rank.js";
import {
  DOOM_LEVELS,
  createDoomState,
  castRay,
  interactDoom,
  shootDoom,
  stepDoom,
  isSolidTile,
  tileAt,
} from "../src/games/doom-core.js";
import { createTetrisSubmissionQueue } from "../src/games/tetris-queue.js";

// ---- 1. Atari Pong ----
test("pong-core: ball bounces off top/bottom walls, accelerates on paddle hit capped at MAX_BALL_SPEED, and declares winner at 7", () => {
  const s = createPongState({ mode: "cpu", difficulty: "classic", seed: 42 });
  s.serveTimer = 0;
  // Wall bounce
  s.bx = 300;
  s.by = 4;
  s.vx = 200;
  s.vy = -250;
  const wallEv = stepPong(s, 0.03);
  assert.ok(wallEv.includes("wall"), "bounced off top wall");
  assert.ok(s.vy > 0, "vy flipped downward");

  // Paddle hit acceleration & cap
  s.bx = 46;
  s.by = s.p1y + PADDLE_H / 2;
  s.vx = -600;
  s.vy = 0;
  const padEv = stepPong(s, 0.02);
  assert.ok(padEv.includes("paddle"), "paddle collision detected");
  assert.ok(s.vx > 0, "ball reflected right");
  assert.ok(Math.hypot(s.vx, s.vy) <= MAX_BALL_SPEED + 1, "ball speed stays capped");

  // Win condition at WIN_SCORE
  s.s1 = WIN_SCORE - 1;
  s.bx = PONG_W + 20;
  s.vx = 300;
  const winEv = stepPong(s, 0.02);
  assert.ok(winEv.includes("score") && winEv.includes("win"));
  assert.equal(s.winner, 1);

  // Snapshot pack & apply round-trip
  const p2 = createPongState({ mode: "online" });
  applyPongSnapshot(p2, packPongSnapshot(s));
  assert.equal(p2.s1, WIN_SCORE);
  assert.equal(p2.winner, 1);
});

test("pong-core: paddle contact is checked at the crossing time, not the step endpoint", () => {
  const hit = createPongState({ seed: 3 });
  hit.serveTimer = 0;
  hit.p1y = 163;
  hit.bx = 50;
  hit.by = 236;
  hit.vx = -400;
  hit.vy = 400;
  assert.ok(stepPong(hit, 0.05).includes("paddle"));
  assert.ok(hit.vx > 0, "ball returns after overlapping the paddle at contact");

  const miss = createPongState({ seed: 4 });
  miss.serveTimer = 0;
  miss.p1y = 163;
  miss.bx = 50;
  miss.by = 260;
  miss.vx = -400;
  miss.vy = 400;
  assert.ok(!stepPong(miss, 0.05).includes("paddle"), "a ball outside the paddle at contact remains a miss");
});

test("pong-core: a missed paddle crossing cannot turn into a hit on the next frame", () => {
  for (const side of ["p1", "p2"]) {
    const s = createPongState({ mode: "online", seed: 11 });
    s.serveTimer = 0;
    s.p1y = s.p2y = 163;
    s.bx = side === "p1" ? 46 : PONG_W - 46;
    s.by = 245;
    s.vx = side === "p1" ? -400 : 400;
    s.vy = 0;
    const input = side === "p1" ? { p1Dir: 1 } : { p2Dir: 1 };
    assert.ok(!stepPong(s, 0.01, input).includes("paddle"), `${side} misses at the crossing`);
    assert.ok(!stepPong(s, 0.01, input).includes("paddle"), `${side} does not hit after the ball passed`);
    assert.equal(Math.sign(s.vx), side === "p1" ? -1 : 1);
  }
});

// ---- 2. Tetris Solo ----
test("tetris-core: 7-bag contains all 7 unique pieces, hold works once per turn, and clearing 4 rows scores Tetris & levels up", () => {
  const s = createTetrisState({ seed: 7 });
  const seenFirst7 = new Set([s.current.type, ...s.queue.slice(0, 6)]);
  assert.equal(seenFirst7.size, PIECE_TYPES.length, "7-bag deals every piece before repeating");

  // Hold once per piece
  const firstType = s.current.type;
  assert.equal(holdTetris(s), true);
  assert.equal(s.hold, firstType);
  assert.equal(holdTetris(s), false, "cannot hold twice before locking");

  // Movement, rotation, ghost projection
  assert.ok(ghostY(s) >= s.current.y);
  rotateTetris(s, 1);
  moveTetris(s, -1, 0);

  // Fill bottom 4 rows leaving col 0 open and drop vertical I piece into col 0
  for (let r = TETRIS_TOTAL_ROWS - 4; r < TETRIS_TOTAL_ROWS; r++) {
    for (let c = 1; c < TETRIS_COLS; c++) s.board[r][c] = "T";
  }
  s.current = { type: "I", rot: 1, x: -2, y: 0 }; // rot 1 has x offset +2 -> lands cleanly at col 0!
  s.lines = 6;
  const drop = hardDropTetris(s);
  assert.equal(drop.cleared, 4, "cleared all 4 rows for a TETRIS!");
  assert.equal(s.lines, 10);
  assert.equal(s.level, 2);
  assert.ok(s.score >= 800, `score includes 800 Tetris bonus (got ${s.score})`);

  // Step gravity moves piece down smoothly
  const yBefore = s.current.y;
  for (let i = 0; i < 12; i++) stepTetris(s, 80);
  assert.ok(s.current.y > yBefore || s.over, "gravity drops active piece");
});

// ---- 3. Tetris casual, unverified Global Top 10 ----
test("tetris-rank: validates legitimate runs, rejects impossible/malformed scores, deduplicates players, and caps Top 10", () => {
  assert.ok(validateTetrisRun({ score: 4200, lines: 18, level: 2, durationMs: 65000 }));
  assert.ok(validateTetrisRun({ score: 1_036_000, lines: 460, level: 47, durationMs: 115_000 }));
  assert.equal(validateTetrisRun({ score: -10, lines: 0, level: 1, durationMs: 5000 }), null);
  assert.equal(validateTetrisRun({ score: 500000, lines: 1, level: 1, durationMs: 3000 }), null, "rejects implausible score spike");
  assert.equal(validateTetrisRun({ score: 999999, lines: 0, level: 1, durationMs: 4_000_000 }), null, "rejects 0-line long-duration spoof");
  assert.equal(validateTetrisRun({ score: 999999, lines: 2000, level: 99, durationMs: 2000 }), null, "rejects impossible line velocity");
  assert.equal(validateTetrisRun({ score: 1000, lines: 2, level: 10, durationMs: 10000 }), null, "rejects mismatched level");
  assert.equal(validateTetrisRun({ score: 1000, lines: 25, level: 1, durationMs: 20000 }), null, "rejects under-reported level");
  assert.equal(validateTetrisRun({ score: 500, lines: 1, level: 1, durationMs: 500 }), null, "rejects sub-2s run");

  let top = [];
  for (let i = 1; i <= 12; i++) {
    const res = mergeTetrisTop(top, { name: `Player${i}`, color: "#5ce0b8", score: i * 1000, lines: i * 4, level: 1, at: i });
    top = res.top;
  }
  assert.equal(top.length, TETRIS_TOP_LIMIT, "capped at Top 10");
  assert.equal(top[0].name, "Player12", "#1 has highest score");
  assert.equal(top[0].score, 12000);

  // Same player beats their own score -> deduplicated and moves to #1!
  const beat = mergeTetrisTop(top, { name: "player3", color: "#ffd666", score: 15500, lines: 40, level: 5, at: 99 });
  assert.equal(beat.changed, true);
  assert.equal(beat.rank, 1);
  assert.equal(beat.top.length, TETRIS_TOP_LIMIT);
  assert.equal(beat.top[0].score, 15500);
  assert.equal(beat.top.filter((e) => e.name.toLowerCase() === "player3").length, 1, "no duplicate entries for same player");

  // Lower score from same player does not downgrade their record
  const worse = mergeTetrisTop(beat.top, { name: "Player3", color: "#3366ff", score: 500, lines: 2, level: 1, at: 100 });
  assert.equal(worse.changed, true, "a display-color change is persisted even when the score is lower");
  assert.equal(worse.top[0].score, 15500);
  assert.equal(worse.top[0].color, "#3366ff");
});

test("tetris-rank: different players with the same display name keep separate entries", () => {
  const first = mergeTetrisTop([], { identity: "browser:first", name: "Ash", score: 2000, lines: 1, level: 1, at: 1 });
  const second = mergeTetrisTop(first.top, { identity: "browser:second", name: "Ash", score: 1500, lines: 1, level: 1, at: 2 });
  assert.equal(second.top.length, 2);
  assert.deepEqual(second.top.map((entry) => entry.identity), ["browser:first", "browser:second"]);

  const repeat = mergeTetrisTop(second.top, { identity: "browser:second", name: "Ash", score: 2500, lines: 1, level: 1, at: 3 });
  assert.equal(repeat.top.length, 2, "a player's later run updates that player's entry");
  assert.equal(repeat.top[0].identity, "browser:second");
});

// ---- 4. DOOM 2.5D Raycaster ----
test("doom-core: raycaster hits walls, player never clips solid tiles, shooting damages/kills enemies, keycards unlock doors, and EXIT advances level", () => {
  assert.equal(DOOM_LEVELS.length, 3);
  const s = createDoomState(0);
  assert.equal(s.code, "E1M1");

  // Raycast hits enclosing wall
  const ray = castRay(s, s.px, s.py, 0);
  assert.ok(ray.dist > 0.5 && ray.dist < 16);
  assert.ok(isSolidTile(ray.tile));

  // Walk straight into west wall -> never enters solid tile
  s.angle = Math.PI;
  for (let i = 0; i < 60; i++) stepDoom(s, 0.05, { forward: 1 });
  assert.equal(isSolidTile(tileAt(s, s.px, s.py)), false, "player stayed inside open floor");

  // Aim straight at first living enemy in open corridor & kill it
  s.px = 6.5;
  s.py = 3.5;
  s.angle = 0; // looking east straight at imp at (8.5, 3.5)
  const shot1 = shootDoom(s);
  assert.equal(shot1.fired, true);
  assert.equal(shot1.hit, true);
  s.shootCooldown = 0;
  const shot2 = shootDoom(s);
  assert.equal(shot2.killed, true, "second shotgun blast defeats Imp");
  assert.equal(s.kills, 1);

  // Blue locked door at (9, 5) requires blue keycard
  s.px = 9.5;
  s.py = 4.2;
  s.angle = Math.PI / 2;
  assert.equal(interactDoom(s), "locked");
  s.keys.blue = true;
  assert.equal(interactDoom(s), "door");
  assert.equal(s.grid[5][9], 0, "blue door opened");

  // EXIT switch at (14, 11) advances cleanly to E1M2
  s.px = 13.1;
  s.py = 11.5;
  s.angle = 0;
  assert.equal(interactDoom(s), "next-level");
  assert.equal(s.code, "E1M2");

  // Solid wall blocks reaching through to EXIT switch behind it
  const wallCheck = createDoomState(0);
  wallCheck.px = 14.5;
  wallCheck.py = 9.72;
  wallCheck.angle = Math.PI / 2;
  assert.equal(interactDoom(wallCheck), null, "cannot trigger EXIT through a solid wall");
});

test("doom-core: interaction cannot open a door through the first wall on the ray", () => {
  const s = createDoomState(0);
  s.px = 4.7;
  s.py = 2.7;
  s.angle = Math.atan2(0.6, 0.8);
  assert.equal(s.grid[3][5], 4, "fixture has a door behind the wall");
  assert.equal(interactDoom(s), null);
  assert.equal(s.grid[3][5], 4, "blocked door stays closed");
});

test("doom-core: a ranged enemy at the player's exact position fires finite projectiles", () => {
  const s = createDoomState(0);
  const caco = s.enemies.find((enemy) => enemy.type === "caco");
  s.px = caco.x;
  s.py = caco.y;
  caco.fireTimer = 0;
  const events = stepDoom(s, 0.05);
  assert.ok(events.includes("hurt"), "the point-blank shot reaches the player without throwing");
  assert.ok(Number.isFinite(s.hp));
  assert.ok(s.projectiles.every((projectile) => Number.isFinite(projectile.vx) && Number.isFinite(projectile.vy)));
});

test("doom-core: reaching the final exit ends the tick before incoming damage", () => {
  const s = createDoomState(DOOM_LEVELS.length - 1);
  s.px = 2.5;
  s.py = 2.5;
  s.angle = 0;
  s.grid[2][3] = 5;
  s.hp = 1;
  s.projectiles = [{ x: 2.6, y: 2.5, vx: 0, vy: 0, damage: 1, color: "#fff" }];
  const events = stepDoom(s, 0.05, { interact: true });
  assert.ok(events.includes("victory"));
  assert.equal(s.victory, true);
  assert.equal(s.dead, false);
  assert.equal(s.hp, 1);
});

test("doom-core: all 3 levels have closed borders, valid non-solid placements, and BFS reachability to keys & EXIT", () => {
  for (let idx = 0; idx < DOOM_LEVELS.length; idx++) {
    const s = createDoomState(idx);
    // 1. Closed outer walls
    for (let x = 0; x < s.w; x++) {
      assert.ok(isSolidTile(s.grid[0][x]), `${s.code} top border solid at x=${x}`);
      assert.ok(isSolidTile(s.grid[s.h - 1][x]), `${s.code} bottom border solid at x=${x}`);
    }
    for (let y = 0; y < s.h; y++) {
      assert.ok(isSolidTile(s.grid[y][0]), `${s.code} left border solid at y=${y}`);
      assert.ok(isSolidTile(s.grid[y][s.w - 1]), `${s.code} right border solid at y=${y}`);
    }
    // 2. Spawn, enemies, and pickups sit on open floor tiles
    assert.equal(tileAt(s, s.px, s.py), 0, `${s.code} spawn on open floor`);
    for (const e of s.enemies) {
      assert.equal(tileAt(s, e.x, e.y), 0, `${s.code} enemy ${e.type} (${e.x},${e.y}) on open floor`);
    }
    for (const p of s.pickups) {
      assert.equal(tileAt(s, p.x, p.y), 0, `${s.code} pickup ${p.type} (${p.x},${p.y}) on open floor`);
    }
    // 3. Key-aware BFS from spawn must reach the EXIT tile (tile === 5)
    let hasBlue = false;
    let hasRed = false;
    let reachedExit = false;
    for (let pass = 0; pass < 3 && !reachedExit; pass++) {
      const seen = new Set();
      const q = [[Math.floor(s.px), Math.floor(s.py)]];
      seen.add(`${q[0][0]},${q[0][1]}`);
      while (q.length) {
        const [cx, cy] = q.shift();
        for (const p of s.pickups) {
          if (Math.floor(p.x) === cx && Math.floor(p.y) === cy) {
            if (p.type === "key-blue") hasBlue = true;
            if (p.type === "key-red") hasRed = true;
          }
        }
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= s.w || ny >= s.h) continue;
          const k = `${nx},${ny}`;
          if (seen.has(k)) continue;
          const t = s.grid[ny][nx];
          if (t === 5) {
            reachedExit = true;
            continue;
          }
          const passable = t === 0 || t === 4 || (t === 6 && hasBlue) || (t === 7 && hasRed);
          if (passable) {
            seen.add(k);
            q.push([nx, ny]);
          }
        }
      }
    }
    assert.ok(reachedExit, `${s.code} EXIT reachable from spawn via keys & doors`);
  }
});

// ---- 4. Tetris Submission Retry Queue ----
test("tetris-queue: honors extended retryAt deadlines and re-arms timer on retry response", () => {
  let now = 1_000;
  let nextTimerId = 1;
  const timers = new Map();
  const sent = [];
  const storeData = new Map();
  const storage = {
    getItem: (k) => storeData.get(k) ?? null,
    setItem: (k, v) => storeData.set(k, v),
  };

  const queue = createTetrisSubmissionQueue({
    storage,
    now: () => now,
    setTimer: (fn, ms) => {
      const id = nextTimerId++;
      timers.set(id, { fn, runAt: now + ms });
      return id;
    },
    clearTimer: (id) => timers.delete(id),
    send: (msg) => {
      sent.push({ at: now, msg });
      return true;
    },
    getRoom: () => "cabana",
    getIdentity: () => "account:7",
  });

  const subId = "a".repeat(32);
  assert.equal(queue.enqueue(subId, { score: 2_000, lines: 2, level: 1, durationMs: 4_000 }), true);
  assert.equal(sent.length, 1);

  now = 1_200;
  queue.handleResult({ t: "tetris-result", submissionId: subId, status: "retry", retryAfterMs: 8_000 });
  assert.equal(timers.size, 1, "re-arms timer after retry backoff");
  const armed = [...timers.values()][0];
  assert.equal(armed.runAt, 9_200);

  // Flushing before retryAt (without force) does not send early
  now = 6_000;
  queue.flush(now, false);
  assert.equal(sent.length, 1);

  // Triggering the armed timer at retryAt sends cleanly
  now = 9_200;
  timers.delete([...timers.keys()][0]);
  armed.fn();
  assert.equal(sent.length, 2);
});

test("tetris-queue: skips non-cabana flushes, preserves wrong-room rejections, and isolates originating identity", () => {
  let now = 1_000;
  let room = "cabana";
  let socketIdentity = "account:42";
  let submitIdentity = "account:42";
  let canSend = false;
  const sent = [];
  const timers = new Map();
  let nextId = 1;
  const storeData = new Map();
  const storage = {
    getItem: (k) => storeData.get(k) ?? null,
    setItem: (k, v) => storeData.set(k, v),
  };

  const makeQueue = () => createTetrisSubmissionQueue({
    storage,
    now: () => now,
    setTimer: (fn, ms) => {
      const id = nextId++;
      timers.set(id, { fn, ms });
      return id;
    },
    clearTimer: (id) => timers.delete(id),
    send: (msg) => {
      if (!canSend) return false;
      sent.push(msg);
      return true;
    },
    getRoom: () => room,
    getIdentity: () => socketIdentity,
    getSubmitIdentity: () => submitIdentity,
  });

  const q1 = makeQueue();
  const subId = "b".repeat(32);
  // Queued offline under account:42
  assert.equal(q1.enqueue(subId, { score: 3_500, lines: 5, level: 1, durationMs: 6_000 }), true);
  assert.equal(sent.length, 0);
  assert.equal(timers.size, 0);

  // Reconnect outside cabana -> must not flush or arm timers
  canSend = true;
  room = "lobby";
  q1.flush(now, false);
  assert.equal(sent.length, 0);

  // Simulate wrong-room rejection if one ever arrives -> kept in queue
  q1.handleResult({ t: "tetris-result", submissionId: subId, status: "rejected", reason: "wrong-room" });
  assert.equal(q1.has(subId), true);

  // Reload in cabana while auth still unresolved ("") -> waits safely
  room = "cabana";
  socketIdentity = "";
  const q2 = makeQueue();
  q2.flush(now, false);
  assert.equal(sent.length, 0);

  // Auth resolves to a different account or guest -> never misattributed
  socketIdentity = "browser:" + "f".repeat(32);
  q2.flush(now, false);
  assert.equal(sent.length, 0);
  assert.equal(q2.has(subId), true);

  // Auth resolves to originating account:42 -> flushes and deletes upon ranked terminal ack
  socketIdentity = "account:42";
  q2.flush(now, false);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].submissionId, subId);
  assert.equal(sent[0].identity, "account:42");
  q2.handleResult({ t: "tetris-result", submissionId: subId, status: "ranked", rank: 1, top: [] });
  assert.equal(q2.has(subId), false);
});

test("tetris-queue: guards blocked localStorage getter and falls back to in-memory operation", () => {
  const prevDescriptor = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    get() {
      throw new Error("SecurityError: storage blocked");
    },
  });
  const sent = [];
  try {
    const queue = createTetrisSubmissionQueue({
      send: (msg) => {
        sent.push(msg);
        return true;
      },
      getRoom: () => "cabana",
      getIdentity: () => "browser:" + "1".repeat(32),
      clearTimer: () => {},
      setTimer: () => 1,
    });
    const subId = "c".repeat(32);
    assert.equal(queue.enqueue(subId, { score: 1_500, lines: 1, level: 1, durationMs: 3_000 }), true);
    assert.equal(sent.length, 1);
    assert.equal(queue.has(subId), true);
  } finally {
    if (prevDescriptor) Object.defineProperty(globalThis, "localStorage", prevDescriptor);
    else delete globalThis.localStorage;
  }
});

test("tetris-queue: enqueuing another score preserves existing submission retryAt deadline", () => {
  let now = 1_000;
  let nextId = 1;
  const timers = new Map();
  const sent = [];
  const storeData = new Map();
  const storage = {
    getItem: (k) => storeData.get(k) ?? null,
    setItem: (k, v) => storeData.set(k, v),
  };

  const queue = createTetrisSubmissionQueue({
    storage,
    now: () => now,
    setTimer: (fn, ms) => {
      const id = nextId++;
      timers.set(id, { fn, runAt: now + ms });
      return id;
    },
    clearTimer: (id) => timers.delete(id),
    send: (msg) => {
      sent.push({ at: now, submissionId: msg.submissionId });
      return true;
    },
    getRoom: () => "cabana",
    getIdentity: () => "account:7",
  });

  const subA = "d".repeat(32);
  const subB = "e".repeat(32);
  queue.enqueue(subA, { score: 2_000, lines: 2, level: 1, durationMs: 4_000 });
  now = 1_200;
  queue.handleResult({ t: "tetris-result", submissionId: subA, status: "retry", retryAfterMs: 8_000 });

  // Enqueuing B at t=6000 sends B immediately without bypassing A's retryAt=9200
  now = 6_000;
  queue.enqueue(subB, { score: 2_400, lines: 3, level: 1, durationMs: 5_000 });
  assert.deepEqual(sent.map((entry) => entry.submissionId), [subA, subB]);

  now = 9_200;
  queue.flush(now, false);
  assert.deepEqual(sent.map((entry) => entry.submissionId), [subA, subB, subA]);
});

test("tetris-queue: retains unresolved completed runs and prevents arbitrary cross-account assignment", () => {
  let now = 1_000;
  let socketIdentity = "";
  let submitIdentity = "";
  let pendingScope = "sess:aaaa1111";
  let expiredScope = "";
  const sent = [];
  const storeData = new Map();
  const storage = {
    getItem: (k) => storeData.get(k) ?? null,
    setItem: (k, v) => storeData.set(k, v),
  };

  const makeQueue = () => createTetrisSubmissionQueue({
    storage,
    now: () => now,
    setTimer: () => 1,
    clearTimer: () => {},
    send: (msg) => {
      sent.push(msg);
      return true;
    },
    getRoom: () => "cabana",
    getIdentity: () => socketIdentity,
    getSubmitIdentity: () => submitIdentity,
    getPendingScope: () => pendingScope,
    getExpiredScope: () => expiredScope,
  });

  const subId = "f".repeat(32);
  const q1 = makeQueue();
  assert.equal(q1.enqueue(subId, { score: 4_000, lines: 4, level: 1, durationMs: 7_000 }), true);
  assert.equal(q1.has(subId), true);
  assert.equal(sent.length, 0);

  // Different account on a new session cannot inherit unresolved run
  const q2 = makeQueue();
  assert.equal(q2.has(subId), true);
  socketIdentity = "account:99";
  pendingScope = "sess:bbbb2222";
  q2.flush(now, false);
  assert.equal(sent.length, 0);

  // Original session resolves to account:42 -> adopts and sends cleanly
  pendingScope = "sess:aaaa1111";
  socketIdentity = "account:42";
  q2.flush(now, false);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].identity, "account:42");

  // Identity mismatch rejection stays nonterminal until identity matches again
  q2.handleResult({ t: "tetris-result", submissionId: subId, status: "rejected", reason: "identity-mismatch" });
  assert.equal(q2.has(subId), true);

  // Expired session resolved outside cabana resolves unresolved entry to browser identity without stranding
  const expId = "9".repeat(32);
  let room2 = "cabana";
  let socketId2 = "";
  let submitId2 = "";
  let pending2 = "sess:deadbeef";
  let expired2 = "";
  const sent2 = [];
  const qExp = createTetrisSubmissionQueue({
    storage: new MapStorage(),
    now: () => now,
    setTimer: () => 1,
    clearTimer: () => {},
    send: (msg) => (sent2.push(msg), true),
    getRoom: () => room2,
    getIdentity: () => socketId2,
    getSubmitIdentity: () => submitId2,
    getPendingScope: () => pending2,
    getExpiredScope: () => expired2,
  });
  function MapStorage() {
    const map = new Map();
    return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, v) };
  }
  assert.equal(qExp.enqueue(expId, { score: 2_100, lines: 2, level: 1, durationMs: 4_000 }), true);
  room2 = "lobby";
  pending2 = "";
  expired2 = "sess:deadbeef";
  socketId2 = "browser:" + "5".repeat(32);
  qExp.flush(now, false);
  assert.equal(sent2.length, 0, "does not send from lobby");
  assert.equal(qExp.get(expId).identity, "browser:" + "5".repeat(32), "resolves identity even outside cabana");
  room2 = "cabana";
  expired2 = "";
  qExp.flush(now, false);
  assert.equal(sent2.length, 1);
});
