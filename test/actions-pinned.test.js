// Every GitHub Action the workflows use is pinned to a full commit (ADR 051): a tag such as @v7 can be
// moved to other code by whoever controls the action's repository, a commit can't.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const dir = new URL("../.github/workflows/", import.meta.url);
const uses = readdirSync(dir)
  .filter((f) => /\.ya?ml$/.test(f))
  .flatMap((f) => [...readFileSync(new URL(f, dir), "utf8").matchAll(/^\s*-?\s*uses:\s*(\S+)/gm)].map((m) => [f, m[1]]));

test("the workflows use actions", () => {
  assert.ok(uses.length >= 4);
});

test("every action is pinned to a 40-character commit", () => {
  for (const [file, ref] of uses) {
    if (ref.startsWith("./")) continue; // an action in this repository
    assert.match(ref, /^[\w.-]+\/[\w./-]+@[0-9a-f]{40}$/, `${file}: ${ref}`);
  }
});

// How many checkout steps don't set their own with.persist-credentials: false (a comment doesn't count)
function checkoutsKeepingToken(text) {
  const lines = text.split(/\r?\n/).map((l) => l.replace(/(^|\s)#.*$/, ""));
  const indent = (l) => l.search(/\S/);
  let keep = 0;
  lines.forEach((l, i) => {
    if (!/^\s*(-\s+)?uses:\s*actions\/checkout@/.test(l)) return;
    let start = i; // the step begins at its "- "
    while (start > 0 && !/^\s*-\s/.test(lines[start])) start--;
    const dash = indent(lines[start]);
    let end = i + 1; // and ends at the next line no deeper than its "- "
    while (end < lines.length && (indent(lines[end]) < 0 || indent(lines[end]) > dash)) end++;
    const step = lines.slice(start, end);
    const w = step.findIndex((s) => /^\s*(-\s+)?with:\s*$/.test(s));
    const off = w >= 0 && step.slice(w + 1).some((s) => indent(s) > indent(step[w]) && /^\s*persist-credentials:\s*false\s*$/.test(s));
    if (!off) keep++;
  });
  return keep;
}

test("checkout doesn't leave the token in .git/config", () => {
  for (const f of readdirSync(dir).filter((f) => /\.ya?ml$/.test(f))) {
    assert.equal(checkoutsKeepingToken(readFileSync(new URL(f, dir), "utf8")), 0, f);
  }
});

test("a commented-out persist-credentials, or one on another step, doesn't count", () => {
  const on = "      - uses: actions/checkout@abc\n        with:\n          persist-credentials: false\n";
  assert.equal(checkoutsKeepingToken("steps:\n" + on), 0);
  assert.equal(checkoutsKeepingToken("steps:\n      - name: get\n        uses: actions/checkout@abc\n        with:\n          persist-credentials: false # why\n"), 0);
  assert.equal(checkoutsKeepingToken("steps:\n      - uses: actions/checkout@abc\n        with:\n          # persist-credentials: false\n"), 1);
  assert.equal(checkoutsKeepingToken("steps:\n      - uses: actions/checkout@abc\n      - uses: actions/setup-node@abc\n        with:\n          persist-credentials: false\n"), 1);
  assert.equal(checkoutsKeepingToken("steps:\n      - uses: actions/checkout@abc\n" + on), 1);
});
