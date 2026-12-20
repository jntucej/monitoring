#!/bin/bash
set -euo pipefail

# Read-only external-disk availability watchdog.
MOUNT="${EXTERNAL_DISK_MOUNT:-/mnt/external-logs}"
if ! mountpoint -q "$MOUNT"; then
  echo "CRITICAL: external disk is not mounted at $MOUNT" >&2
  exit 2
fi

if ! timeout 10s stat -f "$MOUNT" >/dev/null; then
  echo "CRITICAL: external disk is not responding at $MOUNT" >&2
  exit 2
fi

df -P "$MOUNT" | awk 'NR==2 {print "external_disk_mount=" $6, "used_pct=" $5, "free_pct=" (100 - int($5))}'
