# DinnerBits

**A cozy pixel-art restaurant game about reading cravings, balancing six flavors, and turning a tiny kitchen into a neighborhood favorite.**

DinnerBits is a complete transformation of the original Eco-Friendly Recipe app. The recipe search, recommendation API, and LangChain pieces are gone; in their place is a local-first browser game with a deterministic flavor engine, a living dining room, asynchronous cooking, progression, employees, events, and an optional Django persistence/leaderboard API.

> The directories keep their original `ecofriendly_*` names for deployment compatibility. Every user-facing surface, API title, package, and document is DinnerBits.

---

## Play it

### Docker (recommended)

The full stack — Nginx, the built React game, Django REST API, and PostgreSQL — runs with one command on **port 7345** (deliberately not 80/8080). Only the machine itself can open it. For the public, put a tunnel or an HTTPS proxy on the same machine in front of it.

```bash
cp .env.example .env       # change the two values
docker compose up --build -d
```

Open **http://localhost:7345**.

- The game is served by Nginx.
- `/api/` is proxied internally to Django; the API port is never published.
- `/sitemap.xml` and `/robots.txt` are generated at build time. Set `SITE_URL` in `.env` to your public URL before building; it defaults to `https://dinnerbits.nevatal.id`.
- API docs: **http://localhost:7345/api/docs/**
- PostgreSQL data lives in the `dinnerbits_pgdata` volume.
- Stop with `docker compose down` (add `-v` to also delete the database).

### Local development

Requirements: Node 20+, Python 3.12+ (or Docker), and optionally `uv` for Python packages.

```bash
# Frontend
cd ecofriendly_frontend
npm install
npm run dev            # http://localhost:5173

# Backend (separate terminal)
cd ecofriendly-backend
python -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt
python manage.py migrate
python manage.py seed_game
python manage.py runserver 8000
```

Vite proxies `/api` to `127.0.0.1:8000`, so cloud save sync and the Community Board light up automatically. The game itself needs neither the backend nor the network: cloud sync is optional and failures are silent.

---

## What is in the game

### Four-pane interface

| Pane | What you do |
| --- | --- |
| **Dining Room** | Watch guests walk in, read flavor riddles, track patience, and start orders. |
| **Cooking Station** | Assemble dishes, adjust quantities, watch live flavor meters, cook asynchronously, and serve. |
| **Pantry** | Search/filter/sort 90 ingredients, inspect flavor profiles, drag to a pot, and buy stock at the market. |
| **Information** | Flavor Guide, reputation/upgrades/staff/achievements, and the complete Served Log. |

### The loop

1. A guest sits down and describes a **craving**, never a recipe.
2. You open a cooking station for them and choose ingredients.
3. Six flavor meters update live; target bands show the customer's internal profile.
4. Pairings add bonuses. Overloaded salt/heat/acid, too many ingredients, and heavy intensity create conflicts.
5. Start cooking, serve before patience runs out, and receive a score, payment, reputation, and a personality-specific reaction.
6. Close the day for a report, pay salaries, decay freshness, unlock ingredients, and open again tomorrow.

### Content systems

- **90 ingredients** across ten categories, with primary/secondary flavors, intensity, cost, rarity, freshness, unlocks, and sustainability tags.
- **36 named guests** with different patience, favorite/disliked flavors, difficulty, tips, dialogue, reactions, and return relationships.
- **Deterministic flavor engine** with quantity weights, freshness, 40 synergies, six conflict rules, target matching, category-independent scoring, and riddle ↔ target consistency.
- **Star guests**: parodies of famous cooks and celebrities, all with invented names, step in front of the kitchen in 79 full-screen scenes and ask for one very good dish. You can cook, raise the stakes, ask for a tip, or say no. Ordinary guests keep talking from their table.
- **Progression**: 8 restaurant levels, 5 star ratings, 9 upgrades, 5 employees with 3 levels each, and 18 achievements.
- **Daily systems**: opening/intro event, service, closing report, ingredient freshness decay, seasonal ingredients, salaries, food waste/eco score, returning regulars, and special guests.
- **Story/event modifiers**: rainy rushes, festivals, critic rumors, harvests, shortages, heatwaves, quiet evenings, birthdays, market days, and starry nights.
- **Modes**: Story (the main restaurant), Creative Kitchen (unlimited experimentation), and Challenges (a date-seeded Daily Craving plus four curated scenarios).
- **Custom games**: play the same restaurant with your own rules, in eight separate save slots that never touch the Story save.
- **Original score**: “Cozy Ember”, a 62-second looping waltz in F major with felt piano, celesta, upright bass, brushes, and room reverb. The generator is included at `ecofriendly_frontend/scripts/generate-cozy-song.mjs`.
- **Local-first saves**: versioned autosave, backup slot, import/export, save repair, manual save, and autosaving on important transitions.
- **Optional cloud**: save backup, server-verified orders, daily reports, and a public leaderboard. The game never blocks on the network.
- **Optional accounts**: sign up with nothing but a username, sign in with it on another device, and go on with your Story restaurant there. There is no password and no email, so whoever knows the username can open the restaurant.

### Make it your own

- **Configuration Studio**: more than 280 settings in three levels of detail, eight official presets, your own profiles with earlier versions, search, comparison, validation, live previews, and a simulation that plays your rules.
- **Content editors**: ingredients (with a pixel editor), categories, collections, guests, traits, pairings, conflicts, events, weather, seasons, staff, achievements, skill paths, and declarative rules.
- **Scenario Creator**: starting state, up to twelve goals and ways to lose, a fixed or random seed, eleven templates, and an automatic cook that tests whether a scenario can be won.
- **Laboratory**: one dish against up to eight guests, a full breakdown of every number, calculated suggestions, and saved experiments.
- **Content packages**: share additions as JSON, with dependencies, load order, and conflict detection. Packages contain data only, never code.
- Story Mode is not affected by any of this, and everything works offline.

The [configuration guide](docs/CONFIGURATION_GUIDE.md) explains how it all fits together.

### Accessibility & polish

- Keyboard-reachable controls, visible focus states, Escape to close dialogs / pause.
- Flavor names are always paired with colors; numeric 0–5 values can be shown or hidden.
- Reduced-motion mode, interface scaling, game speed, pause, and difficulty.
- Independent music/SFX/master volumes. The original background waltz **“Cozy Ember”** was composed and synthesized for DinnerBits (felt piano, celesta, upright bass, brushed waltz accompaniment, and a warm room tail), and sound effects are synthesized live with the Web Audio API.
- Responsive layouts: four panes on desktop, adaptive pane tabs on tablet/mobile, touch-friendly buttons and pantry clicks as an alternative to drag-and-drop.
- Interface languages: English, Spanish, Indonesian, Japanese, Simplified Chinese, and Hindi. The language picker is in Settings and on the main menu. UI chrome, gameplay guidance, flavor/ingredient/customer names, generated riddles, report/toast text, and all editors are localized; some long-form lore and legacy saved log entries may remain in their original language. Texts that players write themselves can be translated in the Studio.

---

## Tech stack

| Layer | Technology |
| --- | --- |
| UI | React 19, TypeScript, Vite 6, Tailwind CSS |
| State | Zustand |
| Art | Procedural pixel sprites rendered as SVG (no external art assets) |
| Audio | Original “Cozy Ember” waltz + Web Audio SFX synthesis |
| Domain | Deterministic TypeScript flavor/restaurant engine, tested with Vitest |
| API | Django 6, Django REST Framework, drf-spectacular |
| Database | PostgreSQL in Docker (SQLite for local development) |
| Server | Gunicorn + Nginx |
| Deployment | Docker Compose, port **7345** on the machine itself |

See:

- [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md) — player experience and systems
- [docs/GAME_ARCHITECTURE.md](docs/GAME_ARCHITECTURE.md) — code layout and data flow
- [docs/FLAVOR_SYSTEM.md](docs/FLAVOR_SYSTEM.md) — exact flavor math and scoring
- [docs/API_SPECIFICATION.md](docs/API_SPECIFICATION.md) — REST endpoints, accounts, and token auth
- [docs/ASSET_GUIDELINES.md](docs/ASSET_GUIDELINES.md) — sprite, animation, and audio registry
- [docs/CONFIGURATION_GUIDE.md](docs/CONFIGURATION_GUIDE.md) — profiles, custom games, scenarios, and how to add a setting
- [docs/CONTENT_PACKAGES.md](docs/CONTENT_PACKAGES.md) — how to write and share a content package
- [docs/CONTENT_REFERENCE.md](docs/CONTENT_REFERENCE.md) — every field, rule, and setting (generated)
- [docs/SPRITE_SPECIFICATION.md](docs/SPRITE_SPECIFICATION.md) — format of player-made drawings

Public legal pages: **https://dinnerbits.nevatal.id/privacy.html** and **https://dinnerbits.nevatal.id/terms.html**. The game is a personal, non-commercial Nevatal project.

---

## Tests and checks

```bash
# Frontend domain tests
cd ecofriendly_frontend
npm run test:run
npm run build
npm run lint
npm run test:e2e        # browser tests; uses an installed Google Chrome

# Backend tests
cd ecofriendly-backend
. .venv/bin/activate
python manage.py test game
python manage.py check
```

The frontend tests cover ingredient contribution, quantity/freshness effects, synergies, conflicts, target scoring, grade thresholds, reward math, riddle/target consistency, and seating rules. They also replay complete official games against a recorded fixture, move every setting and content field to prove that it has an effect, and cover custom games, scenarios, packages, imports, accounts on several devices, and the examples in the guides. The backend tests cover token auth, usernames, ownership, save round-trips and checksums, inventory sync, idempotent orders, server-computed scores, upgrade transactions, reports, leaderboard ranking, and flavor-engine determinism.

Without Google Chrome, run `npx playwright install chromium` once and start the browser tests with `E2E_BROWSER=chromium npm run test:e2e`.

---

## Configuration

Copy `.env.example` to `.env` before a public deployment and change:

- `SECRET_KEY`
- `POSTGRES_PASSWORD`
- `TRUSTED_PROXIES` — only if the stack is not behind a Cloudflare Tunnel or exactly one other proxy. The limit that slows down guessing usernames depends on it. `.env.example` explains the number.

Optional frontend build variables:

- `VITE_API_URL` — defaults to `/api/v1`; useful if the API is hosted on a different origin during development.
- `SITE_URL` — canonical public URL used to generate `sitemap.xml` and `robots.txt`. The build runs the generator automatically; use e.g. `SITE_URL=https://your-domain.example npm run build` or set it in the root `.env` for Docker.

Backend environment variables include `DEBUG`, `DJANGO_ALLOWED_HOSTS`, `DATABASE_URL`, `CORS_ALLOWED_ORIGINS`, `CSRF_TRUSTED_ORIGINS`, `API_THROTTLE_RATE`, `ACCOUNT_THROTTLE_RATE`, `TRUSTED_PROXIES`, and `GUNICORN_WORKERS`.

Never commit real secrets. The compose secrets in `.env.example` are placeholders only.

---

## Repository layout

```
.
├── ecofriendly_frontend/          # DinnerBits game (React/TS/Vite)
│   ├── src/game/
│   │   ├── domain/                # deterministic engine, catalogs, economy
│   │   │   ├── content/           # official catalogs as plain data
│   │   │   └── configuration/     # settings, content schema, rules, validation
│   │   ├── stores/                # Zustand game, settings, and editor stores
│   │   ├── components/            # four panes, dialogs, editors, shared UI
│   │   ├── screens/               # menu, gameplay, creative, custom games, Studio, …
│   │   ├── sprites/               # centralized procedural pixel-art registry
│   │   ├── services/              # saves, accounts, cloud sync, audio
│   │   └── hooks/
│   ├── tests/                     # Vitest: engine, configuration, custom games, guides
│   ├── e2e/                       # Playwright: the production build in a browser
│   ├── public/audio/              # original Cozy Ember waltz
│   ├── public/privacy.html / terms.html  # legal pages
│   ├── public/sitemap.xml         # generated; canonical URL + legal pages
│   ├── public/robots.txt          # generated; points at the sitemap
│   ├── src/game/i18n/             # six-language UI/gameplay catalogs; extended/ follows after the start
│   ├── scripts/                   # music + sitemap generators
│   ├── Dockerfile / nginx.conf
│   └── package.json
│
├── ecofriendly-backend/           # DinnerBits API
│   ├── ecofriendly/               # Django project settings/URLs
│   ├── game/                      # models, views, serializers, flavor math, tests
│   │   ├── data/catalogs.json     # generated from the frontend domain catalog
│   │   └── management/commands/seed_game.py
│   ├── Dockerfile / docker-entrypoint.sh
│   └── requirements.txt
│
├── docs/
├── docker-compose.yml
├── .env.example
└── README.md
```

---

## Known scope boundaries

DinnerBits implements the complete playable core and the progression/backend/persistence systems described in the PRD, plus the three additional modes. The following are intentionally left for future work:

- Full professional review of all six language catalogs; long-form lore and legacy saved log text may still fall back to English. Interface, gameplay labels, core content names, riddles, and reports are localized.
- Multiplayer restaurants and competitive cooking events.
- An online library for sharing profiles, scenarios, and packages. They are shared as files.
- A room editor with free placement of furniture, and own drawings for guests.
- Recipe book collectibles.

The game never depends on an LLM for orders, riddles, or scoring: every flavor result is deterministic and replayable.