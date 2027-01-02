#!/usr/bin/env bash
# Phase 6 — CEJ Studio log rotation and retention.
# Rotates structured JSON logs under /opt/monitoring/compose/logs/studio/.
# Retention: 30 days compressed, then deleted.
#
set -euo pipefail

LOG_DIR="${LOG_DIR:-/opt/monitoring/compose/logs/studio}"
RETENTION_DAYS="${RETENTION_DAYS:-30}"

mkdir -p "$LOG_DIR"

log() { echo "[$(date '+%H:%M:%S')] $1"; }

log "=== Starting CEJ Studio log rotation ==="

# Rotate any .log files > 10 MB that aren't already rotated
for f in "$LOG_DIR"/*.log; do
  [ -e "$f" ] || continue
  size=$(wc -c < "$f" 2>/dev/null || echo 0)
  if [ "$size" -gt 10485760 ]; then
    mv "$f" "$f.$(date +%Y%m%d_%H%M%S).rotated"
    gzip -f "$f.$(date +%Y%m%d_%H%M%S).rotated" 2>/dev/null || true
    log "Rotated and compressed: $f"
  fi
done

# Remove rotated logs older than retention
find "$LOG_DIR" -name "*.rotated.gz" -type f -mtime +"$RETENTION_DAYS" -delete 2>/dev/null || true
find "$LOG_DIR" -name "*.log" -type f -mtime +"$RETENTION_DAYS" -delete 2>/dev/null || true

log "=== CEJ Studio log rotation complete ==="
exit 0
