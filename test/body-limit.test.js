import { test } from "node:test";
import assert from "node:assert/strict";
import { TooLarge, readBodyLimited, readJsonLimited } from "../worker/body.js";

// a request whose body comes in chunks, with no Content-Length (as over HTTP/2, or sent "chunked"),
// counting how many chunks the server pulled
function chunked(chunks, headers = {}) {
  let pulled = 0;
  const body = new ReadableStream({
    pull(c) {
      if (pulled >= chunks.length) return c.close();
      c.enqueue(new TextEncoder().encode(chunks[pulled++]));
    },
  });
  const req = new Request("https://lobby.test/api/notes", { method: "POST", body, headers, duplex: "half" });
  return { req, pulled: () => pulled };
}

test("a body within the limit is read whole, in any alphabet (bytes, not characters, are counted)", async () => {
  assert.equal(await readBodyLimited(new Request("https://x/", { method: "POST", body: "olá 🎣" }), 100), "olá 🎣");
  // "🎣" is 4 bytes in UTF-8 but 2 characters in JavaScript: 9 bytes over a limit of 8
  await assert.rejects(readBodyLimited(new Request("https://x/", { method: "POST", body: "olá 🎣" }), 8), TooLarge);
  assert.equal(await readBodyLimited(new Request("https://x/", { method: "POST" }), 10), "");
});

test("with no Content-Length, reading stops right after the limit: the rest is never pulled", async () => {
  const MB = "a".repeat(1024 * 1024);
  const r = chunked(Array.from({ length: 50 }, () => MB)); // 50 MB on offer
  await assert.rejects(readBodyLimited(r.req, 12_000), TooLarge);
  assert.ok(r.pulled() <= 2, `pulled ${r.pulled()} MB`);
});

test("a declared Content-Length past the limit is refused before reading anything", async () => {
  const r = chunked(["x"], { "Content-Length": "999999" });
  await assert.rejects(readBodyLimited(r.req, 200), TooLarge);
  assert.equal(r.req.bodyUsed, false); // the stream was never opened
});

test("a missing Content-Length is not 0: the old check (Number(null) <= 200) let any body through", async () => {
  assert.equal(Number(null) <= 200, true); // the hole this closes
  const r = chunked(["{\"key\":\"", "a".repeat(5000), "\"}"]);
  assert.deepEqual(await readJsonLimited(r.req, 200), { status: 413 });
});

test("JSON within the limit: the value; not JSON: 400; too large: 413", async () => {
  const req = (body) => new Request("https://x/", { method: "POST", body });
  assert.deepEqual(await readJsonLimited(req('{"key":"abc"}'), 200), { value: { key: "abc" } });
  assert.deepEqual(await readJsonLimited(req("not json"), 200), { status: 400 });
  assert.deepEqual(await readJsonLimited(req("x".repeat(201)), 200), { status: 413 });
});
