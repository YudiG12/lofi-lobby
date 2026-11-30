// GitHub OAuth Web Flow (worker/github-auth.js) tested through its HTTP handler seam.
import { test } from "node:test";
import assert from "node:assert/strict";
import { hasGithubWebAuth, handleGithubAuth } from "../worker/github-auth.js";
import worker, { Room } from "../worker/index.js";

const ENV = {
  GITHUB_CLIENT_ID: "Iv23liTestApp",
  GITHUB_CLIENT_SECRET: "super-secret-value",
  ALLOWED_ORIGINS: "http://localhost:5173",
};

function makeDeps(overrides = {}) {
  return {
    env: { ...ENV },
    accounts: {
      on: true,
      signIn: async ({ login }) => ({ n: 1, login, at: 1000, created: true }),
      openSession: async () => {},
    },
    allow: () => true,
    refreshPrs: async () => ({}),
    fetch: async () => { throw new Error("unexpected fetch"); },
    now: () => 1_700_000_000_000,
    ...overrides,
  };
}

test("hasGithubWebAuth is true only when client id, secret and D1 accounts are all available", () => {
  assert.equal(hasGithubWebAuth(ENV, true), true);
  assert.equal(hasGithubWebAuth({ ...ENV, GITHUB_CLIENT_SECRET: "" }, true), false);
  assert.equal(hasGithubWebAuth({ ...ENV, GITHUB_CLIENT_ID: "" }, true), false);
  assert.equal(hasGithubWebAuth(ENV, false), false);
});

test("GET /api/auth/github redirects to GitHub authorize with PKCE S256, state, scope and signed HttpOnly cookie", async () => {
  const req = new Request("https://lofi-lobby.example/api/auth/github?mode=popup");
  const res = await handleGithubAuth(req, makeDeps());

  assert.equal(res.status, 302);
  assert.equal(res.headers.get("Cache-Control"), "no-store");

  const loc = new URL(res.headers.get("Location"));
  assert.equal(loc.origin + loc.pathname, "https://github.com/login/oauth/authorize");
  assert.equal(loc.searchParams.get("client_id"), ENV.GITHUB_CLIENT_ID);
  assert.equal(loc.searchParams.get("redirect_uri"), "https://lofi-lobby.example/api/auth/callback");
  assert.equal(loc.searchParams.get("scope"), "user:email");
  assert.equal(loc.searchParams.get("code_challenge_method"), "S256");
  assert.match(loc.searchParams.get("state") || "", /^[a-f0-9]{64}$/);
  assert.match(loc.searchParams.get("code_challenge") || "", /^[A-Za-z0-9_-]{43}$/);

  const cookie = res.headers.get("Set-Cookie") || "";
  assert.match(cookie, /^gh_oauth=[^;]+;/);
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /SameSite=Lax/i);
  assert.match(cookie, /Path=\/api\/auth\/callback/i);
  assert.match(cookie, /Max-Age=600/i);
  assert.match(cookie, /;\s*Secure/i);
});

test("auth endpoints refuse missing secret (404), non-GET methods (405), and rate-limited IPs (429)", async () => {
  const noSecret = await handleGithubAuth(
    new Request("https://lofi-lobby.example/api/auth/github"),
    makeDeps({ env: { GITHUB_CLIENT_ID: ENV.GITHUB_CLIENT_ID } }),
  );
  assert.equal(noSecret.status, 404);

  const wrongMethod = await handleGithubAuth(
    new Request("https://lofi-lobby.example/api/auth/github", { method: "POST" }),
    makeDeps(),
  );
  assert.equal(wrongMethod.status, 405);

  const limited = await handleGithubAuth(
    new Request("https://lofi-lobby.example/api/auth/github"),
    makeDeps({ allow: () => false }),
  );
  assert.equal(limited.status, 429);
});

test("Referer in ALLOWED_ORIGINS sets local dev redirect_uri without Secure; untrusted Referer is ignored", async () => {
  const devRes = await handleGithubAuth(
    new Request("http://localhost:8787/api/auth/github", { headers: { Referer: "http://localhost:5173/" } }),
    makeDeps(),
  );
  const devLoc = new URL(devRes.headers.get("Location"));
  assert.equal(devLoc.searchParams.get("redirect_uri"), "http://localhost:5173/api/auth/callback");
  assert.doesNotMatch(devRes.headers.get("Set-Cookie") || "", /;\s*Secure/i);

  const evilRes = await handleGithubAuth(
    new Request("https://lofi-lobby.example/api/auth/github", { headers: { Referer: "https://evil.example/phish" } }),
    makeDeps(),
  );
  const evilLoc = new URL(evilRes.headers.get("Location"));
  assert.equal(evilLoc.searchParams.get("redirect_uri"), "https://lofi-lobby.example/api/auth/callback");
});

test("GET /api/auth/callback exchanges code with PKCE verifier, creates session in D1, refreshes PRs, and returns nonce-CSP popup handoff", async () => {
  const startRes = await handleGithubAuth(
    new Request("https://lofi-lobby.example/api/auth/github?mode=popup"),
    makeDeps(),
  );
  const authLoc = new URL(startRes.headers.get("Location"));
  const state = authLoc.searchParams.get("state");
  const challenge = authLoc.searchParams.get("code_challenge");
  const rawCookie = (startRes.headers.get("Set-Cookie") || "").split(";")[0];

  let tokenPayload = null;
  let signedIn = null;
  let opened = null;
  let createdHash = null;
  let prsAuthHeader = null;

  const fakeFetch = async (url, init = {}) => {
    const s = String(url);
    if (s === "https://github.com/login/oauth/access_token") {
      tokenPayload = JSON.parse(init.body);
      return Response.json({ access_token: "ghu_one_time_secret_token" });
    }
    if (s === "https://api.github.com/user") {
      assert.equal(init.headers.Authorization, "Bearer ghu_one_time_secret_token");
      return Response.json({ id: 4242, login: "OctoCat" });
    }
    if (s === "https://api.github.com/user/emails?per_page=100") {
      return Response.json([
        { email: "secondary@example.com", primary: false, verified: true },
        { email: "Octo@Example.com", primary: true, verified: true },
      ]);
    }
    throw new Error("unexpected fetch: " + s);
  };

  const deps = makeDeps({
    fetch: fakeFetch,
    accounts: {
      on: true,
      signIn: async (who) => {
        signedIn = who;
        return { n: 7, login: who.login, at: 1000, created: true };
      },
      openSession: async (hash, n) => {
        opened = { hash, n };
      },
    },
    refreshPrs: async (headers) => {
      prsAuthHeader = headers.Authorization;
      return { octocat: 3 };
    },
    onCreated: (hash) => {
      createdHash = hash;
    },
  });

  const cbReq = new Request(
    `https://lofi-lobby.example/api/auth/callback?code=gh_code_123&state=${state}`,
    { headers: { Cookie: rawCookie } },
  );
  const cbRes = await handleGithubAuth(cbReq, deps);

  assert.equal(cbRes.status, 200);
  assert.equal(cbRes.headers.get("Cache-Control"), "no-store");
  assert.equal(cbRes.headers.get("Referrer-Policy"), "no-referrer");
  assert.equal(cbRes.headers.get("X-Frame-Options"), "DENY");
  assert.match(cbRes.headers.get("Set-Cookie") || "", /^gh_oauth=;.*Max-Age=0/i);

  // Verify PKCE verifier hashes back to the challenge sent to GitHub
  assert.equal(tokenPayload.client_id, ENV.GITHUB_CLIENT_ID);
  assert.equal(tokenPayload.client_secret, ENV.GITHUB_CLIENT_SECRET);
  assert.equal(tokenPayload.code, "gh_code_123");
  assert.equal(tokenPayload.redirect_uri, "https://lofi-lobby.example/api/auth/callback");
  const hashedVerifier = Buffer.from(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(tokenPayload.code_verifier)),
  ).toString("base64url");
  assert.equal(hashedVerifier, challenge);

  // Verify account + session + PR refresh
  assert.deepEqual(signedIn, { login: "octocat", githubId: 4242, email: "octo@example.com" });
  assert.equal(opened.n, 7);
  assert.match(opened.hash, /^gh:[a-f0-9]{64}$/);
  assert.equal(createdHash, opened.hash);
  assert.equal(prsAuthHeader, "Bearer ghu_one_time_secret_token");

  // Verify handoff HTML has matching CSP nonce, never leaks GitHub token or email, and posts session
  const csp = cbRes.headers.get("Content-Security-Policy") || "";
  const nonceMatch = csp.match(/script-src 'nonce-([A-Za-z0-9_-]+)'/);
  assert.ok(nonceMatch, "CSP must specify a script nonce");
  const html = await cbRes.text();
  assert.ok(html.includes(`<script nonce="${nonceMatch[1]}">`));
  assert.equal(html.includes("ghu_one_time_secret_token"), false, "GitHub token must never reach browser");
  assert.equal(html.includes("octo@example.com"), false, "Email must never reach browser");
  assert.match(html, /"mode":"popup"/);
  assert.match(html, /"login":"octocat"/);
  assert.match(html, /"prs":3/);
  assert.match(html, /"session":"[a-f0-9]{48}"/);
});

test("GET /api/auth/callback in redirect mode renders redirect handoff with session saved cleanly", async () => {
  const startRes = await handleGithubAuth(
    new Request("https://lofi-lobby.example/api/auth/github?mode=redirect"),
    makeDeps(),
  );
  const state = new URL(startRes.headers.get("Location")).searchParams.get("state");
  const rawCookie = (startRes.headers.get("Set-Cookie") || "").split(";")[0];

  const fakeFetch = async (url) => {
    const s = String(url);
    if (s.endsWith("/access_token")) return Response.json({ access_token: "tok" });
    if (s.endsWith("/user")) return Response.json({ id: 99, login: "maria" });
    return Response.json([]);
  };

  const cbRes = await handleGithubAuth(
    new Request(`https://lofi-lobby.example/api/auth/callback?code=abc&state=${state}`, {
      headers: { Cookie: rawCookie },
    }),
    makeDeps({ fetch: fakeFetch }),
  );
  assert.equal(cbRes.status, 200);
  const html = await cbRes.text();
  assert.match(html, /"mode":"redirect"/);
  assert.match(html, /localStorage\.setItem\("github-session"/);
  assert.match(html, /location\.replace\("\/"\)/);
});

test("callback refuses a tampered cookie, a mismatched state and a cancelled login without calling GitHub", async () => {
  const calls = [];
  const deps = makeDeps({ fetch: async (url) => { calls.push(String(url)); throw new Error("no fetch"); } });
  const start = await handleGithubAuth(new Request("https://lofi-lobby.example/api/auth/github"), deps);
  const state = new URL(start.headers.get("Location")).searchParams.get("state");
  const raw = (start.headers.get("Set-Cookie") || "").split(";")[0];
  const flipped = raw.slice(0, -1) + (raw.endsWith("a") ? "b" : "a");

  const tampered = await handleGithubAuth(
    new Request(`https://lofi-lobby.example/api/auth/callback?code=gh_code_123&state=${state}`, { headers: { Cookie: flipped } }),
    deps,
  );
  assert.equal(tampered.status, 400);
  assert.match(tampered.headers.get("Set-Cookie") || "", /^gh_oauth=;.*Max-Age=0/i);

  const wrongState = "ab".repeat(32);
  const mismatched = await handleGithubAuth(
    new Request(`https://lofi-lobby.example/api/auth/callback?code=gh_code_123&state=${wrongState}`, { headers: { Cookie: raw } }),
    deps,
  );
  assert.equal(mismatched.status, 400);

  const cancelled = await handleGithubAuth(
    new Request(`https://lofi-lobby.example/api/auth/callback?error=access_denied&state=${state}`, { headers: { Cookie: raw } }),
    deps,
  );
  assert.equal(cancelled.status, 400);
  assert.equal(await cancelled.text(), "github login failed");
  assert.deepEqual(calls, []);
});

function fakeRoom(env) {
  globalThis.WebSocketRequestResponsePair ??= class WebSocketRequestResponsePair {};
  return new Room({
    storage: {},
    setWebSocketAutoResponse() {},
    getWebSockets: () => [],
  }, { DB: {}, GITHUB_REPO: "YudiG12/lofi-lobby", ...env });
}

test("the room serves the web login only when the client secret is set, and rate-limits it", async () => {
  const off = await fakeRoom({ GITHUB_CLIENT_ID: "Iv23liTestApp" }).fetch(new Request("https://lofi-lobby.example/api/auth/github"));
  assert.equal(off.status, 404);

  const room = fakeRoom({ GITHUB_CLIENT_ID: "Iv23liTestApp", GITHUB_CLIENT_SECRET: "super-secret-value" });
  for (let i = 0; i < 4; i++) {
    const res = await room.fetch(new Request("https://lofi-lobby.example/api/auth/github"));
    assert.equal(res.status, 302, `try ${i}`);
  }
  const limited = await room.fetch(new Request("https://lofi-lobby.example/api/auth/github"));
  assert.equal(limited.status, 429);
});

test("the worker forwards /api/auth/github and /api/auth/callback to the room", async () => {
  const seen = [];
  const env = {
    ROOM: {
      idFromName: (name) => name,
      get: (id) => ({
        fetch: async (req) => {
          seen.push([id, new URL(req.url).pathname]);
          return new Response(null, { status: 204 });
        },
      }),
    },
  };
  const start = await worker.fetch(new Request("https://lofi-lobby.example/api/auth/github"), env);
  const back = await worker.fetch(new Request("https://lofi-lobby.example/api/auth/callback?code=abc&state=ab"), env);
  assert.equal(start.status, 204);
  assert.equal(back.status, 204);
  assert.deepEqual(seen, [["lobby", "/api/auth/github"], ["lobby", "/api/auth/callback"]]);
});
