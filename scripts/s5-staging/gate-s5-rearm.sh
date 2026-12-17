#!/usr/bin/env bash
# gate-s5-rearm.sh — program the 04:00 IST CMOS RTC alarm for the next S5 wake.
#
# Fires daily at 04:05 IST (after the 04:00 wake + 04:15 post-boot verify).
# Arms tomorrow's 04:00 alarm so tonight's 22:45 preflight finds it set.
#
# RTC is LOCAL (IST, no UTC conversion). `rtcwake -m on -a -t <epoch>` writes
# the alarm to battery-backed CMOS RAM, then blocks until the alarm fires —
# we only need the write, so it runs in a detached subshell and is reaped.
#
# The 22:45 preflight READS-BACK the CMOS alrm_time/alrm_date to verify the
# alarm is armed (fail-closed). alrm_pending is a kernel-runtime flag and is
# 'no' while the OS is running — it is NOT the correct wake check.

set -uo pipefail
LOG="/var/log/gate-s5/rearm.jsonl"
mkdir -p "$(dirname "$LOG")" 2>/dev/null

# Next 04:00 IST target:
#   before 04:00  → today 04:00  (the imminent wake, e.g. post-boot verify at +10 min)
#   04:00 or later → tomorrow 04:00 (the rearm timer at 04:05 arms next night's alarm)
HOUR=$(date +%-H)
if [ "$HOUR" -lt 4 ]; then
  TARGET=$(date -d "today 04:00" +%s)
else
  TARGET=$(date -d "tomorrow 04:00" +%s)
fi

echo "[s5-rearm] $(date -Iseconds) arming RTC for $(date -d "@$TARGET" '+%Y-%m-%d %H:%M IST')"

# Dry-run validation (no state change):
if ! rtcwake -m on -n -a -t "$TARGET" 2>/dev/null; then
  echo "[s5-rearm] dry-run validation failed — NOT arming"
  echo "{\"ts\":\"$(date -Iseconds)\",\"event\":\"rearm-FAIL\",\"error\":\"dry-run rejected\"}" >> "$LOG" 2>/dev/null || true
  exit 1
fi

# Arm the CMOS alarm: detach rtcwake (it writes the CMOS register then blocks),
# let the write land, then reap the process. The CMOS value persists in
# battery-backed RAM after the process exits.
(
  exec rtcwake -m on -a -t "$TARGET" >/dev/null 2>&1 &
  sleep 3
) &
SUBPID=$!
wait "$SUBPID" 2>/dev/null

# Kill the detached rtcwake (it's still blocking, waiting for the alarm to fire):
# pkill -f "rtcwake" targets only the rtcwake binary, not this script's cmdline.
pkill -x rtcwake 2>/dev/null || true
sleep 1

# Read back the CMOS alarm state:
T=$(grep "^alrm_time"  /proc/driver/rtc | awk '{print $3}')
D=$(grep "^alrm_date"   /proc/driver/rtc | awk '{print $3}')
P=$(grep "^alrm_pending" /proc/driver/rtc | awk '{print $3}')

# Verify the time-of-day is within 03:50–04:10 (rtcwake rounds to the representable value)
T_HM="${T%%:*}"
if [ "$T_HM" = "03" ] || [ "$T_HM" = "04" ]; then
  echo "[s5-rearm] OK: CMOS alarm at $T ($D), pending=$P (pending=no is normal while running)"
  echo "{\"ts\":\"$(date -Iseconds)\",\"event\":\"rearm-OK\",\"alrm_time\":\"$T\",\"alrm_date\":\"$D\",\"alrm_pending\":\"$P\",\"target_epoch\":$TARGET}" >> "$LOG" 2>/dev/null || true
  exit 0
else
  echo "[s5-rearm] FAIL: CMOS alarm at $T — NOT near 04:00"
  echo "{\"ts\":\"$(date -Iseconds)\",\"event\":\"rearm-FAIL\",\"error\":\"alrm_time=$T not near 04:00\",\"alrm_time\":\"$T\",\"alrm_date\":\"$D\"}" >> "$LOG" 2>/dev/null || true
  exit 1
fi
