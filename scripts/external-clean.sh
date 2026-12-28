#!/bin/bash
# Weekly external-disk cleanup (gate-external-clean.timer, Sundays 04:00).
# Prunes old backups, docker logs, and journal copies on /mnt/external-logs.
# Never touches the newest backups (retention floor: 7 days) or the live
# backups directory on NVMe.
set -uo pipefail

EXT="/mnt/external-logs"
LOG="/var/log/gate-external-clean.log"
BACKUP_KEEP_DAYS=7
LOG_KEEP_DAYS=14
JOURNAL_KEEP_DAYS=14

mkdir -p "$(dirname "$LOG")"
log() { echo "[$(date '+%F %T')] $1" | tee -a "$LOG"; }

if ! mountpoint -q "$EXT" 2>/dev/null; then
  log "SKIP: $EXT is not mounted — external disk absent"
  exit 0
fi

log "=== external-clean start ==="
BEFORE=$(df -h "$EXT" | awk 'NR==2 {print $4}')
log "free before: $BEFORE"

# 1. Old backup archives on the external disk (keep last N days)
if [ -d "$EXT/backups" ]; then
  find "$EXT/backups" -type f -mtime +$BACKUP_KEEP_DAYS -delete 2>/dev/null
  find "$EXT/backups" -type d -empty -delete 2>/dev/null
  log "pruned $EXT/backups older than ${BACKUP_KEEP_DAYS}d"
fi

# 2. Docker log archives
if [ -d "$EXT/docker_logs" ]; then
  find "$EXT/docker_logs" -type f -mtime +$LOG_KEEP_DAYS -delete 2>/dev/null
  log "pruned $EXT/docker_logs older than ${LOG_KEEP_DAYS}d"
fi

# 3. Shipped journal copies (the live journal on this disk is managed by
#    journald itself; only prune copies under var_log/system_logs)
for d in "$EXT/var_log" "$EXT/system_logs"; do
  [ -d "$d" ] && find "$d" -type f -mtime +$JOURNAL_KEEP_DAYS -delete 2>/dev/null
done
log "pruned shipped logs older than ${JOURNAL_KEEP_DAYS}d"

# 4. Trash directories from Windows-formatted disk
[ -d "$EXT/\$RECYCLE.BIN" ] && rm -rf "$EXT/\$RECYCLE.BIN" 2>/dev/null

AFTER=$(df -h "$EXT" | awk 'NR==2 {print $4}')
log "free after: $AFTER"
log "=== external-clean done ==="
exit 0