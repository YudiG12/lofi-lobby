import { test } from "node:test";
import assert from "node:assert/strict";
import { toView, toWorld, toWorldDir, turnCamera, viewDir } from "../src/camera-turn.js";

const VEC = { down: [0, 1], right: [1, 0], up: [0, -1], left: [-1, 0] };

test("screen and world directions turn together and come back", () => {
  for (let q = 0; q < 4; q++) {
    for (const [dir, [x, z]] of Object.entries(VEC)) {
      assert.deepEqual(toWorld(x, z).map((n) => n + 0), VEC[toWorldDir(dir)]);
      assert.equal(viewDir(toWorldDir(dir)), dir);
      assert.deepEqual(toView(...toWorld(x, z)).map((n) => n + 0), [x, z]);
    }
    turnCamera(1);
  }
});

test("a quarter turn: the camera is east of you, up on screen is west", () => {
  turnCamera(1);
  assert.equal(toWorldDir("up"), "left");
  turnCamera(-1);
});
