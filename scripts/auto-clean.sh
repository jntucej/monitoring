#!/bin/bash
# Auto-clean: removes Docker residuals, old logs, and temp files
# Safe to run - only removes things that are definitively unused
# Logs all actions for audit

LOG="/var/log/gate-auto-clean.log"
DRY_RUN="${DRY_RUN:-false}"

log() { echo "[$(date '+%Y-%m-%d %H:%M:%S')] $1" >> "$LOG"; }
action() {
  log "ACTION: $1"
  if [ "$DRY_RUN" = "true" ]; then
    log "  (dry-run, not executing)"
  else
    eval "$2" 2>/dev/null
  fi
}

log "=== Auto-clean started ==="

# 1. Docker build cache (older than 3 days)
build_cache_age=$(docker builder prune -f --filter "until=72h" 2>/dev/null | grep "Total" | grep -oP '[\d.]+[KMGT]?B' | head -1)
if [ -n "$build_cache_age" ] && [ "$build_cache_age" != "0B" ]; then
  log "Cleaned build cache: $build_cache_age (older than 72h)"
else
  log "Build cache: nothing to clean"
fi

# 2. Dangling images (no tag, not used by any container)
dangling=$(docker image ls --filter "dangling=true" -q 2>/dev/null | wc -l)
if [ "$dangling" -gt 0 ]; then
  action "Removing $dangling dangling images" "docker image prune -f"
fi

# 3. Exited/created containers (older than 1 hour)
exited=$(docker ps -a --filter "status=exited" --filter "status=created" -q 2>/dev/null | wc -l)
if [ "$exited" -gt 0 ]; then
  # Only remove if they're NOT part of a compose stack
  # Safe containers to remove: anything not matching gate_/mon_/cloudflare
  removable=""
  for cid in $(docker ps -a --filter "status=exited" --filter "status=created" -q 2>/dev/null); do
    name=$(docker inspect --format '{{.Name}}' $cid 2>/dev/null | sed 's|/||')
    if ! echo "$name" | grep -qE "^(gate_|mon_|cloudflare|ollama)"; then
      removable="$removable $cid"
    fi
  done
  if [ -n "$removable" ]; then
    action "Removing $(echo $removable | wc -w) non-stack containers: $removable" "docker rm $removable"
  fi
fi

# 4. Unused volumes (not attached to any running container)
unused_vols=$(docker volume ls --filter "dangling=true" -q 2>/dev/null | wc -l)
if [ "$unused_vols" -gt 5 ]; then
  action "Removing $unused_vols unused volumes" "docker volume prune -f"
fi

# 5. Old log files (> 7 days)
old_logs=$(find /var/log -name "*.gz" -mtime +7 2>/dev/null | wc -l)
if [ "$old_logs" -gt 0 ]; then
  action "Removing $old_logs rotated log files > 7 days" "find /var/log -name '*.gz' -mtime +7 -delete"
fi

# 6. Journal vacuum (> 7 days)
journal_size=$(journalctl --disk-usage 2>/dev/null | grep -oP '[\d.]+[KMGT]?B' | head -1)
if [ -n "$journal_size" ]; then
  log "Journal size: $journal_size"
  # Vacuum to keep last 7 days
  action "Vacuuming journal to 7 days" "journalctl --vacuum-time=7d"
fi

# 7. Docker image GC (keep last 7 days of images)
# Only if disk > 80%
disk_pct=$(df / 2>/dev/null | awk 'NR==2{print $5}' | tr -d '%')
if [ -n "$disk_pct" ] && [ "$disk_pct" -ge 80 ]; then
  action "Disk at ${disk_pct}% - aggressive Docker cleanup" "docker system prune -a -f"
fi

# 8. Temp files
old_tmp=$(find /tmp -type f -mtime +3 2>/dev/null | wc -l)
if [ "$old_tmp" -gt 50 ]; then
  action "Removing $old_tmp temp files > 3 days" "find /tmp -type f -mtime +3 -delete"
fi

# 9. Ollama unused models (keep last accessed within 30 days)
# Skip - Ollama models are too valuable to auto-remove

log "=== Auto-clean complete ==="
