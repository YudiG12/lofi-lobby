// Pulls a YouTube video id out of whatever a player pastes. Pure and dependency-free so both the
// client (instant feedback before the round trip) and a test can use it; the server (worker/song-queue.js)
// does its own parsing and is the one that actually decides whether a link is accepted.
const ID_RE = /^[\w-]{11}$/;

/** @returns {boolean} whether this is a well-formed YouTube video id (the room validates it too; the
 *  radio uses this before handing anything to the IFrame player, whatever gave it the id). */
export function isYoutubeVideoId(id) {
  return typeof id === "string" && ID_RE.test(id);
}

/** @returns {string|null} the 11-character YouTube video id, or null if the text isn't a YouTube video link. */
export function parseYoutubeId(text) {
  if (typeof text !== "string") return null;
  const trimmed = text.trim();
  if (!trimmed) return null;
  if (ID_RE.test(trimmed)) return trimmed; // the bare id, pasted on its own
  // a link copied from the address bar often drops the scheme ("youtube.com/watch?v=…")
  let url;
  try {
    url = new URL(trimmed);
  } catch {
    try {
      url = new URL(`https://${trimmed}`);
    } catch {
      return null;
    }
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (url.username || url.password) return null; // "https://evil.com@youtube.com/…" is evil.com, not youtube
  const host = url.hostname.toLowerCase().replace(/^www\.|^m\./, "");
  // only the first path segment: a trailing slash ("/ID/") is not part of the id
  const first = (path) => path.split("/").filter(Boolean)[0] || null;
  let id = null;
  if (host === "youtu.be") id = first(url.pathname);
  else if (host === "youtube.com" || host === "music.youtube.com") {
    if (url.pathname === "/watch") id = url.searchParams.get("v");
    else {
      const m = url.pathname.match(/^\/(shorts|embed|live)\/(.+)$/);
      if (m) id = first(`/${m[2]}`);
    }
  }
  return id && ID_RE.test(id) ? id : null;
}
