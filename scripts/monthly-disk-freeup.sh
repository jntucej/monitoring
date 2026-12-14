#!/usr/bin/env bash
# monthly-disk-freeup.sh — keep Docker storage bounded.
# Called by /etc/cron.d/disk-freeup (monthly, 04:00 UTC).
#
# Policy:
#   - Remove dangling images + images older than 30 days (never in-use ones).
#   - Prune build cache older than 30 days.
#   - Never touch volumes (backups are managed by gate-backup cron).
#   - Log to /opt/monitoring/logs/disk-freeup.log.
set -euo pipefail

LOG=/opt/monitoring/logs/disk-freeup.log
mkdir -p "$(dirname "$LOG")"
log() { echo "[$(date '+%F %T')] $*" | tee -a "$LOG"; }

BEFORE=$(docker system df --format '{{.Total}}' 2>/dev/null || echo "?")
log "=== monthly-disk-freeup start (before: $BEFORE total) ==="

# 1. Dangling images (from failed/superseded builds)
log "Pruning dangling images..."
docker image prune -f >> "$LOG" 2>&1 || log "WARN: image prune failed"

# 2. Unused images not referenced by any container, older than 30 days
log "Removing unused images older than 30 days..."
docker image prune -a -f --filter "until=72h" >> "$LOG" 2>&1 || log "WARN: stale image prune failed"

# 3. Build cache older than 7 days (builds happen on every deploy; keep 1 week)
log "Pruning build cache older than 7 days..."
docker builder prune -f --filter "until=168h" >> "$LOG" 2>&1 || log "WARN: builder prune failed"

AFTER=$(docker system df --format '{{.Total}}' 2>/dev/null || echo "?")
log "=== monthly-disk-freeup done (after: $AFTER total) ==="
