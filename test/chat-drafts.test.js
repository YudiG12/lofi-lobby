import test from "node:test";
import assert from "node:assert/strict";
import { createChatDrafts } from "../src/chat-drafts.js";

function setup() {
  const input = { value: "" };
  const changes = [];
  const drafts = createChatDrafts(input, () => changes.push(input.value));
  return { input, changes, drafts };
}

test("global follows the player and each scene keeps its own local draft", () => {
  const { input, changes, drafts } = setup();
  input.value = "  hello world ";
  drafts.select("local", "lobby");
  assert.equal(input.value, "");
  input.value = "in town";
  drafts.select("local", "lago");
  assert.equal(input.value, "");
  input.value = "at the lake";
  drafts.select("global", "lago");
  assert.equal(input.value, "  hello world ");
  drafts.select("global", "lobby");
  assert.deepEqual(changes, ["  hello world ", "in town", "at the lake"]);
  drafts.select("local", "lobby");
  assert.equal(input.value, "in town");
  drafts.select("local", "lago");
  assert.equal(input.value, "at the lake");
});

test("private drafts never appear in a room or another DM and cleared text stays gone", () => {
  const { input, drafts } = setup();
  drafts.select(0, "lobby");
  input.value = "private";
  assert.ok(drafts.hasDrafts());
  drafts.select(2, "lobby");
  assert.ok(drafts.hasDrafts());
  assert.equal(input.value, "");
  drafts.select("global", "lobby");
  assert.equal(input.value, "");
  drafts.select(0, "lobby");
  assert.equal(input.value, "private");
  input.value = "";
  drafts.select("global", "lobby");
  drafts.select(0, "lobby");
  assert.equal(input.value, "");
});

test("floating a DM transfers ownership and logout clears the input and inactive drafts", () => {
  const { input, drafts } = setup();
  drafts.select(3, "lobby");
  input.value = "dock";
  drafts.select("global", "lobby");
  assert.equal(drafts.take(3), "dock");
  assert.equal(drafts.take(3), "");
  drafts.save(3, "float");
  drafts.select(3, "lobby");
  assert.equal(input.value, "float");
  drafts.select("global", "lobby");
  input.value = "public";
  drafts.clear();
  assert.equal(drafts.hasDrafts(), false);
  assert.equal(input.value, "");
  drafts.select(3, "lobby");
  assert.equal(input.value, "");
});
