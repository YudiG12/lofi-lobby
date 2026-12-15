import test from "node:test";
import assert from "node:assert/strict";
import { createTypingBurst, typingEvent } from "../src/chat-tabs.js";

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

for (const restart of [1000, 2500]) {
  test(`typing resumes at ${restart} ms after stopping at 500 ms`, () => {
    const burst = createTypingBurst();
    assert.equal(burst.startOrRefresh(0), true);
    assert.equal(burst.startOrRefresh(500), false);
    assert.equal(burst.stop(), true);
    assert.equal(burst.stop(), false);
    assert.equal(burst.startOrRefresh(restart), true);
    assert.equal(burst.startOrRefresh(restart + 2499), false);
    assert.equal(burst.startOrRefresh(restart + 2500), true);
  });
}
