// Headers on every answer of the Worker itself (the API, refusals): the static site gets the same ones,
// and its Content-Security-Policy, from public/_headers. JSON and text answers are never to be read as
// anything else, framed, or leak where they were asked from. A WebSocket upgrade is left as it is.
export const SECURE_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Cross-Origin-Resource-Policy": "same-origin",
};
export function secureHeaders(res) {
  if (res.status === 101 || res.webSocket) return res;
  const out = new Response(res.body, res); // a fetched answer's headers can't be changed in place
  for (const [k, v] of Object.entries(SECURE_HEADERS)) if (!out.headers.has(k)) out.headers.set(k, v);
  return out;
}
