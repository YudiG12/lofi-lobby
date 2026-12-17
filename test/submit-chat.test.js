import test from "node:test";
import assert from "node:assert/strict";
import { dismissUnsent, privateSender, submitChat } from "../src/submit-chat.js";

function chatBox() {
  const form = { before(el) { this.previousElementSibling = el; } };
  return {
    value: "", form,
    ownerDocument: {
      createElement() {
        return {
          style: {}, setAttribute() {},
          classList: { contains: (name) => name === "chat-unsent" },
          remove() { form.previousElementSibling = null; },
        };
      },
    },
  };
}

for (const [tab, expected] of [
  ["global", { t: "chat", scope: "global" }],
  ["local", { t: "chat", scope: "local" }],
  [42, { t: "dm", n: 42 }],
]) {
  test(`offline in ${tab}: keep the original draft and retry only on submit`, (t) => {
    t.mock.method(globalThis, "setTimeout", () => {});
    const input = chatBox();
    const draft = "  hello  ";
    const sent = [];
    let online = false;
    const send = (message) => online && sent.push(message);
    submitChat(input, draft, tab, send);
    assert.equal(input.value, draft);
    assert.match(input.form.previousElementSibling.textContent, /not sent/);
    online = true;
    assert.deepEqual(sent, []);
    submitChat(input, input.value, tab, send);
    assert.deepEqual(sent, [{ ...expected, text: "hello" }]);
    assert.equal(input.value, "");
    assert.equal(input.form.previousElementSibling, null);
  });
}

test("a blank draft sends nothing and a long draft stays within the chat limit", () => {
  const input = chatBox();
  submitChat(input, "   ", "local", () => assert.fail("empty message"));
  submitChat(input, "x".repeat(145), 42, (message) => {
    assert.equal(message.text.length, 140);
    return true;
  });
});

test("the hint goes when the box changes conversation", (t) => {
  t.mock.method(globalThis, "setTimeout", () => {});
  const input = chatBox();
  submitChat(input, "hi", "global", () => false);
  assert.match(input.form.previousElementSibling.textContent, /not sent/);
  dismissUnsent(input);
  assert.equal(input.form.previousElementSibling, null);
  dismissUnsent(input); // nothing left to dismiss
});

test("a private retry keeps its draft until the room has restored the account", (t) => {
  t.mock.method(globalThis, "setTimeout", () => {});
  const sent = [];
  const dm = privateSender((m) => (sent.push(m), true)); // the socket is open
  const input = chatBox();
  submitChat(input, "see you", 7, dm.send);
  assert.equal(input.value, "see you");
  assert.deepEqual(sent, []);
  dm.resume(true);
  submitChat(input, input.value, 7, dm.send);
  assert.deepEqual(sent, [{ t: "dm", n: 7, text: "see you" }]);
  dm.resume(false); // the socket closed: the next connection must restore it again
  submitChat(input, "again", 7, dm.send);
  assert.equal(input.value, "again");
  assert.equal(sent.length, 1);
});
