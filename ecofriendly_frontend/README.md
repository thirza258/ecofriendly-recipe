# DinnerBits — Frontend

React 19 + TypeScript + Vite game client.

```bash
npm install
npm run dev        # http://localhost:5173 (proxies /api to :8000)
npm run test:run   # Vitest domain tests
npm run build      # type-check + production build
npm run lint
```

Architecture and gameplay documentation live in the repository root:

- `../docs/GAME_ARCHITECTURE.md`
- `../docs/FLAVOR_SYSTEM.md`
- `../docs/GAME_DESIGN.md`
- `../docs/ASSET_GUIDELINES.md`

Production is served by Nginx from the multi-stage `Dockerfile`; the API is proxied under
`/api/`. The game is local-first and playable without the backend. `VITE_API_URL` can
override the default `/api/v1` API base at build time.

Source map:

- `src/game/domain` — pure deterministic engine (tests in `tests/`)
- `src/game/stores` — Zustand game/settings state + real-time tick
- `src/game/components` — four panes and dialogs
- `src/game/screens` — menu, new game, gameplay, creative, challenges
- `src/game/sprites` — procedural pixel-art registry
- `src/game/services` — local saves, optional cloud sync, WebAudio
- `src/index.css` — theme, pixel panel/button/meter primitives, keyframes