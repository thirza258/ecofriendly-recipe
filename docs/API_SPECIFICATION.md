# DinnerBits — API Specification

Base URL: `/api/v1` (through Nginx in Docker) or `http://localhost:8000/api/v1` in local development.

OpenAPI schema: `/api/schema/`  
Interactive docs: `/api/docs/`

## Authentication

Player endpoints use an anonymous bearer token:

```
X-Player-Token: 2a9f8e34-2b1c-4f24-9f43-5a2d3f1c9b7e
```

- The browser generates a UUID once and stores it locally.
- The first request with a valid UUID creates `Player`, `PlayerProfile`, and `Restaurant` rows.
- Tokens are scoped: a player can never read or modify another player's save, orders, reports, upgrades, or achievements.
- Missing/invalid tokens return **401** with `WWW-Authenticate: PlayerToken`.
- There are no emails, passwords, or third-party identity providers.
- Catalog/health/leaderboard endpoints are public.

Rate limit: `1200/hour` per anonymous IP by default (`API_THROTTLE_RATE`).

## Public endpoints

### `GET /health/`

```json
{"status":"ok","service":"DinnerBits API","version":"1.0.0","time":"..."}
```

### `GET /game/config/`

Returns game constants, six flavor dimensions, all 20 synergies, achievements, and employees.

### `GET /game/flavors/`

```json
{"flavors":[{"key":"salty","label":"Salty","color":"#a5d8ef","description":"..."}]}
```

### `GET /game/ingredients/?category=&level=`

Returns the seeded ingredient catalog with nested `flavors`:

```json
[
  {
    "key": "fish",
    "name": "Ocean Fish",
    "category": "seafood",
    "shape": "fish",
    "colors": ["#7fa9b8", "..."],
    "flavors": {"salty":1,"sweet":0,"sour":0,"spicy":0,"bitter":0,"umami":3},
    "cost": 9,
    "rarity": 1,
    "unlock_level": 1,
    "description": "...",
    "note": "...",
    "sustainable": true
  }
]
```

### `GET /game/customers/?level=`

Returns the 10 customer archetypes and their preferences.

### `GET /game/employees/`

Returns the five employee definitions.

### `GET /game/leaderboard/`

Ranks players by **server-computed average score** from synced orders:

```json
{
  "leaderboard": [
    {
      "rank": 1,
      "display_name": "Chef Rowan",
      "level": 3,
      "stars": 2,
      "orders": 14,
      "average_score": 87.4,
      "perfects": 3,
      "total_coins": 940
    }
  ],
  "updated_at": "2026-12-11T17:20:00+00:00"
}
```

Client-submitted scores and client-claimed coins are not used here; the order endpoint recalculates each dish. Display names are chef names from saves and contain no contact data.

## Player endpoints

### `GET /game/profile/`

Returns the player token, display name, and profile snapshot.

### `PATCH /game/profile/`

```json
{"display_name":"Chef Juniper"}
```

### `GET /game/progression/`

Returns profile, next level, unlocked achievement count, and restaurant summary.

### `GET /game/statistics/`

Returns profile plus aggregates over the player's orders:

```json
{
  "profile": {"coins": 500, "level": 1, "stars": 1, "..." : "..."},
  "orders": {"orders": 3, "average_score": 78.3, "best_score": 92, "perfects": 0, "total_coins": 120},
  "reports": 1,
  "achievements": 2
}
```

### `GET /game/achievements/`

Catalog plus `unlocked` flag per achievement for the requesting player.

### `GET /game/upgrades/`

Catalog plus `purchased_level`, `next_cost`, and `locked` for the requesting player.

### `POST /game/upgrades/purchase/`

```json
{"upgrade_key": "better_stove"}
```

Checks level prerequisite, max level, and coins inside a database transaction; deducts the server-side coin balance and returns the new level/next cost. Response **400** on insufficient coins/locked/maxed, with no partial writes.

## Saves

### `POST /game/save/`

```json
{
  "slot": "auto",
  "version": 3,
  "payload": {
    "day": 1,
    "timeMinute": 480,
    "coins": 500,
    "inventory": {},
    "customers": [],
    "slots": [],
    "...": "the complete GameProgress object"
  }
}
```

- Slots: `auto`, `backup`, `manual`.
- Payload must be a JSON object containing at least day, timeMinute, coins, inventory, customers, and slots.
- Maximum encoded payload: 2 MB.
- Server stores a SHA-256 checksum and byte size.
- The request also mirrors chef/restaurant/profile fields, inventory stock, and unlocked achievements into queryable tables.
- Response:

```json
{"slot":"auto","version":3,"saved_at":"...","checksum":"...","byte_size":18452}
```

### `GET /game/save/?slot=auto`

Returns `{slot, version, game, saved_at, checksum, byte_size}` or **404**.

Saves are private to the token.

## Orders (server-verified)

### `POST /game/orders/`

Called once per served dish by cloud sync. Idempotent on `(player, client_order_id)`; a duplicate returns **200** with the original record.

```json
{
  "client_order_id": "served_lx3k2_9a81f2",
  "customer_key": "spice_enzo",
  "day": 1,
  "target": {
    "salty": {"min":0,"max":1,"weight":0.1},
    "sweet": {"min":0,"max":1,"weight":0.1},
    "sour": {"min":0,"max":1,"weight":0.1},
    "spicy": {"min":3,"max":5,"weight":1.65},
    "bitter": {"min":0,"max":1,"weight":0.1},
    "umami": {"min":3,"max":5,"weight":1.5}
  },
  "ingredients": [
    {"ingredient_id":"chili","quantity":2,"freshness":100},
    {"ingredient_id":"garlic","quantity":1,"freshness":100},
    {"ingredient_id":"soy_sauce","quantity":1,"freshness":100}
  ],
  "patience_remaining": 80,
  "patience_max": 85,
  "riddle": "..."
}
```

Behavior:

- Customer and ingredients must exist in the server catalog.
- Target ranges are validated (0 ≤ min ≤ max ≤ 5; weights 0–5).
- The server recalculates flavors, quality, conflicts, synergies, score, grade, coins, and reputation.
- The client-submitted score is ignored.
- Stores Order, OrderIngredient rows, and DishResult.
- Updates the player's server profile counts and reputation.
- Response **201** with the server record, **200** on duplicate, **400** on invalid data.

### `GET /game/orders/`

Latest 50 orders for the player, nested `ingredients` and `dish`.

### `GET /game/orders/history/`

Latest 100 orders for the player.

## Reports

### `POST /game/reports/`

```json
{
  "day": 1,
  "revenue": 320,
  "expenses": 80,
  "profit": 240,
  "served": 6,
  "payload": {"notes": ["..."], "..." : "..."}
}
```

Upserts by `(player, day)` so retries are safe. Returns **201** on create, **200** on update.

### `GET /game/reports/`

Latest 100 daily reports for the player.

## Error format

DRF validation errors:

```json
{"field": ["Message."]}
```

General errors:

```json
{"detail": "Human-readable explanation."}
```

| Status | Meaning |
| --- | --- |
| 200 | OK / idempotent replay |
| 201 | Created |
| 400 | Validation or game-rule failure |
| 401 | Missing/invalid player token |
| 404 | Save/slot/resource not found |
| 429 | Rate limit |
| 500 | Unexpected server error |

## cURL example

```bash
TOKEN="11111111-1111-4111-8111-111111111111"

curl -X POST http://localhost:7345/api/v1/game/save/ \
  -H "Content-Type: application/json" \
  -H "X-Player-Token: $TOKEN" \
  -d '{"slot":"auto","version":3,"payload":{"day":1,"timeMinute":480,"coins":500,"inventory":{},"customers":[],"slots":[]}}'

curl http://localhost:7345/api/v1/game/leaderboard/
```

## Data & privacy

- The API stores a random player UUID, chef/restaurant display names, game saves, synced orders, daily reports, and leaderboard statistics.
- No email, password, IP-based profile, or third-party analytics are stored.
- The public leaderboard reveals only display name, level, stars, order count, average server score, perfect count, and total server coins.
- Deploying publicly: change `SECRET_KEY` and `POSTGRES_PASSWORD`, keep database ports private, and use HTTPS at your reverse proxy. The provided compose stack publishes only port 7345.