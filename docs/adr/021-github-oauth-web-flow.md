# ADR 021: GitHub web login beside the device flow

| | |
|---|---|
| **Status** | Proposed |
| **Date** | 2026-11-30 |
| **Deciders** | Proposed with issue #121. Not accepted yet. |

## Context

An account is a GitHub login ([ADR 014](014-accounts-friends-and-private-chat.md), [ADR 015](015-accounts-in-d1.md)). The only way in was the device flow: the game shows a code, the player types it at github.com/login/device. That needs no client secret, so a deploy of your own keeps working with only `GITHUB_CLIENT_ID`. On a site that is already open in the browser it is a poor way in. Copying a code breaks the flow, especially on a phone, and the device screen is the one people have learned to distrust.

A full-page redirect from inside the room is also a poor fit. Leaving the tab fires `pagehide`, which sends `/api/leave` and drops the character ([ADR 006](006-reliable-disconnect-and-stale-socket-cleanup.md)).

## Decision

- **The web application flow is on only when `GITHUB_CLIENT_SECRET` is set** (a Worker secret, or `.dev.vars` locally), together with `GITHUB_CLIENT_ID` and D1. Otherwise nothing changes: `/github` is still the device flow.
- **Same account, same scope.** The flow asks for `user:email`, reads the verified primary e-mail into D1, and keys the account by GitHub's numeric user id. The e-mail still never reaches a browser. A GitHub App with no repository permissions and an OAuth App are the same routes.
- **The start screen redirects. A login from inside the room opens a popup.** The popup hands the game's own session back with `postMessage` on the same origin and closes. If the browser blocks the popup, that login redirects too. The session is never put in the query string.
- **The callback is `GET /api/auth/callback`.** `state` and the PKCE verifier travel in a short `HttpOnly; SameSite=Lax` cookie, signed with the client secret, not in the browser's storage. GitHub's access token is used once (who this is, their e-mail, the repository's merged pull requests) and thrown away. The browser keeps the same kind of session the device flow already gives it.
- **Where GitHub sends the browser** is the request's own origin, or a `Referer` origin listed in `ALLOWED_ORIGINS` (local Vite on port 5173), or `GITHUB_CALLBACK_URL` when a deploy has to name one. Local dev already sets `ALLOWED_ORIGINS=http://localhost:5173`.

## Consequences

- A deploy that wants the one-click login creates a GitHub App or OAuth App, puts the callback URL on it, and sets `GITHUB_CLIENT_SECRET`. One that does not is unchanged.
- The room rate-limits `/api/auth/*` with the same `github` bucket as `/github`.
- The popup must stay on the game's origin. That is why the callback is a route of this site, not a page on another host.
