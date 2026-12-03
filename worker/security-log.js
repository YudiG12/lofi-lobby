// Security events, kept beside the game's stats (Workers Analytics Engine, the "lofi_lobby" dataset), so
// that an attack leaves a trace and can be found (docs/security-detections.md). Never an IP, a name, a
// password, a token or a message: who is a short HMAC tag of the IP (Room.tagOf, keyed with a secret
// the room keeps, the same the admin sees), or for refusals before the room the network's number (ASN).
//
//   index1  "sec"
//   blob1   "sec:<kind>"            one of SECURITY_EVENTS
//   blob2   who                     IP tag (4 hex) or "as<number>"
//   blob3   country                 Cloudflare's, two letters
//   blob4   detail                  short and fixed: a message type, an action, a path
//   double1 players online
//   double2 a number for the kind   (a lock's minutes, a mute's seconds, a strike's step)

export const SECURITY_EVENTS = [
  "admin_ok", // the admin password was right (an audit trail of who became admin)
  "admin_fail", // a wrong admin password
  "admin_lock", // too many wrong ones: that IP is locked out
  "moderation", // the admin kicked, banned or sent someone to the spawn (detail: the action)
  "rate_limited", // a connection went past a rate limit (detail: the message type), once a minute per type
  "spam_strike", // a chat spam strike (double2: the mute's seconds)
  "banned_refused", // a banned IP tried to connect
  "too_many_connections", // more tabs from one IP than allowed
  "origin_refused", // a WebSocket or a write from another site (detail: the path)
  "webhook_bad_signature", // a call to GitHub's webhook address that GitHub didn't sign
];

const clip = (s, n) => String(s ?? "").replace(/[^\w:./-]/g, "").slice(0, n);

/**
 * Writes one security event. Never throws: the game goes on if the stats don't.
 * @param {{writeDataPoint?: Function}|undefined} stats the Analytics Engine binding (env.STATS)
 * @param {string} kind one of SECURITY_EVENTS
 * @param {{who?: string, country?: string, detail?: string, online?: number, value?: number}} e
 * @returns {object|null} the data point written (for the tests), or null
 */
export function securityEvent(stats, kind, e = {}) {
  if (!SECURITY_EVENTS.includes(kind)) return null;
  const point = {
    indexes: ["sec"],
    blobs: ["sec:" + kind, clip(e.who, 12), clip(e.country, 2), clip(e.detail, 40)],
    doubles: [Number(e.online) || 0, Number(e.value) || 0],
  };
  try {
    stats?.writeDataPoint(point);
  } catch {}
  return point;
}

/** "as<number>" for a request refused before the room knows its IP tag (Cloudflare's req.cf.asn) */
export const asnOf = (req) => (Number.isSafeInteger(req?.cf?.asn) ? "as" + req.cf.asn : "");
