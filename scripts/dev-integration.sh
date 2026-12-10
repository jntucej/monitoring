#!/usr/bin/env bash
# Full-stack dev: Postgres + Redis (Docker) → migrations → Rust core → Next BFF.
# The Next dev server runs in "integration" mode: the Rust core serves the
# read allow-list (GET /api/gates, /api/admin/presence) and the SSE proxy;
# every other /api/* route stays on the Next BFF. Mock mode is removed.
set -uo pipefail
cd "$(dirname "$0")/.."

RUST_PORT="${RUST_PORT:-3011}"
NEXT_PORT="${NEXT_PORT:-3000}"
DB="${POSTGRES_DB:-gate_monitor}"
DB_USER="${POSTGRES_USER:-postgres}"
DB_PASS="${POSTGRES_PASSWORD:-postgres}"
DB_HOST="${POSTGRES_HOST:-127.0.0.1}"
DB_PORT="${POSTGRES_PORT:-5432}"

# ── 1. Postgres + Redis (minimal footprint) ────────────────────────────────
if ! docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d postgres redis >/dev/null 2>&1; then
  echo "⚠ Docker failed to start postgres/redis — are the containers already running?" >&2
  docker compose ps 2>/dev/null | grep -E "postgres|redis" || true
fi
# Wait for Postgres to accept TCP connections.
for i in $(seq 1 30); do
  if nc -z "$DB_HOST" "$DB_PORT" 2>/dev/null; then
    echo "✓ Postgres reachable at ${DB_HOST}:${DB_PORT}"
    break
  fi
  sleep 2
done
if ! nc -z "$DB_HOST" "$DB_PORT" 2>/dev/null; then
  echo "❌ Postgres not reachable; aborting." >&2
  exit 1
fi

# ── 2. Migrations (idempotent) ─────────────────────────────────────────────
echo "→ Running migrations (POSTGRES_HOST=${DB_HOST} POSTGRES_PORT=${DB_PORT} …)"
POSTGRES_HOST="$DB_HOST" POSTGRES_PORT="$DB_PORT" POSTGRES_USER="$DB_USER" \
POSTGRES_PASSWORD="$DB_PASS" POSTGRES_DB="$DB" GATE_APP_PASSWORD="$DB_PASS" \
  npx tsx scripts/migrate.ts --force || { echo "❌ migrations failed" >&2; exit 1; }

# ── 3. Rust core ───────────────────────────────────────────────────────────
if ! nc -z 127.0.0.1 "$RUST_PORT" 2>/dev/null; then
  echo "→ Building Rust core (cargo build -p gate-interfaces)"
  (cd rust && cargo build -p gate-interfaces) || { echo "❌ rust build failed" >&2; exit 1; }
fi
if ! nc -z 127.0.0.1 "$RUST_PORT" 2>/dev/null; then
  echo "→ Starting Rust core on 127.0.0.1:${RUST_PORT}"
  export DATABASE_URL="postgres://${DB_USER}:${DB_PASS}@${DB_HOST}:${DB_PORT}/${DB}"
  export GATE_BIND="127.0.0.1:${RUST_PORT}"
  # Pull the auth key ring from .env (server-only; never inlined into the
  # browser bundle).
  AUTH_JWT_SECRET="${AUTH_JWT_SECRET:-}"
  if [ -z "$AUTH_JWT_SECRET" ] && [ -f .env ]; then
    AUTH_JWT_SECRET=$(grep -E '^AUTH_JWT_SECRET=' .env | head -1 | cut -d= -f2- || true)
  fi
  if [ -z "$AUTH_JWT_SECRET" ] && [ -f .env.local ]; then
    AUTH_JWT_SECRET=$(grep -E '^AUTH_JWT_SECRET=' .env.local | head -1 | cut -d= -f2- || true)
  fi
  export AUTH_JWT_SECRET
  export CORS_ALLOWED_ORIGINS="http://localhost:${NEXT_PORT},http://127.0.0.1:${NEXT_PORT}"
  export RUST_LOG="${RUST_LOG:-info}"
  rust/target/debug/gate-core &
  RUST_PID=$!
  echo "  rust core PID ${RUST_PID}"
  # Wait for the port to come up.
  for i in $(seq 1 20); do
    nc -z 127.0.0.1 "$RUST_PORT" 2>/dev/null && break
    sleep 1
  done
  if ! nc -z 127.0.0.1 "$RUST_PORT" 2>/dev/null; then
    echo "❌ Rust core did not come up on 127.0.0.1:${RUST_PORT}" >&2
    kill "$RUST_PID" 2>/dev/null || true
    exit 1
  fi
  echo "✓ Rust core live on 127.0.0.1:${RUST_PORT}"
else
  echo "✓ Rust core already running on 127.0.0.1:${RUST_PORT}"
  RUST_PID=""
fi

# ── 4. Next dev server in integration mode ─────────────────────────────────
echo "→ Starting Next dev server on :${NEXT_PORT} (integration mode)"
export NEXT_PUBLIC_APP_MODE=integrated
export APP_MODE=integrated
export NEXT_PUBLIC_RUST_API_BASE="http://127.0.0.1:${RUST_PORT}"
export RUST_API_BASE="http://127.0.0.1:${RUST_PORT}"

cleanup() {
  if [ -n "${RUST_PID:-}" ]; then
    echo "→ Stopping Rust core (PID ${RUST_PID})"
    kill "$RUST_PID" 2>/dev/null || true
  fi
}
trap cleanup EXIT

npx next dev -p "$NEXT_PORT"
