# DinnerBits — Architecture

## Overview

```
┌──────────────────────── Browser — React 19 ────────────────────────┐
│  Screens: MainMenu · NewGame · Gameplay · Creative · Challenges     │
│           CustomGames · Scenarios · ConfigurationStudio            │
│  Four panes + dialogs + accessibility + responsive tabs            │
│                                                                    │
│  Zustand stores                                                     │
│   • gameStore: progress, active rules, real-time tick, actions      │
│   • configStore · scenarioStore · packageStore · experimentStore    │
│   • settingsStore: volumes, speed, motion, scale, cloud toggle       │
│                                                                    │
│  Domain engine (pure TypeScript, no React/Zustand/Phaser imports)    │
│   flavors · ingredients · customers · orders/riddles                │
│   synergies · flavorEngine · economy · upgrades · achievements       │
│   events · simulation · service (every action as a pure function)   │
│   configuration: settings, content schema, rules, validation        │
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
│  UUID tokens · usernames · saves · verified orders · reports       │
│  catalog endpoints · progression · upgrades · achievements · stats  │
│  leaderboard · PostgreSQL                                          │
└────────────────────────────────────────────────────────────────────┘
```

## Frontend

### Domain layer — `src/game/domain`

The heart of the game. It has no dependency on the UI framework. All functions are deterministic where gameplay requires it.

- `types.ts` — domain contracts.
- `content/` — the official catalogs as plain data: ingredients, customers, synergies, events,
  upgrades, achievements, weather, seasons, traits, and skill paths.
- `configuration/` — settings, content schema, rule engine, presets, validation, comparison, and
  file formats. See [CONFIGURATION_GUIDE.md](CONFIGURATION_GUIDE.md).
- `flavors.ts` — six dimensions, metadata, clamps, dominant flavor.
- `ingredients.ts` — category metadata, freshness, storage, helpers.
- `customers.ts` — traits, weighted customer selection, dialogue lookups.
- `orders.ts` — target generation and riddle generation from the same profile.
- `synergies.ts` — pairing lookups and conflict descriptions.
- `flavorEngine.ts` — dish calculation, target matching, evaluation, notebook hints.
- `economy.ts` — rewards, reputation, daily/lifetime stats, report construction.
- `upgrades.ts` — upgrade/employee catalogs and all derived effects.
- `achievements.ts` — 18 achievements with predicate checks.
- `events.ts` — daily event catalog and seeded selection, seasonal ingredients.
- `simulation.ts` — new game, customer spawning, next-day transition, freshness decay,
  seat/cap helpers, level unlocks, relationship updates.
- `service.ts` — everything the player or the clock can do to a running restaurant, as functions
  that return the next state and a list of notices.
- `world.ts`, `market.ts`, `bookkeeping.ts`, `goals.ts` — events, weather and seasons; prices and
  storage; running costs and reports; scenario goals.
- `runs.ts`, `progressReader.ts`, `rulesUpdate.ts` — custom games: start, load, adopt new rules.
- `stories.ts` — star guests: when one comes, what they ask for, and what a dish earns. The guests
  and scenes are in `content/storyData.ts`. What they say is in `content/storyTexts.ts`, which only
  the scene itself loads.
- `challenges.ts` — the daily puzzle and the four curated challenges.
- `scenarios.ts`, `scenarioTemplates.ts`, `packages.ts` — scenario and content package files.
- `preview.ts`, `autopilot.ts`, `laboratory.ts`, `recommend.ts` — the Studio preview, the automatic
  cook, the laboratory, and dish suggestions. All of them use the real engine.
- `rng.ts` — seeded PRNG and weighted selection helpers.
- `config.ts` — time scales, level/star thresholds, formatting, cooking duration.

**Rule:** flavor math, scoring, riddle generation, rewards, and simulation transitions must not import React or Zustand. This is what makes them unit-testable and stable.

**Rules are an argument.** Engine functions receive a compiled `Ruleset`. The official game passes `OFFICIAL_RULES`; a custom game passes the rules it was started with. No engine function reads an official constant directly when a rule for it exists.

### State — `src/game/stores`

`gameStore` is the single gameplay store. It owns:

- The serializable `GameProgress` object (day, time, coins, reputation, inventory,
  guests, slots, log, relationships, upgrades, employees, achievements, reports,
  event/seasonal state, pending report, save version).
- For custom games, `run` (name, slot, rule snapshot, goals) and the compiled `rules`. They are
  always replaced together with `progress`, in one step.
- Ephemeral UI state (screen, pause, dialogs, toasts, last service result, modal depth).
- A `tick(deltaSeconds)` action called by a 250ms interval while Gameplay is mounted.
  The tick advances time, drains patience, progresses cooking, spawns customers,
  discards abandoned orders, auto-closes at 22:00, and autosaves on schedule.
- Player actions: take order, add/quantities/remove ingredient, cook, serve, discard,
  buy, upgrade, hire/train, close day, next day, select, save, load, navigate.
- Guarantees: no double-seating, no over-consuming stock (reservations are calculated
  across assembling pots), no double-serving (phase becomes ready → slot resets),
  no duplicate order IDs (one slot per visit), and local persistence at transitions.

The rules themselves are in `domain/service.ts`. The store calls it, shows the returned notices
as toasts and sounds, saves, and syncs.

`settingsStore` persists only player preferences with Zustand's persist middleware.
`configStore`, `scenarioStore`, `packageStore`, and `experimentStore` belong to the Studio, the
Scenario Creator, content packages, and the laboratory.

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
- `components/story` — the full-screen scene of a star guest. `progress.stories.open` decides
  whether it is shown, so a scene survives a reload. The clock stands still meanwhile. No other
  guest may use it.
- `components/run` — panels that only custom games show: goals, finances, regular guests, skills,
  the start dialog, and the rules of a game.
- `components/configuration`, `components/scenario-editor`, `components/flavor-laboratory` — the
  Studio, the Scenario Creator, and the laboratory. Their forms are built from the settings and
  content tables.
- `components/ui` — Modal, toasts, flavor rows/pips/chips, grade stamps, serve result card.
- `components/ui/onDemand` — the parts above are not in the first download, so the menu and Story
  Mode start without them. Each part loads when it is first opened. The rest follows in the
  background shortly after the start, so a connection lost later takes nothing away. A part that
  cannot be loaded says so and offers another try.
- `sprites/sprites.tsx` — centralized pixel sprite definitions and SVG renderer. The kitchen draws
  itself again with every tick of the clock. `sprites/Pixels.tsx` is skipped then as long as a
  drawing stays the same, so hundreds of icons cost next to nothing.
- `i18n` — English is the key of every text. `locales/` holds what the first screens need in all
  languages. `extended/` holds the rest, one file per language: editors, custom games, star guests,
  and newer ingredients and guests. The file of the chosen language is requested at the start.
- `screens` — MainMenu, NewGame, Gameplay, CreativeKitchen, ChallengeKitchen, CustomGames,
  ScenarioCreator, ConfigurationStudio.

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

Custom games, profiles, scenarios, packages, and experiments have their own services and their own
keys, listed in [CONFIGURATION_GUIDE.md](CONFIGURATION_GUIDE.md#storage). A custom game carries
`progress.ext`; `saveService` and `cloud` refuse any game that has it, so it can never replace the
Story save or reach the leaderboard.

Browsers give a site about five million characters, so storage is shared with care:

- `localRecords.writeText` keeps 640,000 characters free for the two Story records. Custom content
  that would use them is refused with a message, and the previous record stays.
- When a record does not fit, `writeText` first gives up earlier versions of profiles, one at a time
  from the profile that has the most of them. If that does not help, it puts them all back.
- `runSaveService` stores the log of served dishes as rows without field names, which halves a long
  game. If there is still no room, it gives up the slot's backup for the running save.
- It remembers when the record it last read or wrote was saved. A record with another time comes
  from a second tab and is not overwritten.
- `gameStore.quitToMenu` keeps a custom game open when it cannot be saved, and `UnsavedGameDialog`
  offers to export it.

When a running game adopts new rules, `withRetiredContent` keeps what the game still mentions,
switched off. Learned skills that a path no longer has are kept in a switched-off copy of that path.
The `ById` lookups of a `Ruleset` include switched-off entries, the lists do not.
Editors keep numbers that are out of range so they can be fixed; previews and the laboratory
calculate with `withinRanges(snapshot)`.

Reports and ledger days are only kept for a limited time. `ext.totals` adds up what goals need from
all days of a custom game. Older saves without it get the sum of the reports they still have.

### Cloud (optional)

`services/identity.ts` generates a persistent UUID in `dinnerbits.player-token.v1`, and
`services/cloud.ts` sends it as `X-Player-Token`. It performs fire-and-forget requests with a
short timeout:

- Save backup after local saves.
- Server-verified completed orders after service.
- Daily reports at close.
- Leaderboard reads from the menu's Community Board.

The API is never required for gameplay. A failure is ignored silently; the game is fully
playable offline. The settings toggle `Cloud sync` disables all cloud calls.

### Accounts (optional)

A username leads to the same player token on every device. There is no password, so whoever knows
the name can open the account. Only the Story restaurant belongs to an account. Custom games,
profiles, and settings stay in the browser.

- `services/identity.ts` is the only place that writes the token, the account, and the restaurant
  that a guest had here before somebody signed in. Each change is written completely or not at all.
  Signing out brings the guest's restaurant back.
- `dinnerbits.account.v1` holds the username, a random ID of this device, and what was last shared
  with the account: the checksum of the save and how far it was. It also remembers whether the guest
  had cloud sync switched off. Signing in switches it on, and signing out switches it off again.
- `stores/accountStore.ts` compares both sides when the menu opens, when the tab becomes visible,
  and after a conflict. If the account only went on with the same restaurant, the menu continues
  with that save. In every other case `SaveChoiceModal` asks which one to keep, and the other one
  becomes the `backup` slot of the account.
- An upload names the save it replaces. If another device has saved since, the server answers with
  a conflict, and uploads pause until the player has decided.
- `gameStore.owner` remembers whose restaurant is running. If another tab signs in or out, that
  restaurant is not saved over the one of the new player.
- `readStoryProgress` checks saves from an account as strictly as imported files.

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
- `permissions.py` — player token initializer and query scoping.
- `serializers.py` / `views.py` / `urls.py` — API surface.
- `management/commands/seed_game.py` — idempotent catalog seeding.
- `tests.py` — covers auth, accounts, saves, orders, rewards, upgrades, reports,
  leaderboard, and flavor math.

API responsibilities are limited to account/save/progression/statistics. Gameplay stays
local: the API is never on the critical path of a tick, ingredient click, or serve action.

## Docker

- Frontend multi-stage build: Node 20 builds Vite; Nginx serves `dist/`.
- Backend: Python 3.12 + Gunicorn; entrypoint waits for PostgreSQL, migrates, seeds,
  collects static files, then starts Gunicorn.
- PostgreSQL 16 with a named volume.
- Compose exposes only **web:7345 → container:80**, and only to the machine itself. Backend and
  database ports are internal.
- Nginx proxies `/api/`, `/admin/`, and `/static/` to the backend and serves the SPA
  with HTML5 history fallback.
- `scripts/generate-sitemap.mjs` writes `public/sitemap.xml` and `public/robots.txt`;
  `npm run build` always regenerates them from `SITE_URL` (default
  `https://dinnerbits.nevatal.id`). Docker passes `SITE_URL` as a build argument. The
  sitemap lists the canonical home URL plus the standalone privacy and terms pages; other
  screens are in-app states rather than crawlable routes.

## Testing strategy

- Vitest covers the engine, configuration, custom games, scenarios, packages, the laboratory, and
  the examples in these guides.
- `tests/golden.test.ts` replays complete official games and compares every step with a recorded
  fixture, so a change to Story Mode cannot go unnoticed. It leaves out what was added later: newer
  ingredients, guests, pairings, and star guests.
- `tests/catalog.test.ts` and `tests/stories.test.ts` prove that every guest, challenge, and scene
  can be satisfied with the ingredients available at that point.
- `tests/knobs/` moves every setting and every content field on its own and requires a visible
  effect in the engine.
- `tests/randomRules.test.ts` plays random valid rules, saves and loads in the middle of the day,
  and requires the same game afterwards.
- `tests/performance.test.ts` sets time limits for large catalogs and complex rules.
- `tests/account.test.ts` and `e2e/account.e2e.ts` play on several devices against a stand-in for
  the server (`tests/support/fakeCloud.ts`), with lost answers, conflicts, and damaged saves.
- Playwright (`npm run test:e2e`) drives the production build: Studio, content, scenarios, saves,
  accounts, laboratory, packages, star guests, challenges, languages, playing without a connection,
  and phone layouts.
- Django TestCase covers API ownership/idempotency/transactions and flavor determinism.
- `npm run build` type-checks; `npm run lint` reports nothing.