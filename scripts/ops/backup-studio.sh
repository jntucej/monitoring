#!/usr/bin/env bash
# Phase 6 — CEJ Studio automated backup.
# Covers: CEJ Studio database tables (brainstorm_boards, knowledge_edges,
# studio_events), uploaded files/attachments, relevant configuration,
# application deployment artifacts, and migration history.
#
# Schedule: /etc/cron.d/studio-backup  — daily at 02:00.
# Output:  /opt/monitoring/compose/backups/studio/daily/<timestamp>.tar.gz
#
set -euo pipefail

BASE="/opt/monitoring/compose"
BACKUP_ROOT="${BACKUP_ROOT:-$BASE/backups/studio/daily}"
RETENTION_DAYS="${RETENTION_DAYS:-30}"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
DATE_TAG=$(date +"%Y-%m-%d")
BACKUP_FILE="$BACKUP_ROOT/studio-$TIMESTAMP.tar.gz"
LOG_FILE="$BACKUP_ROOT/backup-$DATE_TAG.log"

mkdir -p "$BACKUP_ROOT"
touch "$LOG_FILE"

log() { echo "[$(date '+%H:%M:%S')] $1" | tee -a "$LOG_FILE"; }

log "=== Starting CEJ Studio backup: $TIMESTAMP ==="

# --- Pre-flight: verify postgres is reachable ------------------------
PG_CONTAINER="${PG_CONTAINER:-gate_postgres}"
if ! docker ps --format '{{.Names}}' | grep -q "^${PG_CONTAINER}$"; then
  log "ERROR: container $PG_CONTAINER not running — aborting backup."
  exit 3
fi

# Kill switch: respect automation_controls.auto_backup_enabled
DISABLED=$(docker exec "$PG_CONTAINER" psql -U postgres -d gate_monitor -tAc \
  "SELECT NOT enabled FROM public.automation_controls WHERE name='auto_backup_enabled'" 2>/dev/null || echo "f")
if [ "$DISABLED" = "t" ]; then
  log "auto_backup_enabled is FALSE — backup SKIPPED (kill switch). Exiting 3."
  exit 3
fi

# --- 1. Database dump: CEJ Studio tables only -----------------------
DUMP_FILE="$BACKUP_ROOT/studio-db-$TIMESTAMP.sql"
log "Dumping CEJ Studio tables (brainstorm_boards, knowledge_edges, studio_events, schema_migrations)..."

docker exec -t "$PG_CONTAINER" pg_dump -U postgres -d gate_monitor \
  --table=public.brainstorm_boards \
  --table=public.knowledge_edges \
  --table=public.studio_events \
  --table=public.studio_events_id_seq \
  --table=public.schema_migrations \
  > "$DUMP_FILE" 2>>"$LOG_FILE"

if [ ! -s "$DUMP_FILE" ]; then
  log "ERROR: database dump is empty — aborting."
  exit 3
fi
log "Database dump complete: $(wc -c < "$DUMP_FILE") bytes."

# --- 2. Uploaded files / attachments --------------------------------
UPLOAD_SRC="${UPLOAD_SRC:-/opt/monitoring/compose/data/uploads}"
UPLOAD_TAR="$BACKUP_ROOT/studio-uploads-$TIMESTAMP.tar.gz"
if [ -d "$UPLOAD_SRC" ]; then
  log "Archiving uploaded files from $UPLOAD_SRC..."
  tar -czf "$UPLOAD_TAR" -C "$(dirname "$UPLOAD_SRC")" "$(basename "$UPLOAD_SRC")" 2>>"$LOG_FILE"
  log "Uploads archive: $(wc -c < "$UPLOAD_TAR") bytes."
else
  log "WARNING: uploads directory $UPLOAD_SRC not found — skipping attachments."
  UPLOAD_TAR=""
fi

# --- 3. Configuration & deployment artifacts ------------------------
CONFIG_TAR="$BACKUP_ROOT/studio-config-$TIMESTAMP.tar.gz"
log "Archiving configuration and deployment artifacts..."
tar -czf "$CONFIG_TAR" \
  -C "$BASE" \
  .env \
  docker-compose.yml \
  Caddyfile \
  src/lib/studio/studioClient.ts \
  src/lib/ops/health.ts \
  scripts/ops/ \
  docs/studio/ \
  2>>"$LOG_FILE"
log "Config archive: $(wc -c < "$CONFIG_TAR") bytes."

# --- 4. Combine into single encrypted-ready tarball -----------------
log "Assembling final backup bundle: $BACKUP_FILE"
tar -czf "$BACKUP_FILE" -C "$BACKUP_ROOT" \
  "$(basename "$DUMP_FILE")" \
  ${UPLOAD_TAR:+$(basename "$UPLOAD_TAR")} \
  "$(basename "$CONFIG_TAR")" \
  2>>"$LOG_FILE"

# Cleanup intermediate files (keep only the final bundle + log)
rm -f "$DUMP_FILE" "$UPLOAD_TAR" "$CONFIG_TAR"

# --- 5. Integrity self-check ----------------------------------------
log "Verifying backup integrity (gzip -t)..."
if gzip -t "$BACKUP_FILE"; then
  log "Integrity check PASSED: $BACKUP_FILE ($(wc -c < "$BACKUP_FILE") bytes)."
else
  log "ERROR: integrity check FAILED — backup is corrupt."
  exit 3
fi

# --- 6. Retention rotation ------------------------------------------
log "Rotating backups older than $RETENTION_DAYS days..."
find "$BACKUP_ROOT" -name "studio-*.tar.gz" -type f -mtime +"$RETENTION_DAYS" -delete 2>/dev/null || true
find "$BACKUP_ROOT" -name "backup-*.log" -type f -mtime +"$RETENTION_DAYS" -delete 2>/dev/null || true
log "Retention cleanup complete."

log "=== CEJ Studio backup finished successfully: $BACKUP_FILE ==="
exit 0
