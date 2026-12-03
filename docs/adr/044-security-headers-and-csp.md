# ADR 044: Security headers and a Content-Security-Policy

|              |                 |
| ------------ | --------------- |
| **Status**   | Proposed        |
| **Date**     | 2026-12-02      |
| **Deciders** | Yudi Ganeko     |

## Context

No answer of the site carried a security header ([security hardening guide](../security-hardening.md), item 6). Any other site could show the game in an `<iframe>` and lay a trap over it (clickjacking: a hidden admin button under a visible one), and if a way to inject a script ever slipped in, nothing in the browser would stop it from loading code from anywhere or sending what it reads (a session, a wall key) to anywhere.

## Decision

- **The static site** gets its headers from `public/_headers`, which Cloudflare's static assets read (and `wrangler dev` too): on every page `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Strict-Transport-Security` (a year, subdomains), `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (no camera, microphone, location, payment, USB) and `Cross-Origin-Opener-Policy: same-origin`.
- **The policy lets in only what the game loads**, found by listing every outside address in the code and then loading the built game with the policy on and recording every violation:
  - scripts: the site's own bundle and YouTube's player API, **no inline or eval'd script**;
  - styles: the site's own, inline ones (the page and the code set styles) and Google Fonts; fonts from Google Fonts;
  - pictures: the site, `data:`/`blob:` (textures), GitHub avatars and the news banners: `github.com`, `*.githubusercontent.com` and GitHub's own upload bucket, named exactly (`github-production-user-asset-6210df.s3.amazonaws.com`, where `github.com/user-attachments` redirects), not all of `amazonaws.com`; YouTube's covers;
  - connections: the site only (its WebSocket and API); frames: YouTube's player only;
  - `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'none'`.
- **The stats page** still has its script inline and is being changed in another pull request, so it has its own policy (inline scripts allowed, still no framing or plugins); moving its script to a file and dropping `'unsafe-inline'` is left for after that.
- **The Worker's own answers** (`/api/*` and its refusals) get `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy` and `Cross-Origin-Resource-Policy: same-origin` from `worker/headers.js`; an answer's own header wins, and a WebSocket upgrade is left as it is.
- `upgrade-insecure-requests` is left out: it would also turn `ws:` into `wss:` and break `wrangler dev` on `http://localhost`; HSTS keeps production on HTTPS.

## Alternatives considered

| Alternative | Why not |
| --- | --- |
| The headers set in the Worker for every answer | The static site doesn't pass through the Worker (`run_worker_first` is only `/ws/*` and `/api/*`); `_headers` is the platform's way, and a test reads the same file. |
| A wildcard for GitHub's bucket (`*.amazonaws.com`) | Any bucket on AWS, anyone's; the exact host is all the banners need. |
| `Content-Security-Policy-Report-Only` first | Nowhere to send reports yet; the build was checked with the policy enforced and no violation left. |
| Nonces for inline styles | The game sets styles from its code all the time; `'unsafe-inline'` in `style-src` only lets in CSS, not script. |

## Consequences

- A new outside address the game loads (a font, an image host, a script) must be added to `public/_headers`, or the browser blocks it; the console says which directive.
- The game can't be shown inside another site's `<iframe>`.
