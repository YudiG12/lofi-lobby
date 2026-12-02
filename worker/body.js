// Reading a request's body with a real limit. A size in the Content-Length header proves nothing: a
// body sent in chunks (or over HTTP/2 or 3) may have none, and `await req.text()` would then read
// whatever comes, all of it in the room's memory, before any check. This reads the stream itself and
// stops as soon as it is past `max` bytes, cancelling the rest.

export class TooLarge extends Error {}

/**
 * The body as text, never more than `max` bytes (UTF-8) read.
 * @param {Request} req
 * @param {number} max bytes
 * @returns {Promise<string>} "" when there is no body
 * @throws {TooLarge} past `max` (a declared Content-Length past it is refused without reading)
 */
export async function readBodyLimited(req, max) {
  const declared = req.headers.get("Content-Length");
  if (declared !== null && !(Number(declared) <= max)) throw new TooLarge();
  if (!req.body) return "";
  const reader = req.body.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > max) {
      await reader.cancel().catch(() => {});
      throw new TooLarge();
    }
    chunks.push(value);
  }
  const all = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) all.set(c, at), (at += c.byteLength);
  return new TextDecoder().decode(all);
}

/**
 * The body parsed as JSON within `max` bytes: { value } or { status } (413 too large, 400 not JSON).
 * @returns {Promise<{value?: any, status?: number}>}
 */
export async function readJsonLimited(req, max) {
  let text;
  try {
    text = await readBodyLimited(req, max);
  } catch (e) {
    if (e instanceof TooLarge) return { status: 413 };
    return { status: 400 };
  }
  try {
    return { value: JSON.parse(text) };
  } catch {
    return { status: 400 };
  }
}
