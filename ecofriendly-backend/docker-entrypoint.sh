#!/bin/sh
set -e

echo "Waiting for the database..."
python - <<'PY'
import os
import time

import psycopg

url = os.environ.get("DATABASE_URL", "")
if url.startswith("postgres"):
    for attempt in range(30):
        try:
            with psycopg.connect(url, connect_timeout=3) as connection:
                connection.execute("SELECT 1")
            break
        except Exception:
            if attempt == 29:
                raise
            time.sleep(2)
PY

python manage.py migrate --noinput
python manage.py seed_game
python manage.py collectstatic --noinput

exec gunicorn ecofriendly.wsgi:application \
    --bind 0.0.0.0:8000 \
    --workers "${GUNICORN_WORKERS:-3}" \
    --timeout 60 \
    --access-logfile -
