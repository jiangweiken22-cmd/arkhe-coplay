#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

if [[ -f ".env" ]]; then
  set -a
  # shellcheck disable=SC1091
  source ".env"
  set +a
fi

export HOST="${HOST:-127.0.0.1}"
export PORT="${PORT:-3300}"
export DATABASE_URL="${DATABASE_URL:-./data/coplay.sqlite}"
export STORAGE_DRIVER="${STORAGE_DRIVER:-LOCAL_FS}"
export STORAGE_LOCAL_DIR="${STORAGE_LOCAL_DIR:-./data/storage}"
export ALLOW_DEV_QUICK_LOGIN="${ALLOW_DEV_QUICK_LOGIN:-true}"
export LOG_DIR="${LOG_DIR:-./data/logs}"

MODE="${1:-dev}"

if [[ ! -d "node_modules" ]]; then
  echo "[arkhe-coplay] Installing npm dependencies..."
  npm install
fi

mkdir -p "$(dirname "$DATABASE_URL")" "$STORAGE_LOCAL_DIR" "$LOG_DIR"

echo "[arkhe-coplay] 1/3 Bootstrapping SQLite schema (${DATABASE_URL})..."
npm run db:bootstrap

echo "[arkhe-coplay] 2/3 Running idempotent clean seed (9 MIT/original works + 3 preset dev accounts)..."
npm run db:seed

if [[ "$MODE" == "--seed-only" ]]; then
  echo "[arkhe-coplay] Seed-only mode complete."
  exit 0
fi

echo "[arkhe-coplay] 3/3 Starting Arkhe Coplay on http://${HOST}:${PORT} (mode=${MODE})..."
if [[ "$MODE" == "--prod" || "${NODE_ENV:-}" == "production" ]]; then
  if [[ ! -f "dist/boot.js" || ! -f "dist/public/index.html" ]]; then
    npm run build
  fi
  exec env NODE_ENV=production HOST="$HOST" PORT="$PORT" node dist/boot.js
else
  exec npx vite --host "$HOST" --port "$PORT" --strictPort
fi
