import test from "node:test";
import assert from "node:assert/strict";
import { setupReconnect } from "../src/reconnect.js";

test("offline is immediate and a retry waits for the room to confirm the return", () => {
  const browser = new EventTarget();
  browser.navigator = { onLine: true };
  const labels = [];
  const status = {
    setAttribute(name, value) { this[name] = value; },
    addEventListener(type, fn) { this["on" + type] = fn; },
    get textContent() { return labels.at(-1) ?? ""; },
    set textContent(value) { labels.push(value); },
  };
  const count = {
    ownerDocument: { createElement: () => status },
    before(el) { assert.equal(el, status); },
    title: "show fps (P)",
    click() { this.clicks = (this.clicks ?? 0) + 1; },
  };
  const setReconnecting = setupReconnect(count, browser);
  assert.equal(status.role, "status");
  // The status covers the count, so a tap on it still shows or hides the fps (phones have no P key).
  assert.equal(status.title, "show fps (P)");
  status.onclick();
  assert.equal(count.clicks, 1);
  setReconnecting(false);
  assert.deepEqual(labels, []);

  setReconnecting(true);
  setReconnecting(true);
  assert.deepEqual(labels, ["reconnecting…"]);
  browser.navigator.onLine = false;
  browser.dispatchEvent(new Event("offline"));
  assert.equal(status.textContent, "offline");
  browser.navigator.onLine = true;
  browser.dispatchEvent(new Event("online"));
  assert.equal(status.textContent, "reconnecting…");

  setReconnecting(false);
  browser.navigator.onLine = false;
  browser.dispatchEvent(new Event("offline"));
  assert.equal(status.textContent, "offline");
  browser.navigator.onLine = true;
  browser.dispatchEvent(new Event("online"));
  assert.equal(status.textContent, "");
});

test("a page that opens offline says so before any event", () => {
  const browser = new EventTarget();
  browser.navigator = { onLine: false };
  let text = "";
  const status = {
    setAttribute() {},
    addEventListener() {},
    get textContent() { return text; },
    set textContent(value) { text = value; },
  };
  setupReconnect({ ownerDocument: { createElement: () => status }, before() {}, title: "" }, browser);
  assert.equal(text, "offline");
});
