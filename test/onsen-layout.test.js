import { test } from "node:test";
import assert from "node:assert/strict";
import { SCENES, ROOM_IDS, portalAt } from "../src/scenes.js";
import { placeAt } from "../src/places.js";
import { onlineLine, onsenSignHtml } from "../src/scene-count.js";
import {
  ONSEN_BOUNDS,
  ONSEN_SPAWN,
  ONSEN_POOLS,
  ONSEN_BRIDGE,
  ONSEN_RYOKAN,
  ONSEN_BOARD,
  ONSEN_SEATS,
  ONSEN_SEAT_COUNT,
  ONSEN_FALLBACK_SOAK_DROP,
  onOnsenBridge,
  onsenGroundY,
  onsenSeatY,
  inOnsenWater,
  isOnsenBlocked,
} from "../src/onsen-layout.js";

const BODY = 0.72;
const SIT_RANGE = 3.6;

test("onsen scene is registered with valid east-road portals, sub-places, and online count text", () => {
  assert.ok(ROOM_IDS.includes("onsen"));
  const into = SCENES.lobby.portals.find((p) => p.to === "onsen");
  const back = SCENES.onsen.portals.find((p) => p.to === "lobby");
  assert.ok(into && back);

  assert.equal(portalAt("lobby", 32, 18)?.to, "onsen");
  assert.equal(portalAt("onsen", -36, 1.5)?.to, "lobby");
  assert.equal(isOnsenBlocked(into.arrive.x, into.arrive.z, BODY), false);
  assert.equal(isOnsenBlocked(ONSEN_SPAWN.x, ONSEN_SPAWN.z, BODY), false);

  assert.equal(placeAt("onsen", 0, -18)?.name, "Ryokan");
  assert.equal(placeAt("onsen", 24, 9)?.name, "Maple Cove");
  assert.equal(placeAt("onsen", -4, 18)?.name, "Hot Springs");

  assert.match(onlineLine(2, { lobby: 2, onsen: 3 }, "lobby"), /3 at the Onsen/);
  assert.match(onsenSignHtml({ onsen: 4 }), /<b>4<\/b> people there now/);
  assert.match(onsenSignHtml({ onsen: 1 }), /<b>1<\/b> person there now/);
  const soakSeat = ONSEN_SEATS.find((s) => s.soak);
  const cushionSeat = ONSEN_SEATS.find((s) => !s.soak);
  assert.equal(onsenSeatY(soakSeat, false), soakSeat.y);
  assert.equal(onsenSeatY(soakSeat, true), soakSeat.y - ONSEN_FALLBACK_SOAK_DROP);
  assert.equal(onsenSeatY(cushionSeat, true), cushionSeat.y);
});

test("water pools block walking while arched red bridge and Ryokan deck are walkable and elevated", () => {
  for (const p of ONSEN_POOLS) {
    assert.equal(inOnsenWater(p.x, p.z), true, `${p.id} center is water`);
    assert.equal(isOnsenBlocked(p.x, p.z, BODY), true, `${p.id} blocks walking`);
  }
  // Center of arched red bridge spans the warm stream cleanly
  const bx = (ONSEN_BRIDGE.minX + ONSEN_BRIDGE.maxX) / 2;
  const bz = (ONSEN_BRIDGE.minZ + ONSEN_BRIDGE.maxZ) / 2;
  assert.equal(onOnsenBridge(bx, bz), true);
  assert.equal(inOnsenWater(bx, bz), false);
  assert.equal(isOnsenBlocked(bx, bz, BODY), false);
  assert.ok(onsenGroundY(bx, bz) > 1.2, "bridge arches above the stream");

  // Open-front Ryokan veranda is elevated and walkable
  assert.equal(isOnsenBlocked(-9.5, -16.5, BODY), false); // in front of rental counter
  assert.equal(onsenGroundY(-9.5, -16.5), ONSEN_RYOKAN.deckY);
});

test("BFS walkability reaches every landmark (bridge, Maple Cove, Ryokan, board, exit) from arrival", () => {
  const step = 1.0;
  const key = (ix, iz) => `${ix},${iz}`;
  const snap = (x, z) => [Math.round(x / step), Math.round(z / step)];
  const [sx, sz] = snap(ONSEN_SPAWN.x, ONSEN_SPAWN.z);
  const seen = new Set([key(sx, sz)]);
  const q = [[sx, sz]];
  while (q.length) {
    const [ix, iz] = q.shift();
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = ix + dx;
      const nz = iz + dz;
      const k = key(nx, nz);
      if (seen.has(k)) continue;
      const wx = nx * step;
      const wz = nz * step;
      if (wx < -38 || wx > ONSEN_BOUNDS.maxX || wz < ONSEN_BOUNDS.minZ || wz > ONSEN_BOUNDS.maxZ) continue;
      if (isOnsenBlocked(wx, wz, BODY)) continue;
      seen.add(k);
      q.push([nx, nz]);
    }
  }

  const targets = {
    "west side of red bridge": [8, 8],
    "center of red bridge": [12, 8],
    "east side of red bridge": [17, 8],
    "Maple Cove north shore": [25, 2],
    "Maple Cove south shore": [25, 16],
    "Ryokan rental counter": [-9, -16],
    "Ryokan tea lounge aisle": [5, -14],
    "Main Pool south shore": [-4, 17],
    "message board": [ONSEN_BOARD.x, ONSEN_BOARD.z + 2],
    "west exit portal": [-36, 2],
  };
  for (const [name, [tx, tz]] of Object.entries(targets)) {
    const [ix, iz] = snap(tx, tz);
    assert.ok(seen.has(key(ix, iz)), `can walk from arrival to ${name} (${tx}, ${tz})`);
  }
});

test("all 16 seats (soak spots & Ryokan cushions) are within SIT_RANGE of walkable ground and never exceed 16", () => {
  assert.equal(ONSEN_SEAT_COUNT, 16);
  const soakCount = ONSEN_SEATS.filter((s) => s.soak).length;
  assert.equal(soakCount, 12, "12 soaking spots across Main Pool & Maple Cove");

  for (const s of ONSEN_SEATS) {
    assert.ok(["up", "down", "left", "right"].includes(s.dir), `${s.id} valid dir`);
    // Find nearest walkable spot around seat to verify player can sit (E) and stand up cleanly
    let bestD = Infinity;
    for (let d = 0; d <= SIT_RANGE; d += 0.35) {
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const x = s.x + Math.cos(a) * d;
        const z = s.z + Math.sin(a) * d;
        if (!isOnsenBlocked(x, z, BODY)) {
          bestD = Math.min(bestD, d);
        }
      }
      if (bestD < SIT_RANGE) break;
    }
    assert.ok(bestD <= SIT_RANGE - 0.3, `${s.id} reachable from walkable shore (closest free=${bestD.toFixed(2)})`);
  }
});
