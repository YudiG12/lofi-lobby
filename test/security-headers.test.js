import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SECURE_HEADERS, secureHeaders } from "../worker/headers.js";

// public/_headers: "/path" lines, then indented "Name: value" lines for that path
function rules() {
  const out = new Map();
  let path = null;
  for (const line of readFileSync(new URL("../public/_headers", import.meta.url), "utf8").split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith("#")) continue;
    if (!/^\s/.test(line)) out.set((path = line.trim()), new Map());
    else if (!line.trim().startsWith("!")) {
      const at = line.indexOf(":");
      out.get(path).set(line.slice(0, at).trim().toLowerCase(), line.slice(at + 1).trim());
    }
  }
  return out;
}
const csp = (value) => new Map(value.split(";").map((d) => d.trim().split(/\s+/)).map(([k, ...v]) => [k, v]));

test("every page: no framing, no MIME sniffing, HTTPS only, no referrer to other sites, no device features", () => {
  const all = rules().get("/*");
  assert.equal(all.get("x-frame-options"), "DENY");
  assert.equal(all.get("x-content-type-options"), "nosniff");
  assert.match(all.get("strict-transport-security"), /max-age=\d{8,}/);
  assert.equal(all.get("referrer-policy"), "strict-origin-when-cross-origin");
  for (const f of ["camera=()", "microphone=()", "geolocation=()"]) assert.ok(all.get("permissions-policy").includes(f), f);
});

test("the game's Content-Security-Policy: no inline or eval'd script, no plugins, no framing, nothing loaded from anywhere", () => {
  const p = csp(rules().get("/*").get("content-security-policy"));
  assert.deepEqual(p.get("default-src"), ["'self'"]);
  for (const bad of ["'unsafe-inline'", "'unsafe-eval'", "*", "data:", "http:", "https:"]) assert.ok(!p.get("script-src").includes(bad), `script-src ${bad}`);
  assert.deepEqual(p.get("object-src"), ["'none'"]);
  assert.deepEqual(p.get("frame-ancestors"), ["'none'"]);
  assert.deepEqual(p.get("base-uri"), ["'self'"]);
  assert.deepEqual(p.get("connect-src"), ["'self'"]); // the WebSocket and the API: this site only
  // pictures: GitHub (avatars, the news banners and where they are stored), YouTube's covers; no wildcard host
  for (const src of p.get("img-src")) assert.ok(!["*", "https:", "http:"].includes(src) && !/^https:\/\/\*\.(com|net|org)$/.test(src), src);
  assert.ok(p.get("frame-src").every((s) => /^https:\/\/www\.youtube(-nocookie)?\.com$/.test(s)));
});

test("the stats page has its own policy, still without framing or plugins", () => {
  const p = csp(rules().get("/stats.html").get("content-security-policy"));
  assert.deepEqual(p.get("frame-ancestors"), ["'none'"]);
  assert.deepEqual(p.get("object-src"), ["'none'"]);
  assert.ok(!p.get("script-src").includes("'unsafe-eval'"));
});

test("the Worker's own answers get the headers, keep their own, and a WebSocket upgrade is untouched", () => {
  const res = secureHeaders(new Response("{}", { headers: { "Content-Type": "application/json", "Referrer-Policy": "no-referrer" } }));
  for (const [k, v] of Object.entries(SECURE_HEADERS)) if (k !== "Referrer-Policy") assert.equal(res.headers.get(k), v, k);
  assert.equal(res.headers.get("Referrer-Policy"), "no-referrer"); // an answer's own header wins
  assert.equal(res.headers.get("Content-Type"), "application/json");
  const upgrade = { status: 101, webSocket: {} };
  assert.equal(secureHeaders(upgrade), upgrade);
});
