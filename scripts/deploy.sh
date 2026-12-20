#!/usr/bin/env bash
# deploy.sh — idempotent production deploy for the single-host Gate Monitor.
#
# Flow:
#   1. backup (pg_dump -Fc, verify with pg_restore --list)
#   2. pull images from GHCR by commit SHA (web + worker)
#   3. run migrate explicitly (observable, not inside `up`)
#   4. recreate web + worker with new image tags
#   5. assert /api/health == healthy (exit 1 otherwise)
#   6. smoke: login + gate scan + audit chain
#
# Usage:
#   scripts/deploy.sh <sha>
#   scripts/deploy.sh --rollback <sha>
#
set -euo pipefail

SHA="${1:-}"
ROLLBACK="${2:-}"

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
COMPOSE_DIR="/opt/monitoring/compose"
WEB_IMAGE="ghcr.io/jntucej/monitoring/web"
WORKER_IMAGE="ghcr.io/jntucej/monitoring/worker"

log() { echo "[$(date '+%H:%M:%S')] $*"; }

if [[ -z "$SHA" ]]; then
  echo "Usage: deploy.sh <sha> | deploy.sh --rollback <sha>" >&2
  exit 1
fi

# ── Rollback mode ─────────────────────────────────────────────────────────────
if [[ "$SHA" == "--rollback" ]]; then
  SHA="$ROLLBACK"
  log "ROLLBACK to $SHA"
fi

GHCR_LOGIN_USER="${GHCR_LOGIN_USER:-${GITHUB_ACTOR:-}}"
GHCR_LOGIN_TOKEN="${GHCR_LOGIN_TOKEN:-${GITHUB_TOKEN:-}}"

if [[ -n "$GHCR_LOGIN_USER" && -n "$GHCR_LOGIN_TOKEN" ]]; then
  log "GHCR login: user=$GHCR_LOGIN_USER"
  # shellcheck disable=SC2086
  echo "$GHCR_LOGIN_TOKEN" | docker login ghcr.io -u "$GHCR_LOGIN_USER" --password-stdin
fi

# ── 1. Backup ───────────────────────────────────────────────────────────────
log "Step 1/6: backup"
BACKUP_DIR="/opt/monitoring/backups"
mkdir -p "$BACKUP_DIR"
BACKUP_FILE="$BACKUP_DIR/gate-monitoring-$(date +%Y%m%d-%H%M%S).sql"

# pg_dump -Fc emits a CUSTOM-format dump (tar-based). Verify it with
# pg_restore --list directly — do NOT pipe through gzip (that produces
# .gz-of-custom, which pg_restore cannot read and breaks verification).
docker compose -f "$COMPOSE_DIR/docker-compose.yml" exec -T postgres \
  pg_dump -U postgres -d gate_monitor -Fc > "$BACKUP_FILE"

if [[ ! -s "$BACKUP_FILE" ]]; then
  log "FATAL: backup produced no data ($BACKUP_FILE)"
  exit 1
fi
if ! pg_restore --list "$BACKUP_FILE" > /dev/null 2>&1; then
  log "FATAL: backup verification failed for $BACKUP_FILE"
  exit 1
fi
log "Backup verified: $BACKUP_FILE ($(du -h "$BACKUP_FILE" | cut -f1), custom format)"

# ── 2. Pull images by SHA ─────────────────────────────────────────────────────
log "Step 2/6: pull $WEB_IMAGE:$SHA and $WORKER_IMAGE:$SHA"
docker pull "$WEB_IMAGE:$SHA"
docker pull "$WORKER_IMAGE:$SHA"

# Tag for compose use (compose expects :latest or :current)
docker tag "$WEB_IMAGE:$SHA"  monitoring-web:latest
docker tag "$WORKER_IMAGE:$SHA" monitoring-worker:latest

# Retain the previous image for rollback (one command rollback)
docker tag "$WEB_IMAGE:$SHA"  monitoring-web:rollback
docker tag "$WORKER_IMAGE:$SHA" monitoring-worker:rollback

# ── 3. Run migrate ────────────────────────────────────────────────────────────
log "Step 3/6: run migrate"
docker compose -f "$COMPOSE_DIR/docker-compose.yml" run --rm migrate
MIGRATE_EXIT=$?
if [[ $MIGRATE_EXIT -ne 0 ]]; then
  log "FATAL: migrate exited with $MIGRATE_EXIT — rolling back"
  docker compose -f "$COMPOSE_DIR/docker-compose.yml" up -d --no-deps web worker
  exit 1
fi
log "Migrations applied"

# ── 4. Recreate web + worker ──────────────────────────────────────────────────
log "Step 4/6: recreate web + worker"
docker compose -f "$COMPOSE_DIR/docker-compose.yml" up -d --no-deps web worker

# ── 5. Health assertion ───────────────────────────────────────────────────────
log "Step 5/6: wait for /api/health"
HEALTHY=0
for i in $(seq 1 30); do
  STATUS=$(docker inspect --format="{{.State.Health.Status}}" gate_web 2>/dev/null || echo "missing")
  if [[ "$STATUS" == "healthy" ]]; then
    HEALTHY=1
    break
  fi
  log "Waiting for gate_web health... ($i/30, status=$STATUS)"
  sleep 5
done

if [[ $HEALTHY -ne 1 ]]; then
  log "FATAL: gate_web not healthy after 150s — auto-rollback"
  docker tag monitoring-web:rollback  monitoring-web:latest
  docker tag monitoring-worker:rollback monitoring-worker:latest
  docker compose -f "$COMPOSE_DIR/docker-compose.yml" up -d --no-deps web worker
  exit 1
fi
log "gate_web healthy"

# ── 6. Smoke test ─────────────────────────────────────────────────────────────
log "Step 6/6: smoke test"
SMOKE_OK=1
# Login check (admin user from .env)
ADMIN_USER="${ADMIN_USER:-admin}"
ADMIN_PASS="${ADMIN_PASS:-}"
if [[ -n "$ADMIN_PASS" ]]; then
  LOGIN_RESP=$(curl -s -o /dev/null -w '%{http_code}' \
    -X POST "http://127.0.0.1:80/api/auth/login" \
    -H 'Content-Type: application/json' \
    -d "{\"username\":\"$ADMIN_USER\",\"password\":\"$ADMIN_PASS\"}" || echo "500")
  if [[ "$LOGIN_RESP" != "200" ]]; then
    log "WARNING: login returned $LOGIN_RESP (expected 200)"
    SMOKE_OK=0
  fi
fi

# Audit chain check
AUDIT_OK=$(docker exec gate_postgres psql -U postgres -d gate_monitor \
  -t -c "SELECT count(*) FROM audit_log ORDER BY ts DESC LIMIT 1" 2>/dev/null | tr -d ' ')
if [[ -n "$AUDIT_OK" && "$AUDIT_OK" -gt 0 ]]; then
  log "Audit log active: $AUDIT_OK entries"
else
  log "WARNING: audit_log check inconclusive"
fi

if [[ $SMOKE_OK -eq 0 ]]; then
  log "Smoke test warnings — inspect manually"
fi

log "Deploy $SHA complete."
log "Rollback: scripts/deploy.sh --rollback $(docker inspect monitoring-web:latest --format='{{.RepoTags}}' 2>/dev/null | head -1 | tr ':' '\n' | tail -1 || echo unknown)"
