// Movement key tracker immune to stuck directions (modifier shortcuts, layout/dead-key
// mismatches, focus loss, tab switches, right-click menus, and modal overlays).
// Zero DOM / three.js imports so Node unit tests verify it directly.

export const MOVE_KEYS = [
  "arrowup",
  "arrowdown",
  "arrowleft",
  "arrowright",
  "w",
  "a",
  "s",
  "d",
  "shift",
];

const MOVE_KEY_SET = new Set(MOVE_KEYS);

// Layout-invariant physical codes only (Arrows and Shifts never move between QWERTY/AZERTY/Dvorak)
const INVARIANT_CODE_TO_KEY = {
  ArrowUp: "arrowup",
  ArrowDown: "arrowdown",
  ArrowLeft: "arrowleft",
  ArrowRight: "arrowright",
  ShiftLeft: "shift",
  ShiftRight: "shift",
};

export function createMovementInput() {
  const keys = Object.fromEntries(MOVE_KEYS.map((k) => [k, false]));
  // Maps each currently held physical `e.code` to the canonical movement key it latched on keydown.
  // Works identically on QWERTY, AZERTY, Dvorak, and Colemak, and still releases cleanly if
  // `e.key` changes mid-hold (e.g. Dead key, AltGr, CapsLock, or OS layout switch).
  const activeCodes = new Map();

  function hasOtherCodeFor(key) {
    for (const mapped of activeCodes.values()) {
      if (mapped === key) return true;
    }
    return false;
  }

  function clearKeys() {
    activeCodes.clear();
    for (const k of MOVE_KEYS) keys[k] = false;
  }

  function onKeyDown(e, blocked = false) {
    // OS / browser shortcuts (Ctrl+S, Alt+D, Cmd+W, Alt+Tab...) can steal focus before keyup;
    // never latch movement on modified chords and clear any already-held keys.
    if (e?.ctrlKey || e?.metaKey || e?.altKey) {
      clearKeys();
      return;
    }
    if (blocked) return;
    const byKey = typeof e?.key === "string" ? e.key.toLowerCase() : "";
    const code = typeof e?.code === "string" ? e.code : "";
    const k = MOVE_KEY_SET.has(byKey) ? byKey : INVARIANT_CODE_TO_KEY[code] || "";
    if (!k) return;
    const before = code ? activeCodes.get(code) : undefined;
    keys[k] = true;
    if (code) activeCodes.set(code, k);
    // the same physical key now says another one (a layout or dead key mid-hold): let go of the first
    if (before && before !== k && !hasOtherCodeFor(before)) keys[before] = false;
  }

  function onKeyUp(e) {
    const code = typeof e?.code === "string" ? e.code : "";
    const byKey = typeof e?.key === "string" ? e.key.toLowerCase() : "";
    const toCheck = new Set();

    if (code && activeCodes.has(code)) {
      toCheck.add(activeCodes.get(code));
      activeCodes.delete(code);
    }
    if (MOVE_KEY_SET.has(byKey)) {
      toCheck.add(byKey);
      if (!code) {
        for (const [c, mapped] of activeCodes) {
          if (mapped === byKey) activeCodes.delete(c);
        }
      }
    }
    const invariant = INVARIANT_CODE_TO_KEY[code];
    if (invariant) toCheck.add(invariant);

    for (const k of toCheck) {
      if (!hasOtherCodeFor(k)) keys[k] = false;
    }
  }

  return {
    keys,
    onKeyDown,
    onKeyUp,
    clearKeys,
  };
}
