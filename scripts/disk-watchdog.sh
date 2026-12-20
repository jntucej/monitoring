#!/bin/bash
set -euo pipefail

# Read-only disk watchdog. Alert only on actual low free space.
# The forecast service consumes the current values from this check.
ROOT_MOUNT="${DISK_WATCHDOG_MOUNT:-/}"
WARN_FREE_PCT="${DISK_WATCHDOG_WARN_FREE_PCT:-15}"
CRIT_FREE_PCT="${DISK_WATCHDOG_CRIT_FREE_PCT:-5}"

line=$(df -P "$ROOT_MOUNT" | awk 'NR==2 {print $5, $6}')
used_pct=${line%% *}
mount=${line#* }
used_pct=${used_pct%%%}
free_pct=$((100 - used_pct))

printf 'disk_mount=%s used_pct=%s free_pct=%s\n' "$mount" "$used_pct" "$free_pct"

if (( free_pct <= CRIT_FREE_PCT )); then
  printf 'CRITICAL: disk free space is %s%% on %s\n' "$free_pct" "$mount" >&2
  exit 2
elif (( free_pct <= WARN_FREE_PCT )); then
  printf 'WARNING: disk free space is %s%% on %s\n' "$free_pct" "$mount" >&2
  exit 1
fi
