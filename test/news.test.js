import { test } from "node:test";
import assert from "node:assert/strict";
import { NEWS_PRS, cleanLine, isBundle, mergedPulls, prTitle, topContributors, webhookSigned } from "../worker/news.js";

test("a pull request's title loses its conventional-commit prefix and starts in capitals", () => {
  assert.equal(prTitle("feat(ui): collapsible commands card"), "Collapsible commands card");
  assert.equal(prTitle("fix!: no more double seats"), "No more double seats");
  assert.equal(prTitle("Christmas in town"), "Christmas in town");
  assert.equal(prTitle("  "), "");
  assert.equal(prTitle(42), "");
});

test("only merged pull requests with a real author make the news, newest first", () => {
  const prs = mergedPulls([
    { number: 1, title: "old", user: { login: "a" }, merged_at: "2026-11-01T00:00:00Z" },
    { number: 2, title: "closed, not merged", user: { login: "b" }, merged_at: null },
    { number: 3, title: "new", user: { login: "Some-One" }, merged_at: "2026-11-20T00:00:00Z" },
    { number: 4, title: "bad login", user: { login: "<script>" }, merged_at: "2026-11-21T00:00:00Z" },
    { number: -5, title: "bad number", user: { login: "c" }, merged_at: "2026-11-21T00:00:00Z" },
    null,
  ]);
  assert.deepEqual(prs.map((p) => [p.n, p.login, p.title]), [[3, "Some-One", "New"], [1, "a", "Old"]]);
  assert.equal(mergedPulls("nope").length, 0);
  const many = Array.from({ length: 90 }, (_, i) => ({ number: i + 1, title: "t", user: { login: "x" }, merged_at: new Date(i * 1000).toISOString() }));
  assert.equal(mergedPulls(many).length, NEWS_PRS);
});

test("a line from outside loses control and invisible characters", () => {
  assert.equal(cleanLine("a\u0000b", 10), "a b");
  assert.equal(cleanLine("hello\u202e there\n\nfriends", 50), "hello there friends");
});

test("GitHub's webhook counts only with the right signature", async () => {
  const body = JSON.stringify({ action: "closed" });
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode("s3cret"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const hex = [...new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body)))].map((b) => b.toString(16).padStart(2, "0")).join("");
  assert.equal(await webhookSigned("s3cret", body, "sha256=" + hex), true);
  assert.equal(await webhookSigned("other", body, "sha256=" + hex), false);
  assert.equal(await webhookSigned("s3cret", body + " ", "sha256=" + hex), false);
  assert.equal(await webhookSigned("s3cret", body, "sha1=" + hex), false);
  assert.equal(await webhookSigned("", body, "sha256=" + hex), false);
  assert.equal(await webhookSigned("s3cret", body, null), false);
});

test("a pull request's banner is its first picture, only when uploaded to GitHub", async () => {
  const { prBanner } = await import("../worker/news.js");
  const up = "https://github.com/user-attachments/assets/ce777c19-7708-4bbd-bd97-0cc485c4d91a";
  assert.equal(prBanner(`text\n![shot](${up})\n![two](https://github.com/user-attachments/assets/00000000-0000-0000-0000-000000000000)`), up);
  assert.equal(prBanner(`<img width="793" alt="x" src="${up}" />`), up);
  assert.equal(prBanner("![x](https://user-images.githubusercontent.com/123/abc-def.png)"), "https://user-images.githubusercontent.com/123/abc-def.png");
  assert.equal(prBanner("![x](https://evil.example/a.png)"), "");
  assert.equal(prBanner(`![x](https://evil.example/a.png) ![y](${up})`), ""); // the first one is what counts
  assert.equal(prBanner(`![x](${up}?x=<script>)`), "");
  assert.equal(prBanner("![x](javascript:alert(1))"), "");
  assert.equal(prBanner("no picture"), "");
  assert.equal(prBanner(null), "");
  assert.equal(mergedPulls([{ number: 7, title: "t", user: { login: "a" }, merged_at: "2026-11-01T00:00:00Z", body: `![b](${up})` }])[0].banner, up);
});

test("the ranking counts merged pull requests per author and lists their newest", async () => {
  const { topContributors, TOP_LIST } = await import("../worker/news.js");
  const pr = (number, login, day, merged = true) => ({ number, title: `feat: thing ${number}`, user: { login }, merged_at: merged ? `2026-11-${String(day).padStart(2, "0")}T00:00:00Z` : null });
  const top = topContributors([pr(1, "ana", 1), pr(2, "Bia", 2), pr(3, "ana", 3), pr(4, "bia", 4), pr(5, "bia", 5, false), pr(6, "caio", 6), pr(7, "<x>", 7)]);
  assert.deepEqual(top.map((c) => [c.login, c.prs]), [["Bia", 2], ["ana", 2], ["caio", 1]]); // a tie goes to who merged last
  assert.deepEqual(top[1].list, [{ n: 3, title: "Thing 3" }, { n: 1, title: "Thing 1" }]);
  const many = topContributors(Array.from({ length: 50 }, (_, i) => pr(i + 1, "zed", (i % 28) + 1)));
  assert.equal(many[0].prs, 50);
  assert.equal(many[0].list.length, TOP_LIST);
});

test("a pull request that brings others in together is left out; the ones inside keep their authors", () => {
  const repo = { full_name: "o/r" };
  const pr = (number, login, ref, from = repo) => ({ number, title: "t" + number, user: { login }, merged_at: "2026-12-02T00:00:00Z", head: { ref, repo: from }, base: { repo } });
  const list = [
    pr(1, "owner", "integration/15-prs"),
    pr(2, "ana", "feat/x", { full_name: "ana/r" }),
    pr(3, "bia", "integration/mine", { full_name: "bia/r" }), // a fork's branch, whatever its name
    pr(4, "owner", "fix/y"),
    pr(5, "leo", "feat/z", null), // the fork is gone
  ];
  assert.deepEqual(list.map(isBundle), [true, false, false, false, false]);
  assert.deepEqual(mergedPulls(list).map((p) => p.n), [5, 4, 3, 2]);
  assert.deepEqual(topContributors(list).map((c) => [c.login, c.prs]).sort(), [["ana", 1], ["bia", 1], ["leo", 1], ["owner", 1]]);
  for (const odd of [null, undefined, {}, { head: {} }, { head: { repo: null, ref: "integration/x" }, base: {} }]) assert.equal(isBundle(odd), false);
});
