#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
FRONTEND_DIR="$ROOT_DIR/ecofriendly_frontend"

OUT_ZIP="$ROOT_DIR/dinnerbits-itch.zip"
API_URL="${VITE_API_URL:-}"
RUN_INSTALL=0
RUN_TESTS=1
SERVE_PORT=""

usage() {
  cat <<'EOF'
Usage: ./generate-web.sh [options]

Rebuild the DinnerBits HTML5 web package (index.html + assets) and zip it for itch.io.

Options:
  -o, --out <file>       Output zip path (default: ./dinnerbits-itch.zip)
      --api-url <url>    Optional backend API URL (default: disabled / offline standalone)
      --install          Force npm install before building
      --skip-tests       Skip Vitest domain tests before building
      --serve [port]     Start a local preview server for dist-itch after building (default: 4173)
  -h, --help             Show this help message
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    -o|--out)
      [[ $# -ge 2 ]] || { echo "Error: --out requires a file path." >&2; exit 1; }
      OUT_ZIP="$2"
      shift 2
      ;;
    --api-url)
      [[ $# -ge 2 ]] || { echo "Error: --api-url requires a URL." >&2; exit 1; }
      API_URL="$2"
      shift 2
      ;;
    --install)
      RUN_INSTALL=1
      shift
      ;;
    --skip-tests)
      RUN_TESTS=0
      shift
      ;;
    --serve)
      if [[ $# -ge 2 && "$2" =~ ^[0-9]+$ ]]; then
        SERVE_PORT="$2"
        shift 2
      else
        SERVE_PORT="4173"
        shift
      fi
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "Unknown option: $1" >&2
      usage >&2
      exit 1
      ;;
  esac
done

# Resolve relative --out paths against the caller's working directory before cd-ing.
if [[ "$OUT_ZIP" != /* ]]; then
  OUT_ZIP="$(pwd)/$OUT_ZIP"
fi
mkdir -p "$(dirname -- "$OUT_ZIP")"

cd "$FRONTEND_DIR"

if [[ "$RUN_INSTALL" -eq 1 || ! -d node_modules ]]; then
  echo "==> Installing frontend dependencies..."
  npm install
fi

if [[ "$RUN_TESTS" -eq 1 ]]; then
  echo "==> Running frontend tests..."
  npm run test:run
fi

echo "==> Generating itch.io web package..."
ITCH_ZIP_PATH="$OUT_ZIP" VITE_API_URL="$API_URL" npm run build:itch

if [[ -n "$SERVE_PORT" ]]; then
  echo ""
  echo "==> Serving $FRONTEND_DIR/dist-itch at http://127.0.0.1:$SERVE_PORT/ (Ctrl+C to stop)"
  exec python3 -m http.server "$SERVE_PORT" --bind 127.0.0.1 --directory "$FRONTEND_DIR/dist-itch"
fi
