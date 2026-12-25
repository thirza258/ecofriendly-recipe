# DinnerBits — Backend

Django 6 + Django REST Framework API for saves, players with or without a username,
server-verified orders, reports, progression, and leaderboards. Gameplay runs in the browser; the API is
never on the critical path.

## Local setup

```bash
python -m venv .venv && . .venv/bin/activate
pip install -r requirements.txt
python manage.py migrate
python manage.py seed_game
python manage.py runserver 8000
```

API docs: http://localhost:8000/api/docs/  
Health: http://localhost:8000/api/v1/health/

The frontend Vite dev server proxies `/api` to this port.

## Tests

```bash
python manage.py test game
python manage.py check
```

The tests cover token auth and ownership, signing up and in with a username, saves from
several devices, save round-trips/checksums/inventory sync,
idempotent server-computed orders, upgrade transactions, reports, leaderboards,
and deterministic flavor math.

## Catalog seeding

`game/data/catalogs.json` is generated from the frontend's canonical game data and loaded
by `python manage.py seed_game` (idempotent). It contains 90 ingredients, 72 customers,
9 upgrades, 5 employees, and 18 achievements. The Docker entrypoint runs migrations,
seeding, collectstatic, then Gunicorn.

## Storage

SQLite is used when `DATABASE_URL` is not set. Docker Compose sets PostgreSQL 16 and a
named volume. No database or API ports are published by the compose stack; only Nginx on
port **7345** of the machine itself is exposed.

## API

See `../docs/API_SPECIFICATION.md`. Player endpoints require an `X-Player-Token` UUID
header. Signing in with a username returns it. Public catalog endpoints, health, and the
leaderboard do not.
Never deploy with the example secret; set `SECRET_KEY` and `POSTGRES_PASSWORD` in `.env`.
Accounts have no password, so only a rate limit slows down guessing usernames. It needs the
right `TRUSTED_PROXIES`, which the compose stack sets for a Cloudflare Tunnel in front of it.