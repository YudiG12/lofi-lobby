# Contributing

## Development

Node 20 or later.

```sh
npm ci
printf 'ADMIN_PASSWORD=%s\nALLOWED_ORIGINS=http://localhost:5173\n' "$(openssl rand -hex 8)" > .dev.vars
npm run dev:server    # Worker + Durable Object on :8787
npm run dev           # site on http://localhost:5173 (proxies /ws to :8787)
npm run build         # production build in dist/
```

To deploy your own: `npm run deploy-your-own` ([README](README.md#deploy-your-own)).

## How changes are made

Read the [vision](docs/VISION.md) before building anything a player sees or feels: it says what fits the game and what never enters it.

1. **One change per PR**, with the why in the description and **a banner**: one picture of the change as the first image of the description, dragged into the text box so GitHub uploads it. The game's newspaper prints it with your pull request, and the "PR banner" check fails without it. The title is the headline players read, so write it for them. Design decisions become an ADR in `docs/adr/`, linked in the `README.md` Architecture table in ascending ADR number order (before non-ADR references like `SECURITY.md`).
2. **Show it in the description.** The owner approves from the pull request page, without running the game locally, so the description has to show the change working: screenshots and/or a short video of everything a player sees or feels (before and after when something changed, each state of a new thing, phone and computer when the layout differs, two players for anything multiplayer). Drag the files into the description so GitHub uploads them. A pull request that can only be judged by running it waits much longer, or comes back asking for the pictures.
3. **Check it in the browser** (two players for anything multiplayer: a private window or a second browser, since one browser holds one character) before opening the PR. The game is for every computer and phone, so anything new in the scene should be light: `npm run dev` has a **render cost** view in the debug card (triangles on screen and in the shadows, the heaviest things in the scene); say in the description what your change adds there.
4. **Review** by a separate reviewer with a clean context (only the diff and the docs).
5. **Docs and diagrams** are merged only after the owner approves them.
6. **Game assets stay in the build**: keep the town model, textures and trainer sheets under `public/assets/`; review and credit any new third-party art before adding it ([ADR 005](docs/adr/005-version-and-deploy-game-assets.md)).
