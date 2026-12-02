import test from "node:test";
import assert from "node:assert/strict";
import { parseYoutubeId } from "../src/song-queue-url.js";

test("accepts the common link shapes", () => {
  assert.equal(parseYoutubeId("https://www.youtube.com/watch?v=x6ujm9B-vAc"), "x6ujm9B-vAc");
  assert.equal(parseYoutubeId("https://youtube.com/watch?v=x6ujm9B-vAc&t=42s"), "x6ujm9B-vAc");
  assert.equal(parseYoutubeId("https://youtu.be/x6ujm9B-vAc"), "x6ujm9B-vAc");
  assert.equal(parseYoutubeId("https://youtu.be/x6ujm9B-vAc?si=abc"), "x6ujm9B-vAc");
  assert.equal(parseYoutubeId("https://m.youtube.com/watch?v=x6ujm9B-vAc"), "x6ujm9B-vAc");
  assert.equal(parseYoutubeId("https://www.youtube.com/shorts/x6ujm9B-vAc"), "x6ujm9B-vAc");
  assert.equal(parseYoutubeId("https://www.youtube.com/embed/x6ujm9B-vAc"), "x6ujm9B-vAc");
  assert.equal(parseYoutubeId("https://www.youtube.com/live/x6ujm9B-vAc"), "x6ujm9B-vAc");
  assert.equal(parseYoutubeId("  x6ujm9B-vAc  "), "x6ujm9B-vAc");
});

test("accepts a link copied without its scheme, and tolerates a trailing slash", () => {
  assert.equal(parseYoutubeId("youtube.com/watch?v=x6ujm9B-vAc"), "x6ujm9B-vAc");
  assert.equal(parseYoutubeId("www.youtube.com/watch?v=x6ujm9B-vAc"), "x6ujm9B-vAc");
  assert.equal(parseYoutubeId("youtu.be/x6ujm9B-vAc"), "x6ujm9B-vAc");
  assert.equal(parseYoutubeId("https://youtu.be/x6ujm9B-vAc/"), "x6ujm9B-vAc");
  assert.equal(parseYoutubeId("https://www.youtube.com/shorts/x6ujm9B-vAc/"), "x6ujm9B-vAc");
});

test("rejects a scheme that isn't http(s) and a link that smuggles another host", () => {
  assert.equal(parseYoutubeId("ftp://youtube.com/watch?v=x6ujm9B-vAc"), null);
  assert.equal(parseYoutubeId("https://evil.com@youtube.com/watch?v=x6ujm9B-vAc"), null);
  assert.equal(parseYoutubeId("https://youtube.com.evil.com/watch?v=x6ujm9B-vAc"), null);
});

test("rejects anything that is not a YouTube video link", () => {
  assert.equal(parseYoutubeId(""), null);
  assert.equal(parseYoutubeId("not a link"), null);
  assert.equal(parseYoutubeId("https://example.com/watch?v=x6ujm9B-vAc"), null);
  assert.equal(parseYoutubeId("https://www.youtube.com/"), null);
  assert.equal(parseYoutubeId("https://www.youtube.com/channel/UC123"), null);
  assert.equal(parseYoutubeId("https://www.youtube.com/watch?v=short"), null);
  assert.equal(parseYoutubeId("javascript:alert(1)"), null);
  assert.equal(parseYoutubeId(null), null);
  assert.equal(parseYoutubeId(undefined), null);
});
