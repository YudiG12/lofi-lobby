import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ROOM, DOOR, TABLES, TABLE, SEATS, SEAT_COUNT, COUNTER, TREE, CHALKBOARD, CHALK_NEAR, ORDER_SPOT, seatInfo, solids, createBlocker,
} from "../src/cafe-layout.js";
import { SCENES, HOME, doorAt, portalAt } from "../src/scenes.js";

const blocked = createBlocker();
const BODY = 0.72; // the trainer's collision radius in main.js (BODY_RADIUS * 0.8)
const ids = [...Array(SEAT_COUNT).keys()];

test("the café is a scene, reached by a door on the town's small house and left by its own door", () => {
  const into = SCENES[HOME].portals.find((p) => p.to === "cafe");
  const out = SCENES.cafe.portals.find((p) => p.to === HOME);
  assert.ok(into?.door && out?.door, "both ways are doors");
  // doors open only when asked: walking into one does nothing
  assert.equal(portalAt(HOME, into.door.x, into.box.maxZ), null);
  assert.equal(doorAt(HOME, into.door.x, into.box.maxZ)?.to, "cafe");
  assert.equal(doorAt("cafe", DOOR.x, ROOM.maxZ - 1)?.to, HOME);
  assert.equal(doorAt("cafe", 0, 0), null);
  assert.equal(doorAt("nowhere", 0, 0), null);
});

test("you arrive inside on open floor, off the door, and the door is reachable from there", () => {
  const { arrive } = SCENES[HOME].portals.find((p) => p.to === "cafe");
  assert.equal(blocked(arrive.x, arrive.z, BODY), false);
  assert.equal(doorAt("cafe", arrive.x, arrive.z), null);
  assert.equal(blocked(SCENES.cafe.spawn.x, SCENES.cafe.spawn.z, BODY), false);
  // a straight walk from there to the door, all on open floor
  for (let z = arrive.z; z <= ROOM.maxZ - BODY - 0.01; z += 0.25) assert.equal(blocked(DOOR.x, z, BODY), false, `z ${z}`);
  assert.ok(doorAt("cafe", DOOR.x, ROOM.maxZ - BODY - 0.01));
});

test("16 seats, as the server allows here, all facing the room (so no one hides their laptop)", () => {
  assert.equal(SEAT_COUNT, 16); // worker/index.js: SCENE_SEATS.cafe; past 15 the town's numbers are its rides
  for (const s of SEATS) assert.equal(s.face, "down");
});

test("each seat has a chair behind a table and its own laptop on that table, in front of the sitter", () => {
  const laptops = new Set();
  for (const id of ids) {
    const s = seatInfo(id);
    const t = TABLES[s.table];
    assert.ok(Math.abs(s.laptop.x - t.x) < TABLE.w / 2 - 0.6, `seat ${id}: laptop on the table (x)`);
    assert.ok(Math.abs(s.laptop.z - t.z) < TABLE.d / 2, `seat ${id}: laptop on the table (z)`);
    assert.ok(s.z < s.laptop.z, `seat ${id}: the laptop is in front of the sitter`);
    assert.ok(Math.abs(s.x - s.laptop.x) < 0.01, `seat ${id}: right in front`);
    laptops.add(`${s.laptop.x},${s.laptop.z}`);
  }
  assert.equal(laptops.size, SEAT_COUNT, "no two laptops in the same spot");
});

test("everything stands inside the room, and nothing overlaps", () => {
  const boxes = solids();
  for (const b of boxes) {
    assert.ok(b.x - b.w / 2 >= ROOM.minX && b.x + b.w / 2 <= ROOM.maxX, `x of ${JSON.stringify(b)}`);
    assert.ok(b.z - b.d / 2 >= ROOM.minZ && b.z + b.d / 2 <= ROOM.maxZ, `z of ${JSON.stringify(b)}`);
  }
  for (let i = 0; i < boxes.length; i++)
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i],
        b = boxes[j];
      const apart = Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || Math.abs(a.z - b.z) >= (a.d + b.d) / 2;
      assert.ok(apart, `${JSON.stringify(a)} overlaps ${JSON.stringify(b)}`);
    }
});

test("the Christmas tree stands on open floor, and you bump into it only while it is up", () => {
  const withTree = createBlocker({ tree: () => true });
  assert.ok(TREE.x - TREE.r >= ROOM.minX && TREE.x + TREE.r <= ROOM.maxX && TREE.z - TREE.r >= ROOM.minZ && TREE.z + TREE.r <= ROOM.maxZ);
  for (const b of solids()) {
    const nx = Math.max(b.x - b.w / 2, Math.min(TREE.x, b.x + b.w / 2)),
      nz = Math.max(b.z - b.d / 2, Math.min(TREE.z, b.z + b.d / 2));
    assert.ok(Math.hypot(TREE.x - nx, TREE.z - nz) >= TREE.r, `the tree overlaps ${JSON.stringify(b)}`);
  }
  assert.equal(withTree(TREE.x, TREE.z, 0.1), true);
  assert.equal(blocked(TREE.x, TREE.z, 0.1), false, "no invisible tree without Christmas");
});

test("you order standing in the aisle in front of the till, and the chalkboard is in reach", () => {
  const withTree = createBlocker({ tree: () => true });
  assert.ok(ORDER_SPOT.z > COUNTER.z + COUNTER.d / 2 && ORDER_SPOT.x < COUNTER.x + COUNTER.w / 2, "in front of the counter");
  assert.equal(withTree(ORDER_SPOT.x, ORDER_SPOT.z, BODY), false);
  // somewhere on open floor (with the tree up) within reach of the board
  let near = 0;
  for (let x = ROOM.minX; x <= ROOM.maxX; x += 0.25)
    for (let z = ROOM.minZ; z <= ROOM.maxZ; z += 0.25)
      if (!withTree(x, z, BODY) && Math.hypot(x - CHALKBOARD.x, z - CHALKBOARD.z) < CHALK_NEAR) near++;
  assert.ok(near > 10, "a spot to stand by the chalkboard");
  assert.ok(CHALKBOARD.x - CHALKBOARD.w / 2 >= ROOM.minX && CHALKBOARD.x + CHALKBOARD.w / 2 <= ROOM.maxX);
});

test("every seat can be reached: there is open floor within sitting range of it", () => {
  const SIT_RANGE = 3.6; // main.js
  for (const id of ids) {
    const s = seatInfo(id);
    let ok = false;
    for (let a = 0; a < 32 && !ok; a++)
      for (let d = 1; d < SIT_RANGE && !ok; d += 0.25) ok = !blocked(s.x + Math.cos(a / 5.09) * d, s.z + Math.sin(a / 5.09) * d, BODY);
    assert.ok(ok, `seat ${id}`);
  }
});
