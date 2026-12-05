import { test } from "node:test";
import assert from "node:assert/strict";
import { MOVE_KEYS, createMovementInput } from "../src/movement-input.js";

test("movement keys press and release cleanly for WASD, arrows, and both Shifts", () => {
  const input = createMovementInput();
  input.onKeyDown({ key: "W", code: "KeyW" });
  input.onKeyDown({ key: "ArrowRight", code: "ArrowRight" });
  input.onKeyDown({ key: "Shift", code: "ShiftLeft" });
  input.onKeyDown({ key: "Shift", code: "ShiftRight" });
  assert.equal(input.keys.w, true);
  assert.equal(input.keys.arrowright, true);
  assert.equal(input.keys.shift, true);

  // Releasing only ShiftLeft keeps shift active while ShiftRight is still held
  input.onKeyUp({ key: "Shift", code: "ShiftLeft" });
  assert.equal(input.keys.shift, true);

  input.onKeyUp({ key: "Shift", code: "ShiftRight" });
  input.onKeyUp({ key: "w", code: "KeyW" });
  input.onKeyUp({ key: "ArrowRight", code: "ArrowRight" });
  for (const k of MOVE_KEYS) assert.equal(input.keys[k], false, `${k} released`);
});

test("modified shortcuts (Ctrl/Alt/Meta + WASD/arrows) never stick movement and clear held keys", () => {
  const input = createMovementInput();
  input.onKeyDown({ key: "d", code: "KeyD" });
  assert.equal(input.keys.d, true);

  input.onKeyDown({ key: "d", code: "KeyD", altKey: true });
  assert.equal(input.keys.d, false);

  input.onKeyDown({ key: "s", code: "KeyS", ctrlKey: true });
  assert.equal(input.keys.s, false);

  input.onKeyDown({ key: "w", code: "KeyW", metaKey: true });
  assert.equal(input.keys.w, false);
});

test("non-QWERTY layouts (AZERTY, Dvorak, Colemak) never false-cancel and release mid-hold dead keys", () => {
  // AZERTY: printed A is physical KeyQ; tapping printed Q (physical KeyA) must NOT cancel A
  const azerty = createMovementInput();
  azerty.onKeyDown({ key: "a", code: "KeyQ" });
  azerty.onKeyUp({ key: "q", code: "KeyA" });
  assert.equal(azerty.keys.a, true);
  // Even if e.key turns into "Dead" before release, KeyQ releases keys.a cleanly
  azerty.onKeyUp({ key: "Dead", code: "KeyQ" });
  assert.equal(azerty.keys.a, false);

  // Colemak: holding S (KeyD) + D (KeyG) and releasing S must keep D held
  const colemak = createMovementInput();
  colemak.onKeyDown({ key: "s", code: "KeyD" });
  colemak.onKeyDown({ key: "d", code: "KeyG" });
  colemak.onKeyUp({ key: "s", code: "KeyD" });
  assert.equal(colemak.keys.s, false);
  assert.equal(colemak.keys.d, true);
});

test("blocked state (typing/paused/overlay) ignores keydown, while keyup and clearKeys always release", () => {
  const input = createMovementInput();
  input.onKeyDown({ key: "s", code: "KeyS" }, true);
  assert.equal(input.keys.s, false);

  input.onKeyDown({ key: "w", code: "KeyW" }, false);
  input.onKeyDown({ key: "d", code: "KeyD" }, false);
  assert.equal(input.keys.w, true);
  assert.equal(input.keys.d, true);

  input.clearKeys();
  for (const k of MOVE_KEYS) assert.equal(input.keys[k], false, `${k} cleared`);
});

test("a held key whose value changes mid-hold lets go of the first one", () => {
  const input = createMovementInput();
  input.onKeyDown({ key: "w", code: "KeyW" });
  input.onKeyDown({ key: "a", code: "KeyW" }); // the layout changed, and the key repeats
  assert.equal(input.keys.w, false);
  assert.equal(input.keys.a, true);
  input.onKeyUp({ key: "a", code: "KeyW" });
  for (const k of MOVE_KEYS) assert.equal(input.keys[k], false, k);
});
