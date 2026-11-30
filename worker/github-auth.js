// GitHub OAuth Web Application Flow (/api/auth/github and /api/auth/callback).
// Works with both GitHub Apps (Account permissions: Email addresses Read-only) and OAuth Apps (scope user:email).
// Only active when GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET and D1 (DB) are configured; otherwise the client
// falls back automatically to the Device Flow in worker/index.js.

import { primaryEmail } from "./accounts.js";

const GH_WEB = "https://github.com";
const STATE_COOKIE = "gh_oauth";
const STATE_TTL_S = 600;
const STATE_PREFIX = "gh-oauth-state|";

const b64url = (bytes) => {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
};

const randomHex = (n) =>
  [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, "0")).join("");

const randomB64url = (n) => b64url(crypto.getRandomValues(new Uint8Array(n)));

async function sha256B64url(text) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return b64url(new Uint8Array(hash));
}

async function hmacKey(secret) {
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(STATE_PREFIX + secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

async function packState(payload, secret) {
  const body = b64url(new TextEncoder().encode(JSON.stringify(payload)));
  const sig = await crypto.subtle.sign("HMAC", await hmacKey(secret), new TextEncoder().encode(body));
  return `${body}.${b64url(new Uint8Array(sig))}`;
}

function cookieHeader(value, { maxAge, secure }) {
  const parts = [
    `${STATE_COOKIE}=${value}`,
    "HttpOnly",
    "SameSite=Lax",
    "Path=/api/auth/callback",
    `Max-Age=${maxAge}`,
  ];
  if (secure) parts.push("Secure");
  return parts.join("; ");
}

function parseOrigins(raw) {
  return String(raw || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function resolveCallbackUrl(req, url, env) {
  if (env?.GITHUB_CALLBACK_URL) {
    try {
      const explicit = new URL(env.GITHUB_CALLBACK_URL);
      if (explicit.protocol === "https:" || explicit.protocol === "http:") return explicit.toString();
    } catch {}
  }
  const trusted = new Set([url.origin, ...parseOrigins(env?.ALLOWED_ORIGINS)]);
  const ref = req.headers.get("Referer");
  if (ref) {
    try {
      const refOrigin = new URL(ref).origin;
      if (trusted.has(refOrigin)) return `${refOrigin}/api/auth/callback`;
    } catch {}
  }
  return `${url.origin}/api/auth/callback`;
}

export function hasGithubWebAuth(env, accountsOn) {
  return Boolean(env?.GITHUB_CLIENT_ID && env?.GITHUB_CLIENT_SECRET && accountsOn);
}

/** The session hash stored in D1. The browser keeps the raw 48 hex chars, never this. */
export async function sessionKey(session) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode("github|" + session));
  return "gh:" + [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const GH_LOGIN = /^[a-z0-9-]{1,39}$/;
const GH_API = "https://api.github.com";
const GH_HEADERS = { Accept: "application/json", "User-Agent": "lofi-lobby" };

function b64urlDecode(s) {
  const pad = s.length % 4 === 0 ? "" : "=".repeat(4 - (s.length % 4));
  const bin = atob(String(s).replace(/-/g, "+").replace(/_/g, "/") + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function readCookie(req, name) {
  const raw = req.headers.get("Cookie") || "";
  for (const part of raw.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    if (part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return "";
}

async function unpackState(token, secret) {
  const dot = String(token).indexOf(".");
  if (dot <= 0) return null;
  const body = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  try {
    const ok = await crypto.subtle.verify("HMAC", await hmacKey(secret), b64urlDecode(sig), new TextEncoder().encode(body));
    if (!ok) return null;
    return JSON.parse(new TextDecoder().decode(b64urlDecode(body)));
  } catch {
    return null;
  }
}

function callbackUrlOk(value) {
  try {
    const u = new URL(value);
    return (u.protocol === "https:" || u.protocol === "http:") && u.pathname === "/api/auth/callback" && !u.username && !u.password;
  } catch {
    return false;
  }
}

function text(status, msg, extra = {}) {
  return new Response(msg, { status, headers: { "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", ...extra } });
}

function handoffPage({ mode, login, prs, session }, secure) {
  const nonce = randomB64url(16);
  const payload = JSON.stringify({ mode, login, prs, session }).replace(/</g, "\\u003c");
  const html = `<!DOCTYPE html><meta charset="utf-8"><title>github</title><script nonce="${nonce}">const handoff=${payload};try{localStorage.setItem("github-session",handoff.session)}catch(e){}if(handoff.mode==="popup"&&window.opener&&window.opener!==window){try{window.opener.postMessage({t:"github-ok",session:handoff.session,login:handoff.login,prs:handoff.prs},location.origin)}catch(e){}window.close()}else{location.replace("/")}</script><p>signed in. you can close this window.</p>`;
  return new Response(html, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
      "X-Frame-Options": "DENY",
      "Content-Security-Policy": `default-src 'none'; script-src 'nonce-${nonce}'; base-uri 'none'`,
      "Set-Cookie": cookieHeader("", { maxAge: 0, secure }),
    },
  });
}

export async function handleGithubAuth(req, deps) {
  const { env, accounts, allow, now = Date.now } = deps;
  if (req.method !== "GET") {
    return new Response("method not allowed", { status: 405, headers: { "Cache-Control": "no-store" } });
  }
  if (!hasGithubWebAuth(env, accounts?.on)) {
    return new Response("github web login is not enabled", { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  if (allow && !allow()) {
    return new Response("too many requests", { status: 429, headers: { "Cache-Control": "no-store" } });
  }

  const url = new URL(req.url);
  if (url.pathname === "/api/auth/github") {
    const mode = url.searchParams.get("mode") === "popup" ? "popup" : "redirect";
    const redirectUri = resolveCallbackUrl(req, url, env);
    const state = randomHex(32);
    const verifier = randomB64url(32);
    const challenge = await sha256B64url(verifier);
    const exp = now() + STATE_TTL_S * 1000;
    const packed = await packState({ state, verifier, mode, redirectUri, exp }, env.GITHUB_CLIENT_SECRET);

    const authUrl = new URL(GH_WEB + "/login/oauth/authorize");
    authUrl.searchParams.set("client_id", env.GITHUB_CLIENT_ID);
    authUrl.searchParams.set("redirect_uri", redirectUri);
    authUrl.searchParams.set("scope", "user:email");
    authUrl.searchParams.set("state", state);
    authUrl.searchParams.set("code_challenge", challenge);
    authUrl.searchParams.set("code_challenge_method", "S256");

    return new Response(null, {
      status: 302,
      headers: {
        Location: authUrl.toString(),
        "Set-Cookie": cookieHeader(packed, { maxAge: STATE_TTL_S, secure: redirectUri.startsWith("https://") }),
        "Cache-Control": "no-store",
      },
    });
  }

  if (url.pathname === "/api/auth/callback") return finishGithubAuth(req, url, deps);
  return new Response("not found", { status: 404, headers: { "Cache-Control": "no-store" } });
}

async function finishGithubAuth(req, url, deps) {
  const { env, accounts, refreshPrs, fetch: doFetch = fetch, now = Date.now, onCreated } = deps;
  const secure = url.protocol === "https:";
  const gone = (status, msg) => text(status, msg, { "Set-Cookie": cookieHeader("", { maxAge: 0, secure }) });
  const code = url.searchParams.get("code") || "";
  const state = url.searchParams.get("state") || "";
  if (url.searchParams.get("error") || !/^[A-Za-z0-9._~-]{1,200}$/.test(code) || !/^[a-f0-9]{64}$/.test(state)) {
    return gone(400, "github login failed");
  }
  const packed = await unpackState(readCookie(req, STATE_COOKIE), env.GITHUB_CLIENT_SECRET);
  if (!packed || packed.state !== state || typeof packed.exp !== "number" || packed.exp <= now()) return gone(400, "github login failed");
  if ((packed.mode !== "popup" && packed.mode !== "redirect") || typeof packed.verifier !== "string" || !callbackUrlOk(packed.redirectUri)) {
    return gone(400, "github login failed");
  }

  let token;
  try {
    token = await (await doFetch(GH_WEB + "/login/oauth/access_token", {
      method: "POST",
      headers: { ...GH_HEADERS, "Content-Type": "application/json" },
      body: JSON.stringify({
        client_id: env.GITHUB_CLIENT_ID,
        client_secret: env.GITHUB_CLIENT_SECRET,
        code,
        redirect_uri: packed.redirectUri,
        code_verifier: packed.verifier,
        grant_type: "authorization_code",
      }),
    })).json();
  } catch {
    return gone(400, "github login failed");
  }
  const access = typeof token?.access_token === "string" ? token.access_token : "";
  if (!access || access.length > 200) return gone(400, "github login failed");

  const auth = { ...GH_HEADERS, Authorization: "Bearer " + access };
  let user;
  try {
    user = await (await doFetch(GH_API + "/user", { headers: auth })).json();
  } catch {
    return gone(400, "github login failed");
  }
  const login = typeof user?.login === "string" ? user.login.toLowerCase() : "";
  if (!GH_LOGIN.test(login)) return gone(400, "github login failed");
  const githubId = Number.isSafeInteger(user.id) && user.id > 0 ? user.id : null;
  let email = null;
  try {
    email = primaryEmail(await (await doFetch(GH_API + "/user/emails?per_page=100", { headers: auth })).json());
  } catch {}

  let counts = {};
  try { counts = (await refreshPrs?.(auth)) || {}; } catch {}

  const session = [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, "0")).join("");
  try {
    const account = await accounts.signIn({ login, githubId, email });
    const hash = await sessionKey(session);
    await accounts.openSession(hash, account.n);
    onCreated?.(hash);
  } catch {
    return gone(400, "could not open your account");
  }
  const prs = Math.min(9999, counts[login] | 0);
  return handoffPage({ mode: packed.mode, login, prs, session }, secure);
}
