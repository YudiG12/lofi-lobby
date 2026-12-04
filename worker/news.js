// The paper at the newsstand: what is new in the game (the repository's merged pull requests, read from
// GitHub with the contributor counts) and who contributed the most. Pure helpers here; the room keeps
// the lists in its storage and serves them at GET /api/news (worker/index.js). ADR 022.

export const NEWS_PRS = 40; // merged pull requests kept, newest first
export const NEWS_FORMAT = 5; // what a stored list holds (2: banners, 3: the ranking, 4: the open ones, 5: sections); an older one is read again
export const NEWS_FRESH_MS = 10 * 60_000; // the list is read from GitHub again after this long, when someone opens it

const LOGIN = /^[A-Za-z0-9-]{1,39}$/;
// control characters and the invisible ones that could hide or reorder text
const HIDDEN = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g;

/** A line of text from outside: no control or invisible characters, spaces folded, at most `max` long. */
export const cleanLine = (s, max) => (typeof s === "string" ? s.replace(HIDDEN, " ").replace(/\s+/g, " ").trim().slice(0, max) : "");

const SECTIONS = { feat: "new", fix: "repairs", perf: "faster" };
const BACKSTAGE = ["ci", "docs", "chore", "refactor", "test", "tests", "sec", "security", "build", "style"];

/** The paper's section from a title's prefix ("feat(ui): " -> "new"); "" without a known one. */
export function prSection(raw) {
  const m = cleanLine(raw, 160).match(/^([a-z]+)(\([^)]{0,40}\))?!?:/i);
  const kind = m ? m[1].toLowerCase() : "";
  return SECTIONS[kind] || (BACKSTAGE.includes(kind) ? "behind the scenes" : "");
}

/**
 * A pull request's title as players read it: without the conventional-commit prefix ("feat(ui): ").
 * @param {string} raw
 */
export function prTitle(raw) {
  const t = cleanLine(raw, 160).replace(/^[a-z]+(\([^)]{0,40}\))?!?:\s*/i, "");
  return t ? t[0].toUpperCase() + t.slice(1) : "";
}

// an image uploaded to GitHub in a pull request's description (dragged into the text box): the only
// hosts a banner may come from, so the paper never loads a picture from anywhere else
const UPLOAD = /https:\/\/(?:github\.com\/user-attachments\/assets\/[0-9a-f-]{36}|user-images\.githubusercontent\.com\/\d+\/[\w.-]{1,120}|github\.com\/[\w.-]{1,100}\/[\w.-]{1,100}\/assets\/\d+\/[0-9a-f-]{36})(?=["')\s>]|$)/;

/**
 * The banner of a pull request: the first image in its description, if it was uploaded to GitHub.
 * @param {unknown} body the description (Markdown) @returns {string} its address, or ""
 */
export function prBanner(body) {
  if (typeof body !== "string") return "";
  // the first image, in Markdown or as an <img> tag, whichever comes first
  const first = body.slice(0, 20000).match(/!\[[^\]]*\]\(\s*([^)\s]+)|<img\b[^>]*?\bsrc\s*=\s*["']([^"']+)/i);
  const url = first ? first[1] || first[2] : "";
  return UPLOAD.test(url) && url.match(UPLOAD)[0] === url ? url : "";
}

/**
 * A pull request that only brings others in together, from a branch "integration/…" of the repository itself:
 * the ones inside it are on the paper and in the counts with their own authors, so it is left out of both.
 * A fork's branch is never one, whatever its name.
 * @param {any} pr an item of GitHub's list
 */
export function isBundle(pr) {
  const from = pr?.head?.repo?.full_name;
  return typeof from === "string" && from === pr?.base?.repo?.full_name && typeof pr.head.ref === "string" && pr.head.ref.startsWith("integration/");
}

/**
 * The merged pull requests of a page (or pages) of GitHub's list, newest first.
 * @param {any[]} pulls GET /repos/{repo}/pulls?state=closed items
 * @returns {{n: number, title: string, login: string, at: number, banner?: string, section?: string}[]}
 */
export function mergedPulls(pulls) {
  const out = [];
  for (const pr of Array.isArray(pulls) ? pulls : []) {
    const at = Date.parse(pr?.merged_at || "");
    const login = typeof pr?.user?.login === "string" ? pr.user.login : "";
    const n = pr?.number;
    if (!Number.isFinite(at) || !LOGIN.test(login) || !Number.isSafeInteger(n) || n < 1 || isBundle(pr)) continue;
    const title = prTitle(pr.title);
    const banner = prBanner(pr.body);
    const section = prSection(pr.title);
    if (title) out.push({ n, title, login, at, ...(banner && { banner }), ...(section && { section }) });
  }
  return out.sort((a, b) => b.at - a.at || b.n - a.n).slice(0, NEWS_PRS);
}

export const OPEN_MAX = 300;
export const HOT_SHOWN = 5; // "HOT NEWS": the pull requests opened last,
export const HOT_MS = 4 * 3600_000; // while younger than this

/**
 * The open pull requests for the "coming soon" page, without drafts and bundles, newest first.
 * @param {any[]} pulls GET /repos/{repo}/pulls?state=open items
 * @returns {{n: number, title: string, login: string, at: number, banner?: string, section?: string}[]}
 */
export function openPulls(pulls) {
  const out = [];
  for (const pr of Array.isArray(pulls) ? pulls : []) {
    const at = Date.parse(pr?.created_at || "");
    const login = typeof pr?.user?.login === "string" ? pr.user.login : "";
    const n = pr?.number;
    if (pr?.state !== "open" || pr.draft === true || !Number.isFinite(at) || !LOGIN.test(login) || !Number.isSafeInteger(n) || n < 1 || isBundle(pr)) continue;
    const title = prTitle(pr.title);
    const banner = prBanner(pr.body);
    const section = prSection(pr.title);
    if (title) out.push({ n, title, login, at, ...(banner && { banner }), ...(section && { section }) });
  }
  return out.sort((a, b) => b.at - a.at || b.n - a.n).slice(0, OPEN_MAX);
}

/**
 * Most stamped first, the newest first on a tie; each with its `stamps` and `hot`.
 * @param {{n: number, at: number}[]} open from openPulls @param {Map<number, number>} stamps pull request -> stamps
 */
export function rankOpen(open, stamps, now = Date.now()) {
  const newest = new Set([...open].sort((a, b) => b.at - a.at || b.n - a.n).slice(0, HOT_SHOWN).filter((p) => now - p.at < HOT_MS).map((p) => p.n));
  return open
    .map((p) => ({ ...p, stamps: Math.max(0, stamps.get(p.n) | 0), ...(newest.has(p.n) && { hot: true }) }))
    .sort((a, b) => b.stamps - a.stamps || b.at - a.at || b.n - a.n);
}

export const TOP_CONTRIBUTORS = 20; // contributors on the paper's ranking
export const TOP_LIST = 30; // pull requests listed under each (the count is always the whole number)

/**
 * The ranking: who had the most pull requests merged, each with the newest of them.
 * @param {any[]} pulls GET /repos/{repo}/pulls?state=closed items
 * @returns {{login: string, prs: number, list: {n: number, title: string}[]}[]} most first; ties to who merged last
 */
export function topContributors(pulls) {
  const by = new Map();
  for (const pr of Array.isArray(pulls) ? pulls : []) {
    const at = Date.parse(pr?.merged_at || "");
    const login = typeof pr?.user?.login === "string" ? pr.user.login : "";
    const n = pr?.number;
    if (!Number.isFinite(at) || !LOGIN.test(login) || !Number.isSafeInteger(n) || n < 1 || isBundle(pr)) continue;
    const key = login.toLowerCase();
    if (!by.has(key)) by.set(key, { login, prs: 0, last: 0, all: [] });
    const c = by.get(key);
    c.prs++;
    c.last = Math.max(c.last, at);
    c.all.push({ n, title: prTitle(pr.title) || `#${n}`, at });
  }
  return [...by.values()]
    .sort((a, b) => b.prs - a.prs || b.last - a.last)
    .slice(0, TOP_CONTRIBUTORS)
    .map((c) => ({ login: c.login, prs: c.prs, list: c.all.sort((a, b) => b.at - a.at).slice(0, TOP_LIST).map(({ n, title }) => ({ n, title })) }));
}

/**
 * GitHub's webhook signature (X-Hub-Signature-256: "sha256=<hex>") checked against the shared secret.
 * @param {string} secret @param {string} body the raw request body @param {string | null} header
 */
export async function webhookSigned(secret, body, header) {
  if (!secret || typeof header !== "string" || !/^sha256=[0-9a-f]{64}$/.test(header)) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  const sig = new Uint8Array(header.slice(7).match(/../g).map((h) => parseInt(h, 16)));
  return crypto.subtle.verify("HMAC", key, sig, new TextEncoder().encode(body)); // constant time
}
