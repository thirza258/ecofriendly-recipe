# DinnerBits — Architecture

## Overview

```
┌──────────────────────── Browser — React 19 ────────────────────────┐
│  Screens: MainMenu · NewGame · Gameplay · Creative · Challenges     │
│  Four panes + dialogs + accessibility + responsive tabs            │
│                                                                    │
│  Zustand stores                                                     │
│   • gameStore: progress, real-time tick, actions, toasts             │
│   • settingsStore: volumes, speed, motion, scale, cloud toggle       │
│                                                                    │
│  Domain engine (pure TypeScript, no React/Zustand/Phaser imports)    │
│   flavors · ingredients · customers · orders/riddles                │
│   synergies · flavorEngine · economy · upgrades · achievements       │
│   events · simulation                                               │
│                                                                    │
│  Services: localStorage saves · optional cloud fetch · WebAudio     │
│            original “Cozy Ember” waltz + synthesized SFX            │
└────────────────────────────────────────────────────────────────────┘
              │ optional fire-and-forget /api/v1
              ▼
┌──────────────── Nginx :80 (host :7345) ────────────────────────────┐
│  serves the SPA and proxies /api/ → backend:8000                   │
└────────────────────────────────────────────────────────────────────┘
              │
┌──────────────── Django 6 + DRF ────────────────────────────────────┐
│  anonymous UUID player tokens · saves · verified orders · reports   │
│  catalog endpoints · progression · upgrades · achievements · stats  │
│  leaderboard · PostgreSQL                                          │
└────────────────────────────────────────────────────────────────────┘
```

## Frontend

### Domain layer — `src/game/domain`

The heart of the game. It has no dependency on the UI framework. All functions are deterministic where gameplay requires it.

- `types.ts` — domain contracts.
- `flavors.ts` — six dimensions, metadata, clamps, dominant flavor.
- `ingredients.ts` — 39 ingredients, category metadata, starting stock, helpers.
- `customers.ts` — 10 archetypes, dialogue/reaction pools, weighted customer selection.
- `orders.ts` — target generation and riddle generation from the same profile.
- `synergies.ts` — 20 pairing rules and conflict descriptions.
- `flavorEngine.ts` — dish calculation, target matching, evaluation, notebook hints.
- `economy.ts` — rewards, reputation, daily/lifetime stats, report construction.
- `upgrades.ts` — upgrade/employee catalogs and all derived effects.
- `achievements.ts` — 18 achievements with predicate checks.
- `events.ts` — daily event catalog and seeded selection, seasonal ingredients.
- `simulation.ts` — new game, customer spawning, next-day transition, freshness decay,
  seat/cap helpers, level unlocks, relationship updates.
- `rng.ts` — seeded PRNG and weighted selection helpers.
- `config.ts` — time scales, level/star thresholds, formatting, cooking duration.

**Rule:** flavor math, scoring, riddle generation, rewards, and simulation transitions must not import React or Zustand. This is what makes them unit-testable and stable.

### State — `src/game/stores`

`gameStore` is the single gameplay store. It owns:

- The serializable `GameProgress` object (day, time, coins, reputation, inventory,
  guests, slots, log, relationships, upgrades, employees, achievements, reports,
  event/seasonal state, pending report, save version).
- Ephemeral UI state (screen, pause, dialogs, toasts, last service result, modal depth).
- A `tick(deltaSeconds)` action called by a 250ms interval while Gameplay is mounted.
  The tick advances time, drains patience, progresses cooking, spawns customers,
  discards abandoned orders, auto-closes at 22:00, and autosaves on schedule.
- Player actions: take order, add/quantities/remove ingredient, cook, serve, discard,
  buy, upgrade, hire/train, close day, next day, select, save, load, navigate.
- Guarantees: no double-seating, no over-consuming stock (reservations are calculated
  across assembling pots), no double-serving (phase becomes ready → slot resets),
  no duplicate order IDs (one slot per visit), and local persistence at transitions.

`settingsStore` persists only player preferences with Zustand's persist middleware.

### Music & audio

`services/audio.ts` builds master/music/SFX gain buses. On the first gesture it loads
`public/audio/cozy-ember.mp3` — “Cozy Ember”, an original 62.6-second, 92 BPM, 3/4 waltz in
F major — through the music bus and loops it with a Web Audio buffer source. The track is
generated offline by `scripts/generate-cozy-song.mjs` (felt piano, celesta melody, upright
bass, brushed waltz accompaniment, pad, vinyl texture, and a folded stereo reverb tail) and
is royalty-free. If the asset cannot load/decode, the engine falls back to the original
generative ambient loop. All sound effects are synthesized live.

Key timings:
- 2 game minutes per real second at 1×; game speed multiplies the tick.
- Patience in game seconds (65–120 before furniture/event/upgrade modifiers).
- Cooking duration 7–20 seconds depending on ingredient count/quantity and stove level.
- Eating/leaving animations use game-minute deadlines.
- Autosave every 30 real seconds and on important transitions.
- The simulation pauses while any modal is open (tracked by `uiModalDepth`), when
  settings/help/load/credits/event intro/daily report are active, and when manually paused.

### UI components

- `components/layout/TopBar` — day/clock, weather/event, coins, stars, level XP,
  game speed, save status, pause, close day.
- `components/dining/DiningRoom` — wall/floor scene, responsive booths, guest cards,
  bubbles, patience, selected-guest riddle strip, arrival/eating/leaving states.
- `components/kitchen/CookingStation` — station cards, waiting-guest picker, drag/drop,
  quantity controls, live meters/target bands, cooking progress, serve/discard.
- `components/pantry` — searchable/sortable pantry, inspector, market.
- `components/info` — Flavor Guide, Reputation (upgrades/staff/achievements), Served Log.
- `components/ui` — Modal, toasts, flavor rows/pips/chips, grade stamps, serve result card.
- `sprites/sprites.tsx` — centralized pixel sprite definitions and SVG renderer.
- `screens` — MainMenu, NewGame, Gameplay, CreativeKitchen, ChallengeKitchen.

### Rendering choice

The game world is rendered with React DOM + CSS (hard-edged panels, pixel sprites,
CSS keyframes) rather than Phaser. Animations, timed state, sprite layering, and the
four-pane UI stay in one rendering model, which kept the interaction surface testable
and avoided a second scene/state bridge. The domain engine is deliberately independent
of this choice; a Phaser scene could be added for the dining room without rewriting game
logic. The project still meets the PRD's core identity: animated customers, live room,
four panes, deterministic flavor deduction, and a real cooking loop.

## Persistence

### Local

`services/saveService.ts`:

- `localStorage` keys: `dinnerbits.save.auto.v1`, `dinnerbits.save.backup.v1`.
- Envelope: `{ version, savedAt, game }`; the game also carries `version` and `lastSavedAt`.
- Every save copies the previous autosave to a backup before writing.
- On read, `repairGame()` tolerates missing fields, clamps values, deduplicates seats,
  limits log sizes, and rejects critically malformed data. Save versions newer than the
  code are rejected.
- Export/import JSON is available in Settings; the Load Game modal shows Autosave and Backup
  metadata and supports importing a file.

### Cloud (optional)

`services/cloud.ts` generates a persistent anonymous UUID in
`dinnerbits.player-token.v1` and sends it as `X-Player-Token`. It performs
fire-and-forget requests with a short timeout:

- Save backup after local saves.
- Server-verified completed orders after service.
- Daily reports at close.
- Leaderboard reads from the menu's Community Board.

The API is never required for gameplay. A failure is ignored silently; the game is fully
playable offline. The settings toggle `Cloud sync` disables all cloud calls.

## Backend

The Django project (`ecofriendly/`) contains a single app, `game`:

- `models.py` — Player, PlayerProfile, Restaurant, GameSave, Ingredient, FlavorProfile,
  Customer, CustomerPreference, Upgrade, PlayerUpgrade, Employee, Achievement,
  PlayerAchievement, IngredientStock, Order, OrderIngredient, DishResult, DailyReport.
- `catalogs.py` — shared game config, flavor metadata, synergies, and catalog JSON loader.
- `data/catalogs.json` — generated from the frontend's TypeScript catalog; the seed command
  loads it into PostgreSQL/SQLite.
- `flavor_engine.py` — server-side flavor recomputation for synced orders; ignores the
  client-submitted score.
- `permissions.py` — anonymous player token initializer and query scoping.
- `serializers.py` / `views.py` / `urls.py` — API surface.
- `management/commands/seed_game.py` — idempotent catalog seeding.
- `tests.py` — 27 tests covering auth, saves, orders, rewards, upgrades, reports,
  leaderboard, and flavor math.

API responsibilities are limited to account/save/progression/statistics. Gameplay stays
local: the API is never on the critical path of a tick, ingredient click, or serve action.

## Docker

- Frontend multi-stage build: Node 20 builds Vite; Nginx serves `dist/`.
- Backend: Python 3.12 + Gunicorn; entrypoint waits for PostgreSQL, migrates, seeds,
  collects static files, then starts Gunicorn.
- PostgreSQL 16 with a named volume.
- Compose exposes only **web:7345 → container:80**. Backend and database ports are internal.
- Nginx proxies `/api/`, `/admin/`, and `/static/` to the backend and serves the SPA
  with HTML5 history fallback.
- `scripts/generate-sitemap.mjs` writes `public/sitemap.xml` and `public/robots.txt`;
  `npm run build` always regenerates them from `SITE_URL` (default
  `https://dinnerbits.nevatal.id`). Docker passes `SITE_URL` as a build argument. The
  sitemap lists the canonical home URL plus the standalone privacy and terms pages; other
  screens are in-app states rather than crawlable routes.

## Testing strategy

- Vitest covers deterministic domain behavior (22+ tests including riddle consistency).
- Django TestCase covers API ownership/idempotency/transactions and flavor determinism.
- Playwright was used during development for visual and end-to-end checks: menu, new game,
  event modal, seating, taking orders, cooking, serving, logs, reputation, market, reports,
  settings, mobile pane tabs, cloud sync, and leaderboard through Docker.
- `npm run build` type-checks; `npm run lint` is warning-clean except one intentional
  Fast Refresh note in the centralized sprite module.