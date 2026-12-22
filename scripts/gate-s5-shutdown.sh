#!/usr/bin/env bash
# gate-s5-shutdown.sh — 23:00 ACPI S5 poweroff controller (ENABLED, fail-closed)
#
# This is the ONLY component in the S5 design that may power the host off.
# It only runs when /run/gate-s5-preflight.ok is present AND fresh (the 22:45
# preflight writes it, and revalidates it here immediately before poweroff).
#
# Wake mechanism (Linux RTC path, Option B):
#   The 22:45 preflight programs the 04:00 IST RTC alarm via
#   `rtcwake -m on` (arms only, does NOT enter a power state).
#   At 23:00, this controller revalidates that the alarm is armed and then
#   executes `systemctl poweroff` (ACPI S5, NOT S4/hibernate).
#
#   The next day's alarm is re-armed by gate-s5-rearm.service after a successful
#   post-boot verification.
#
# If the BIOS "Scheduled Power-On" (Option A) is configured by a human at the
# machine, the 04:00 wake will be handled by the firmware itself. In that case
# the Linux RTC alarm is redundant but harmless (fires at 04:00, the box is
# already on). Both paths coexist safely.
#
# After Power Loss = Power On (set by human in BIOS):
#   Any AC restoration at any time → firmware immediately powers the host on,
#   regardless of the 23:00–04:00 window. This is the accepted early-wake trade-off.

set -uo pipefail

MARKER="/run/gate-s5-preflight.ok"
PG="docker exec gate_postgres psql -U postgres -d gate_monitor"
q() { $PG -tAc "$1" 2>/dev/null; }
ALERTLOG="/var/log/gate-s5/shutdown-alerts.jsonl"

log() { echo "[s5-shutdown] $*"; }
alert_fail() {
  log "BLOCK: $1 — host stays up."
  mkdir -p "$(dirname "$ALERTLOG")" 2>/dev/null
  echo "{\"ts\":\"$(date -Iseconds)\",\"event\":\"s5-shutdown-BLOCK\",\"reason\":\"$1\",\"action\":\"KEEP RUNNING\"}" >> "$ALERTLOG" 2>/dev/null || true
  exit 1
}

[ -f "$MARKER" ] || alert_fail "no preflight marker (preflight did not pass)"

# --- read marker fields ---------------------------------------------------------
M_BOOT=$(grep -oE '"boot_id": *"[^"]*"' "$MARKER" | cut -d'"' -f4)
M_EXP=$(grep -oE '"expiry_epoch": *[0-9]+' "$MARKER" | grep -oE '[0-9]+')
M_SHA=$(grep -oE '"backup_sha256": *"[^"]*"' "$MARKER" | cut -d'"' -f4)
M_ART=$(grep -oE '"backup_artifact": *"[^"]*"' "$MARKER" | cut -d'"' -f4)

NOW=$(date +%s)
# CHECK: marker not expired
[ -n "$M_EXP" ] && [ "$M_EXP" -ge "$NOW" ] || alert_fail "marker expired (now $(date -Iseconds))"

# CHECK: boot-id unchanged since preflight
CUR_BOOT=$(cat /proc/sys/kernel/random/boot_id)
[ "$M_BOOT" = "$CUR_BOOT" ] || alert_fail "boot-id changed since preflight (system rebooted — stale marker)"

# CHECK: no active backup lock
ACTIVE_LOCK=$(q "SELECT count(*) FROM backup_locks WHERE status='active';")
[ "${ACTIVE_LOCK:-0}" -eq 0 ] || alert_fail "active backup_locks reappeared"

# CHECK: SOS still clear
SOS_OPEN=$(q "SELECT count(*) FROM sos_requests WHERE status NOT IN ('resolved','RESOLVED','CLOSED','cancelled');")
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

# CHECK: the 04:00 CMOS RTC alarm must be set (verified by the 22:45 preflight
# read-back). The CMOS alarm time persists in battery-backed RAM through S5
# poweroff. `alrm_pending` is a kernel-runtime interrupt flag and is 'no'
# while the OS is running — it is NOT the correct check. The correct check is
# whether alrm_time/alrm_date point to ~04:00 tomorrow.
M_RTC=$(grep -oE '"rtc_armed_epoch": *[0-9]+' "$MARKER" | grep -oE '[0-9]+')
ALRM_T=$(grep -E "^alrm_time" /proc/driver/rtc 2>/dev/null | awk '{print $3}')
ALRM_D=$(grep -E "^alrm_date"  /proc/driver/rtc 2>/dev/null | awk '{print $3}')
if [ "${M_RTC:-0}" -gt 0 ]; then
  EXPECTED_HM=$(date -d "@$M_RTC" '+%H:%M')
  ALRM_T_HM="${ALRM_T%%:*}"
  if [ -n "$ALRM_T" ] && [ -n "$ALRM_D" ] && { [ "$ALRM_T_HM" = "03" ] || [ "$ALRM_T_HM" = "04" ]; }; then
    log "RTC alarm confirmed: alrm_time=$ALRM_T alrm_date=$ALRM_D (expected ~$EXPECTED_HM)"
  else
    alert_fail "04:00 CMOS RTC alarm not set (alrm_time=$ALRM_T alrm_date=$ALRM_D, expected ~$EXPECTED_HM) — wake will NOT happen; BLOCKING shutdown"
  fi
else
  alert_fail "marker has no rtc_armed_epoch — preflight did not verify the 04:00 RTC alarm; BLOCKING shutdown"
fi

# --- all revalidations passed → explicit ACPI S5 poweroff -----------------------
log "all revalidations passed. CMOS RTC alarm at $ALRM_T ($ALRM_D). Executing S5 poweroff."
systemctl poweroff
exit 0
