import { test } from "node:test";
import assert from "node:assert/strict";
import { Room } from "../worker/index.js";

const BODY_LIMIT = 2_000_000;

test("reproduces the GitHub webhook reading an oversized body before rejecting it", async () => {
  // Why this matters: checking the size after req.text() does not limit memory use.
  // An unauthenticated caller can make the Worker buffer the complete request body
  // before the endpoint notices that it is over the 2 MB limit. Repeated large
  // requests could consume memory and CPU even though every request is rejected.
  //
  // This test documents the vulnerable behavior. When the endpoint is fixed to
  // stop reading at the limit, update this test to expect an early 413 response
  // and assert that no more than BODY_LIMIT bytes were consumed.
  const payloadSize = BODY_LIMIT + 1;
  const chunkSize = 64 * 1024;
  let bytesProduced = 0;

  const body = new ReadableStream({
    pull(controller) {
      if (bytesProduced === payloadSize) return controller.close();
      const size = Math.min(chunkSize, payloadSize - bytesProduced);
      controller.enqueue(new Uint8Array(size).fill(0x61));
      bytesProduced += size;
    },
  });

  const request = new Request("https://lobby.example/api/github", {
    method: "POST",
    body,
    duplex: "half",
  });

  const response = await Room.prototype.githubHook.call(
    { env: { GITHUB_WEBHOOK_SECRET: "test-secret" }, state: { waitUntil() {} } },
    request,
  );

  // The handler rejects the request, but only after req.text() has consumed it all.
  assert.equal(response.status, 401);
  assert.equal(bytesProduced, payloadSize);
  assert.ok(bytesProduced > BODY_LIMIT);
});
