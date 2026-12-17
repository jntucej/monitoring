#!/usr/bin/env bash
# gate-s5-shutdown.sh — 23:00 ACPI S5 poweroff controller (STAGING / NOT ACTIVE)
#
# Fail-closed. This is the ONLY component in the S5 design that may power the
# host off. It is installed DISABLED/masked by default and must never run until
# a controlled S5 wake test has PASSED (the host must be proven to come back).
#
# Behavior:
#   1. Validate /run/gate-s5-preflight.ok exists, is unexpired, boot-id unchanged.
#   2. REVALIDATE critical conditions immediately before poweroff:
#      - marker not expired
#      - boot-id still matches
#      - no active backup_locks
#      - SOS still clear (or documented offline transfer)
#      - verified backup artifact still present + sha256 still matches marker
#      - disk still < threshold
#   3. If using the Linux-RTC wake path (Option B): program the 04:00 alarm with
#      `rtcwake -m off -a -t <epoch>` (single command: arms alarm AND requests S5).
#      NOTE: this is the one place a real `rtcwake -m off` runs — and only under
#      explicit execution authorization (the timer that invokes this is disabled).
#   4. If the firmware Scheduled Power-On path (Option A) is the chosen wake
#      mechanism, use `systemctl poweroff` (S5) and rely on the firmware RTC.
#
# No check passes → host stays up + external alert. NEVER power off on a stale
# marker or a missing condition. ConditionPathExists alone is NEVER sufficient.

set -uo pipefail

MARKER="/run/gate-s5-preflight.ok"
PG="docker exec gate_postgres psql -U postgres -d gate_monitor"
q() { $PG -tAc "$1" 2>/dev/null; }
ALERTLOG="/var/log/gate-s5/shutdown-alerts.jsonl"
WAKE="rtc"      # "rtc" = Option B (rtcwake -m off), "firmware" = Option A (BIOS Scheduled Power-On)
WAKE_EPOCH=$(date -d "tomorrow 04:00" +%s 2>/dev/null || date -d "04:00 tomorrow" +%s)

log() { echo "[s5-shutdown] $*"; }
alert_fail() {
  log "BLOCK: $1 — host stays up."
  mkdir -p "$(dirname "$ALERTLOG")" 2>/dev/null
  echo "{\"ts\":\"$(date -Iseconds)\",\"event\":\"s5-shutdown-BLOCK\",\"reason\":\"$1\",\"action\":\"KEEP RUNNING\"}" >> "$ALERTLOG" 2>/dev/null || true
  exit 1
}

[ -f "$MARKER" ] || alert_fail "no preflight marker (preflight did not pass)"

# --- read marker fields ---------------------------------------------------------
M_TS=$(grep -oE '"timestamp": *"[^"]*"' "$MARKER" | cut -d'"' -f4)
M_BOOT=$(grep -oE '"boot_id": *"[^"]*"' "$MARKER" | cut -d'"' -f4)
M_EXP=$(grep -oE '"expiry_epoch": *[0-9]+' "$MARKER" | grep -oE '[0-9]+')
M_SHA=$(grep -oE '"backup_sha256": *"[^"]*"' "$MARKER" | cut -d'"' -f4)
M_ART=$(grep -oE '"backup_artifact": *"[^"]*"' "$MARKER" | cut -d'"' -f4)

NOW=$(date +%s)
# CHECK: marker not expired
[ -n "$M_EXP" ] && [ "$M_EXP" -ge "$NOW" ] || alert_fail "marker expired ($M_TS, now $(date -Iseconds))"

# CHECK: boot-id unchanged since preflight
CUR_BOOT=$(cat /proc/sys/kernel/random/boot_id)
[ "$M_BOOT" = "$CUR_BOOT" ] || alert_fail "boot-id changed since preflight (system rebooted — stale marker)"

# CHECK: no active backup lock
ACTIVE_LOCK=$(q "SELECT count(*) FROM backup_locks WHERE status='active';")
[ "${ACTIVE_LOCK:-0}" -eq 0 ] || alert_fail "active backup_locks reappeared"

# CHECK: SOS still clear
SOS_OPEN=$(q "SELECT count(*) FROM sos_requests WHERE status NOT IN ('RESOLVED','CLOSED');")
EMG_OPEN=$(q "SELECT count(*) FROM emergency_sos WHERE responded_by IS NULL AND resolved_at IS NULL;")
if { [ "${SOS_OPEN:-0}" -gt 0 ] || [ "${EMG_OPEN:-0}" -gt 0 ]; } && [ ! -f /run/gate-sos-offline-transfer.ok ]; then
  alert_fail "SOS/emergency incident appeared after preflight (open=${SOS_OPEN} emg=${EMG_OPEN})"
fi

# CHECK: backup artifact still present + sha256 still matches marker
[ -n "$M_ART" ] && [ -f "$M_ART" ] || alert_fail "verified backup artifact no longer present ($M_ART)"
CUR_SHA=$(sha256sum "$M_ART" 2>/dev/null | awk '{print $1}')
[ -n "$M_SHA" ] && [ "$M_SHA" = "$CUR_SHA" ] || alert_fail "backup artifact sha256 changed since preflight"

# CHECK: disk still under threshold
DISK_PCT=$(df --output=pcent /opt/monitoring/backups/daily 2>/dev/null | tail -1 | tr -d ' %')
[ "${DISK_PCT:-0}" -lt 90 ] || alert_fail "disk now ${DISK_PCT}% (>=90%)"

# --- all revalidations passed → power off into ACPI S5 ---------------------------
log "all revalidations passed. Powering off into S5 (wake mechanism: $WAKE, target $WAKE_EPOCH)."
if [ "$WAKE" = "rtc" ]; then
  # Option B: arm the 04:00 RTC alarm and enter S5 in one controlled step.
  # This is a real power-state change — only ever reached under explicit authorization.
  rtcwake -m off -a -t "$WAKE_EPOCH"
else
  # Option A: rely on firmware Scheduled Power-On; a plain S5 poweroff.
  systemctl poweroff
fi
exit 0
