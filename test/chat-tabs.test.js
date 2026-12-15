import test from "node:test";
import assert from "node:assert/strict";
import { typingEvent } from "../src/chat-tabs.js";

test("both public tabs signal typing without sending the draft", () => {
  for (const tab of ["global", "local"]) {
    assert.deepEqual(typingEvent(tab, "hello"), { t: "typing" });
    assert.equal(typingEvent(tab, "  /admin"), null);
    assert.equal(typingEvent(tab, "   "), null);
  }
});

test("a private message never signals public typing", () => {
  assert.equal(typingEvent(42, "hello"), null);
});
