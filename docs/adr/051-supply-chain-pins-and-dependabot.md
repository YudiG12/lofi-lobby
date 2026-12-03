# ADR 051: Pinned actions, Dependabot, and an audit of what ships

|              |                 |
| ------------ | --------------- |
| **Status**   | Proposed        |
| **Date**     | 2026-12-02      |
| **Deciders** | Yudi Ganeko     |

## Context

The code that builds and checks the game is code too (OWASP A06 *Vulnerable and Outdated Components*, A08 *Software and Data Integrity Failures*):

- **The workflows used actions by tag** (`actions/checkout@v7`). Whoever controls an action's repository can move a tag to other code, and the next run uses it. The PR banner check runs on `pull_request_target`, with the base repository's token.
- **`actions/checkout` keeps the job's token in `.git/config`** by default, where any later step can read it. No job here pushes.
- **Nothing told the project about a dependency's security fix**, and nothing in CI looked at known vulnerabilities.
- `npm audit` reports **3 high** today, one advisory: `ws` 8.21.0, *memory exhaustion via unbounded automatic pong responses* ([GHSA-37g9-w4hg-h9qr](https://github.com/advisories/GHSA-37g9-w4hg-h9qr)), through `wrangler` → `miniflare` → `ws`.

## Decision

- **Every action is pinned to a full commit**, with its version as a comment (`actions/checkout@3d3c42e… # v7.0.1`). `test/actions-pinned.test.js` fails if a workflow uses a tag or a short commit.
- **`persist-credentials: false`** on every checkout (also checked by the test).
- **Dependabot** (`.github/dependabot.yml`), weekly, for npm and for GitHub Actions: it opens a pull request when a dependency has a new version or a security fix, and keeps the pinned commits and their comments current. Updates are grouped, one pull request per ecosystem a week.
- **CI runs `npm audit --omit=dev --audit-level=high`**: a high or critical advisory in what reaches players (`three`, bundled by Vite) fails the build.

### Triage of the `ws` advisory: accepted, dev only

| Question | Answer |
| --- | --- |
| Does it reach players? | No. `ws` is a dependency of `miniflare`, which `wrangler dev` uses to run the Worker locally. The deployed Worker runs on Cloudflare's runtime and has no `ws`; the browser uses its own `WebSocket`. `npm audit --omit=dev` finds 0. |
| Who could exploit it? | Someone who can open a WebSocket to a developer's `wrangler dev`, which listens on `localhost`. |
| Is there a fix? | `ws` 8.23.0+, but the newest `miniflare` still pins 8.21.0 exactly. `npm audit fix --force` would go back to wrangler 3, a breaking change; an `overrides` entry would run `miniflare` with a `ws` it was not released with. |
| Decision | Accept for now. Dependabot raises the `wrangler` update that brings a fixed `ws`. Revisit if `wrangler dev` is ever exposed beyond `localhost`. |

## Alternatives considered

| Alternative | Why not |
| --- | --- |
| Keep tags, trust GitHub-owned actions | The pin costs nothing with Dependabot keeping it current, and the rule is simpler with no exceptions. |
| `npm audit` on everything in CI | Fails every build on the dev-only advisory above, which nobody here can fix; a check that always fails gets ignored. |
| Add CodeQL | The repository already runs GitHub's code scanning. |
| Renovate | Another app to install; Dependabot is built into GitHub. |

## Consequences

- A few Dependabot pull requests a month to look at; each runs CI like any other.
- To use a new action, look up its commit (`gh api repos/<owner>/<repo>/commits/<tag> --jq .sha`) and pin it, or the test fails.
- A high advisory in `three` blocks merges until it is updated, which is the point.
