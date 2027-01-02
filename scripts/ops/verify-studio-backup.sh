#!/usr/bin/env bash
# Phase 6 — CEJ Studio backup integrity verification.
# Runs: nightly via /etc/cron.d/studio-backup at 03:15.
# Verifies the latest backup tarball: gzip integrity, tar listing,
# database dump parseability, and file presence.
#
set -euo pipefail

BASE="/opt/monitoring/compose"
BACKUP_ROOT="${BACKUP_ROOT:-$BASE/backups/studio/daily}"
LOG_FILE="$BACKUP_ROOT/verify-$(date +%Y-%m-%d).log"

mkdir -p "$BACKUP_ROOT"
touch "$LOG_FILE"

log() { echo "[$(date '+%H:%M:%S')] $1" | tee -a "$LOG_FILE"; }

log "=== Starting CEJ Studio backup verification ==="

# Find the most recent backup
LATEST=$(find "$BACKUP_ROOT" -maxdepth 1 -name "studio-*.tar.gz" -type f -printf '%T@ %p\n' 2>/dev/null | sort -rn | head -1 | cut -d' ' -f2-)

if [ -z "$LATEST" ]; then
  log "ERROR: no backup tarballs found in $BACKUP_ROOT"
  exit 3
fi

log "Verifying latest backup: $LATEST"

# 1. gzip integrity
if ! gzip -t "$LATEST"; then
  log "ERROR: gzip integrity check FAILED for $LATEST"
  exit 3
fi
log "gzip integrity: OK"

# 2. tar listing (non-empty)
CONTENTS=$(tar -tzf "$LATEST" 2>/dev/null)
if [ -z "$CONTENTS" ]; then
  log "ERROR: tar listing is empty — archive corrupt"
  exit 3
fi
log "tar listing: OK ($(echo "$CONTENTS" | wc -l) entries)"

# 3. Verify required components are present
REQUIRED=("studio-db-" "studio-config-")
for req in "${REQUIRED[@]}"; do
  if ! echo "$CONTENTS" | grep -q "$req"; then
    log "ERROR: missing required component matching '$req' in backup"
    exit 3
  fi
done
log "required components: OK"

# 4. Extract database dump to a temp dir and verify it's valid SQL
TMPDIR=$(mktemp -d)
trap 'rm -rf "$TMPDIR"' EXIT

tar -xzf "$LATEST" -C "$TMPDIR" 2>/dev/null
DUMP=$(find "$TMPDIR" -name "studio-db-*.sql" -type f | head -1)

if [ -z "$DUMP" ]; then
  log "ERROR: no database dump found inside backup"
  exit 3
fi

# Basic SQL sanity: must contain CREATE TABLE or COPY statements
if ! grep -qiE 'CREATE TABLE|COPY' "$DUMP"; then
  log "ERROR: database dump does not appear to contain valid SQL"
  exit 3
fi
log "database dump SQL sanity: OK"

# 5. Verify uploads archive present if source existed
if [ -d "${UPLOAD_SRC:-/opt/monitoring/compose/data/uploads}" ]; then
  if ! echo "$CONTENTS" | grep -q "studio-uploads-"; then
    log "WARNING: uploads directory exists on host but no uploads archive in backup"
  else
    log "uploads archive: OK"
  fi
fi

log "=== CEJ Studio backup verification PASSED: $LATEST ==="
exit 0
