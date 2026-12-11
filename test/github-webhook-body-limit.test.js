import { test } from "node:test";
import assert from "node:assert/strict";
import { Room } from "../worker/index.js";

const BODY_LIMIT = 2_000_000;
const room = { env: { GITHUB_WEBHOOK_SECRET: "test-secret" }, state: { waitUntil() {} } };

test("rejects a GitHub webhook whose Content-Length exceeds the limit without reading its body", async () => {
  let bytesProduced = 0;
  const body = new ReadableStream({
    pull(controller) {
      const chunk = new Uint8Array(1024);
      bytesProduced += chunk.byteLength;
      controller.enqueue(chunk);
    },
  }, { highWaterMark: 0 });
  const request = new Request("https://lobby.example/api/github", {
    method: "POST",
    headers: { "Content-Length": String(BODY_LIMIT + 1) },
    body,
    duplex: "half",
  });

  const response = await Room.prototype.githubHook.call(room, request);

  assert.equal(response.status, 413);
  assert.equal(bytesProduced, 0);
});

test("stops reading an oversized GitHub webhook when Content-Length is absent", async () => {
  const payloadSize = 10_000_000;
  const chunkSize = 64 * 1024;
  let bytesProduced = 0;
  let canceled = false;
  const body = new ReadableStream({
    pull(controller) {
      if (bytesProduced === payloadSize) return controller.close();
      const size = Math.min(chunkSize, payloadSize - bytesProduced);
      controller.enqueue(new Uint8Array(size).fill(0x61));
      bytesProduced += size;
    },
    cancel() { canceled = true; },
  }, { highWaterMark: 0 });
  const request = new Request("https://lobby.example/api/github", {
    method: "POST",
    body,
    duplex: "half",
  });

  const response = await Room.prototype.githubHook.call(room, request);

  assert.equal(response.status, 413);
  assert.equal(canceled, true);
  assert.ok(bytesProduced < payloadSize, `expected early cancellation, but produced ${bytesProduced} bytes`);
});

test("accepts and verifies a signed webhook body within the limit", async () => {
  const body = new TextEncoder().encode(JSON.stringify({ action: "closed" }));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode("test-secret"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = [...new Uint8Array(await crypto.subtle.sign("HMAC", key, body))]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
  const request = new Request("https://lobby.example/api/github", {
    method: "POST",
    headers: { "X-Hub-Signature-256": `sha256=${signature}` },
    body,
  });

  const response = await Room.prototype.githubHook.call(room, request);

  assert.equal(response.status, 204);
});
