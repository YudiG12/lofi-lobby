# Security detections

The room writes a **security event** for each thing an attacker does or tries ([`worker/security-log.js`](../worker/security-log.js), [ADR 047](adr/047-security-event-logging.md)), beside the game's stats in Workers Analytics Engine (dataset `lofi_lobby`). No IP, name, password or message is in them: `blob2` is a short HMAC tag of the IP (the one the admin sees in the kick/ban menu) or, for a refusal before the room, the network's number (`as<n>`).

| Column | Meaning |
|---|---|
| `blob1` | `sec:<kind>` (below) |
| `blob2` | who: IP tag, or `as<number>` |
| `blob3` | country |
| `blob4` | detail: a message type, an action, a path |
| `double1` | players online |
| `double2` | a number for the kind (a lock's minutes, a mute's seconds) |

Kinds: `admin_ok`, `admin_fail`, `admin_lock`, `moderation`, `rate_limited`, `spam_strike`, `banned_refused`, `too_many_connections`, `origin_refused`, `webhook_bad_signature`.

The queries below run in the Analytics Engine SQL API (the same one `/api/stats` uses, with `CF_ACCOUNT_ID` and `CF_API_TOKEN`):

```sh
curl -s "https://api.cloudflare.com/client/v4/accounts/$CF_ACCOUNT_ID/analytics_engine/sql" \
  -H "Authorization: Bearer $CF_API_TOKEN" --data "SELECT ..."
```

`/api/stats` also answers the last day's events by kind (`security`), for the admin.

## 1. Admin password: brute force

**What it looks like:** many `admin_fail` from one tag; then `admin_lock`. Faster than about one try a second, the login answers `429` before checking the password: that shows as `rate_limited` with `blob4 = 'admin_login'`, and counts as tries too.

```sql
SELECT blob2 AS who, blob3 AS country, SUM(_sample_interval) AS fails
FROM lofi_lobby
WHERE blob1 = 'sec:admin_fail' AND timestamp > NOW() - INTERVAL '10' MINUTE
GROUP BY who, country HAVING fails >= 10 ORDER BY fails DESC
```

**Distributed (many networks, a few tries each, under the lock):** the same total from many tags.

```sql
SELECT COUNT(DISTINCT blob2) AS sources, SUM(_sample_interval) AS fails
FROM lofi_lobby
WHERE blob1 = 'sec:admin_fail' AND timestamp > NOW() - INTERVAL '1' HOUR
```

Alert when `sources >= 5` and `fails >= 50`: one IP's lock doesn't stop this. **Then:** see the runbook ([docs/security-runbook.md](security-runbook.md)), "the admin password may be known".

**An `admin_ok` nobody expected** (from a country or tag the admin never uses) is the strongest sign of all:

```sql
SELECT timestamp, blob2 AS who, blob3 AS country FROM lofi_lobby
WHERE blob1 = 'sec:admin_ok' AND timestamp > NOW() - INTERVAL '7' DAY ORDER BY timestamp DESC
```

## 2. Moderation: an audit trail

Every kick, ban and "to spawn", with the admin's tag (`blob2`) and the action (`blob4`): who did what, when.

```sql
SELECT timestamp, blob2 AS admin, blob4 AS action FROM lofi_lobby
WHERE blob1 = 'sec:moderation' AND timestamp > NOW() - INTERVAL '7' DAY ORDER BY timestamp DESC
```

A burst of bans in a few minutes is either a raid being handled or an admin session in the wrong hands; compare with `admin_ok`.

## 3. Spam and flooding

```sql
SELECT toStartOfInterval(timestamp, INTERVAL '5' MINUTE) AS t, blob1 AS kind, blob4 AS detail, SUM(_sample_interval) AS n
FROM lofi_lobby
WHERE blob1 IN ('sec:spam_strike', 'sec:rate_limited') AND timestamp > NOW() - INTERVAL '6' HOUR
GROUP BY t, kind, detail ORDER BY t DESC, n DESC
```

`rate_limited` with `detail = 'pos'` from many tags at once is a bot swarm moving characters; `chat` is a spam wave. Strikes that keep coming from one tag after 30-minute mutes: a candidate for a ban.

## 4. Ban evasion and connection floods

```sql
SELECT blob2 AS who, blob1 AS kind, SUM(_sample_interval) AS n
FROM lofi_lobby
WHERE blob1 IN ('sec:banned_refused', 'sec:too_many_connections') AND timestamp > NOW() - INTERVAL '1' HOUR
GROUP BY who, kind HAVING n >= 20 ORDER BY n DESC
```

A banned tag knocking again and again is a script, not a person; a new tag showing up right as an old one is banned, with the same country and network, is someone changing networks.

## 5. Someone else's page using the game (CSRF / WebSocket hijacking)

```sql
SELECT blob4 AS path, blob2 AS network, blob3 AS country, SUM(_sample_interval) AS n
FROM lofi_lobby
WHERE blob1 = 'sec:origin_refused' AND timestamp > NOW() - INTERVAL '1' DAY
GROUP BY path, network, country ORDER BY n DESC
```

A few are scanners. Many on `/ws/...` from a real country spread are a page somewhere trying to connect its visitors to the game: find it (the referrer of the traffic) and report it.

## 6. The webhook probed

```sql
SELECT timestamp, blob2 AS network, blob3 AS country FROM lofi_lobby
WHERE blob1 = 'sec:webhook_bad_signature' AND timestamp > NOW() - INTERVAL '7' DAY
```

GitHub always signs. Any row is someone else calling `/api/github`; if they come right after the secret was shared somewhere, rotate it (`npx wrangler secret put GITHUB_WEBHOOK_SECRET` and the same value in the repository's webhook settings).

## Limits

- Analytics Engine samples when traffic is very high: the counts are estimates (`SUM(_sample_interval)`), good for trends and thresholds, not for exact numbers.
- An IP tag is 4 hex characters: two IPs may share one. It correlates, it doesn't identify.
- Data is kept about 3 months.
