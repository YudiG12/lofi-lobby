import { test } from "node:test";
import assert from "node:assert/strict";
import { HOT_MS, NEWS_PRS, cleanLine, isBundle, mergedPulls, openPulls, prSection, prTitle, rankOpen, topContributors, webhookSigned } from "../worker/news.js";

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

test("coming soon lists the open pull requests, without drafts or bundles, newest first", () => {
  const repo = { full_name: "o/r" };
  const open = openPulls([
    { number: 10, state: "open", title: "feat: old one", user: { login: "a" }, created_at: "2026-11-01T00:00:00Z" },
    { number: 11, state: "open", draft: true, title: "draft", user: { login: "a" }, created_at: "2026-11-02T00:00:00Z" },
    { number: 12, state: "open", title: "bundle", user: { login: "a" }, created_at: "2026-11-03T00:00:00Z", head: { ref: "integration/x", repo }, base: { repo } },
    { number: 13, state: "closed", title: "closed", user: { login: "a" }, created_at: "2026-11-04T00:00:00Z" },
    { number: 14, state: "open", title: "fix: new one", user: { login: "b" }, created_at: "2026-11-05T00:00:00Z", body: "x" },
  ]);
  assert.deepEqual(open.map((p) => [p.n, p.title, p.login]), [[14, "New one", "b"], [10, "Old one", "a"]]);
  assert.equal(open[0].at, Date.parse("2026-11-05T00:00:00Z"));
});

test("the most stamped lead; on a tie the one opened last", () => {
  const now = Date.parse("2026-12-03T12:00:00Z");
  const open = [1, 2, 3, 4].map((n) => ({ n, at: now - (10 - n) * 86400_000 }));
  const ranked = rankOpen(open, new Map([[1, 5], [3, 2], [2, 2]]), now);
  assert.deepEqual(ranked.map((p) => [p.n, p.stamps]), [[1, 5], [3, 2], [2, 2], [4, 0]]);
  assert.ok(ranked.every((p) => !p.hot)); // all older than four hours
});

test("HOT NEWS: only among the five opened last, and only while under four hours old", () => {
  const now = Date.parse("2026-12-03T12:00:00Z");
  // seven opened in the last hour, one five hours ago
  const open = [...Array.from({ length: 7 }, (_, i) => ({ n: i + 1, at: now - (i + 1) * 60_000 })), { n: 50, at: now - HOT_MS - 3600_000 }];
  const hot = rankOpen(open, new Map(), now).filter((p) => p.hot).map((p) => p.n);
  assert.deepEqual(hot.sort((a, b) => a - b), [1, 2, 3, 4, 5]);
  // the five newest, but one is past four hours: it loses the tag, nobody older takes its place
  const few = [{ n: 1, at: now - 60_000 }, { n: 2, at: now - HOT_MS - 1 }];
  assert.deepEqual(rankOpen(few, new Map(), now).filter((p) => p.hot).map((p) => p.n), [1]);
});

test("a title's prefix gives the paper's section; no prefix, no section", () => {
  assert.equal(prSection("feat(ui): collapsible commands card"), "new");
  assert.equal(prSection("fix!: no more double seats"), "repairs");
  assert.equal(prSection("perf: lighter coaster rails"), "faster");
  for (const t of ["ci: pin actions", "docs: threat model", "chore: bump", "refactor: split", "test: more", "sec: body limit"]) assert.equal(prSection(t), "behind the scenes");
  assert.equal(prSection("Christmas in town"), "");
  assert.equal(prSection("mail: letters"), "");
  assert.equal(prSection(null), "");
  const [pr] = mergedPulls([{ number: 1, title: "fix: seats", user: { login: "a" }, merged_at: "2026-11-01T00:00:00Z" }]);
  assert.equal(pr.section, "repairs");
  assert.equal(mergedPulls([{ number: 2, title: "Seats", user: { login: "a" }, merged_at: "2026-11-01T00:00:00Z" }])[0].section, undefined);
});
