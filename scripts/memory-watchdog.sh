#!/bin/bash
set -euo pipefail

# Read-only memory watchdog. It reports host memory and running container
# memory; it never restarts or kills processes automatically.
WARN_PCT="${MEMORY_WATCHDOG_WARN_PCT:-90}"
used_pct=$(free | awk '/^Mem:/ { if ($2>0) printf "%d", (($2-$7)*100)/$2; else print 0 }')
used_pct=${used_pct:-0}
printf 'memory_used_pct=%s\n' "$used_pct"
if (( used_pct >= WARN_PCT )); then
  printf 'WARNING: memory usage is %s%%\n' "$used_pct" >&2
  exit 1
fi
exit 0
