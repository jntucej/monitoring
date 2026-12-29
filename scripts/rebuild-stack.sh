#!/bin/bash
# ============================================================================
# rebuild-stack.sh — ONE command to rebuild + redeploy the whole gate stack.
#
# Why this exists: the monitoring→cej rename incident (2026-12-28) left the
# host running a STALE web image (built Dec 26) whose bundled code queried the
# old `gates` table and had a broken bcrypt fallback (login 401 on valid
# passwords). Rebuilding from the current git HEAD fixes both. This script
# makes "rebuild from HEAD and redeploy" a single, repeatable action so the
# integration never drifts again.
#
# Usage:
#   ./scripts/rebuild-stack.sh            # rebuild web+worker, migrate, restart
#   ./scripts/rebuild-stack.sh --no-build # just restart (skip image build)
#   ./scripts/rebuild-stack.sh --tag v1.2 # also tag images
#
# Safe to run repeatedly: docker build is layer-cached, compose up is
# idempotent, and migrate.ts is advisory-lock guarded.
# ============================================================================
set -euo pipefail

BASE_DIR="/opt/monitoring"
COMPOSE_DIR="$BASE_DIR/compose"
ENV_FILE="$BASE_DIR/env/production.env"
LOG="/var/log/gate-rebuild.log"

cd "$COMPOSE_DIR"

log() { echo "[$(date '+%F %T')] $1" | tee -a "$LOG"; }

NO_BUILD=0
TAG=""
for arg in "$@"; do
  case "$arg" in
    --no-build) NO_BUILD=1 ;;
    --tag=*) TAG="${arg#--tag=}" ;;
  esac
done

COMPOSE=(docker compose --project-directory "$BASE_DIR" -f "$COMPOSE_DIR/docker-compose.yml" --env-file "$ENV_FILE")

log "=== rebuild-stack start (NO_BUILD=$NO_BUILD TAG='$TAG') ==="
log "git HEAD: $(git rev-parse --short HEAD) $(git log -1 --format='%s' | head -c 60)"

# --- 0. Sanity: we are in the right repo, on a clean-ish tree ---------------
if ! git rev-parse --git-dir >/dev/null 2>&1; then
  log "ERROR: $COMPOSE_DIR is not a git repo — aborting"; exit 1
fi
DIRTY=$(git status --porcelain | wc -l)
if [ "$DIRTY" -gt 0 ]; then
  log "WARN: $DIRTY uncommitted change(s) — building from working tree, not HEAD"
fi

# --- 1. Build images from current source ------------------------------------
if [ "$NO_BUILD" -eq 0 ]; then
  SHORT=$(git rev-parse --short HEAD)
  log "building monitoring-web:latest (+ :$SHORT) ..."
  NODE_OPTIONS="--max-old-space-size=6144" \
  docker build --build-arg BUILD_NO_PERSIST_CACHE=1 \
    --target runner -t monitoring-web:latest -t "monitoring-web:$SHORT" . 2>&1 | tail -5 | tee -a "$LOG"

  log "building monitoring-worker:latest (+ :$SHORT) ..."
  NODE_OPTIONS="--max-old-space-size=6144" \
  docker build --build-arg BUILD_NO_PERSIST_CACHE=1 \
    --target worker -t monitoring-worker:latest -t "monitoring-worker:$SHORT" . 2>&1 | tail -5 | tee -a "$LOG"

  if [ -n "$TAG" ]; then
    docker tag monitoring-web:latest "monitoring-web:$TAG"
    docker tag monitoring-worker:latest "monitoring-worker:$TAG"
    log "tagged :$TAG"
  fi
fi

# --- 2. Run migrations (idempotent, advisory-lock guarded) ------------------
log "running migrations ..."
"${COMPOSE[@]}" run --rm migrate 2>&1 | tail -8 | tee -a "$LOG" || {
  log "ERROR: migration failed — stack NOT restarted"; exit 1
}

# --- 3. Recreate containers from the new images -----------------------------
log "recreating containers ..."
"${COMPOSE[@]}" up -d --remove-orphans 2>&1 | tail -10 | tee -a "$LOG"

# --- 4. Verify ----------------------------------------------------------------
sleep 5
code=$(curl -sS -m 15 -o /dev/null -w "%{http_code}" http://127.0.0.1:80/api/health 2>/dev/null || echo 000)
if [ "$code" = "200" ] || [ "$code" = "302" ]; then
  log "OK: /api/health returned $code"
else
  log "WARN: /api/health returned $code — check 'docker compose logs web'"
fi

# --- 5. Prune dangling build images (keeps disk bounded) ---------------------
docker image prune -f >/dev/null 2>&1 || true

log "=== rebuild-stack done ==="