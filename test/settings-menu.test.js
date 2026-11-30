// The gear's menu: what stays in the bar, what moves into the menu, and how the menu opens and closes.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createSettingsMenu, KEEPS_OPEN } from "../src/settings-menu.js";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const block = (id) => html.slice(html.indexOf(`id="${id}"`), html.indexOf("</div>", html.indexOf(`id="${id}"`)));
const ids = (part) => [...part.matchAll(/<button[^>]*\bid="([^"]+)"/g)].map((m) => m[1]);
const BAR = ids(block("actions"));
const MENU = ids(block("settings-menu"));

test("the bar keeps only what you do all the time, and the gear", () => {
  assert.deepEqual(BAR, ["hold", "ground-sit", "emote-btn", "fish", "settings", "help"]);
  // the laptop and the rod show only where they can be used: always shown, at most 4 (with the gear and ?)
  const alwaysShown = [...block("actions").matchAll(/<button([^>]*)>/g)].filter((m) => !/\bhidden\b/.test(m[1]));
  assert.ok(alwaysShown.length <= 4, `${alwaysShown.length} buttons always in the bar`);
});

test("the world and screen buttons are in the menu, once each, with the same keys", () => {
  assert.deepEqual(MENU, ["christmas", "day-night", "rain", "switch-trainer", "respawn", "quality", "fullscreen", "hide-ui", "pause-btn"]);
  for (const id of [...BAR, ...MENU]) assert.equal(html.split(`id="${id}"`).length, 2, `#${id} once in the page`);
  const key = (id) => html.match(new RegExp(`id="${id}"[^>]*data-key="([^"]+)"`))?.[1];
  assert.deepEqual(["christmas", "day-night", "rain", "switch-trainer", "quality", "fullscreen", "hide-ui"].map(key), ["X", "N", "R", "G", "L", "F", "H"]);
  assert.match(block("settings-menu"), /^id="settings-menu"[^>]*\bhidden\b/); // closed until the gear is pressed
});

// a stand-in for the page: elements that hold children and hear clicks, and the window
class Element extends EventTarget {
  constructor(id, parent) {
    super();
    Object.assign(this, { id, parent, hidden: false, attrs: {} });
  }
  contains(o) {
    for (; o; o = o.parent) if (o === this) return true;
    return false;
  }
  closest() {
    return this.id ? this : null;
  }
  setAttribute(k, v) {
    this.attrs[k] = v;
  }
  blur() {}
  click(onto = this) {
    const e = new Event("click", { bubbles: true });
    onto.dispatchEvent(Object.defineProperty(e, "target", { value: this }));
  }
}
function page() {
  const win = new EventTarget();
  const button = new Element("settings");
  const menu = new Element("settings-menu");
  const item = (id) => new Element(id, menu);
  const canvas = new Element("");
  const press = (el) => {
    const e = new Event("pointerdown");
    Object.defineProperty(e, "target", { value: el });
    win.dispatchEvent(e);
  };
  const key = (k) => win.dispatchEvent(Object.assign(new Event("keydown"), { key: k }));
  const tap = (el) => {
    press(el);
    el.click(el.parent ?? el); // the menu hears its buttons' clicks
  };
  return { menu: createSettingsMenu({ button, menu, target: win }), button, list: menu, item, canvas, press, key, tap };
}

test("the gear opens and closes it, and says so", () => {
  const p = page();
  assert.equal(p.menu.isOpen(), false);
  assert.equal(p.button.attrs["aria-expanded"], "false");
  p.tap(p.button);
  assert.equal(p.menu.isOpen(), true);
  assert.equal(p.button.attrs["aria-expanded"], "true");
  p.tap(p.button);
  assert.equal(p.menu.isOpen(), false);
});

test("Escape and a press anywhere else close it; a press inside does not", () => {
  const p = page();
  p.tap(p.button);
  p.press(p.item("rain"));
  assert.equal(p.menu.isOpen(), true);
  p.key("Escape");
  assert.equal(p.menu.isOpen(), false);
  p.tap(p.button);
  p.press(p.canvas);
  assert.equal(p.menu.isOpen(), false);
});

test("weather and respawn leave it open; a button that takes you somewhere else closes it", () => {
  assert.deepEqual([...KEEPS_OPEN].sort(), ["christmas", "day-night", "rain", "respawn"]);
  for (const id of ["christmas", "day-night", "rain", "respawn"]) {
    const p = page();
    p.tap(p.button);
    p.tap(p.item(id));
    assert.equal(p.menu.isOpen(), true, id);
  }
  for (const id of ["switch-trainer", "quality", "fullscreen", "hide-ui", "pause-btn"]) {
    const p = page();
    p.tap(p.button);
    p.tap(p.item(id));
    assert.equal(p.menu.isOpen(), false, id);
  }
});
