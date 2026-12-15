import test from "node:test";
import assert from "node:assert/strict";
import { setupReconnect } from "../src/reconnect.js";

test("offline is immediate and a retry waits for the room to confirm the return", () => {
  const browser = new EventTarget();
  browser.navigator = { onLine: true };
  const labels = [];
  const status = {
    setAttribute(name, value) { this[name] = value; },
    get textContent() { return labels.at(-1) ?? ""; },
    set textContent(value) { labels.push(value); },
  };
  const count = {
    ownerDocument: { createElement: () => status },
    before(el) { assert.equal(el, status); },
  };
  const setReconnecting = setupReconnect(count, browser);
  assert.equal(status.role, "status");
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
