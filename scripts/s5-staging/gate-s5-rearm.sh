#!/usr/bin/env bash
# gate-s5-rearm.sh — after a successful boot, program TONIGHT's 04:00 alarm.
# (The design "re-arms the next night's alarm on the following day." On the first
# night the 22:45 preflight arms it; on subsequent nights, if the preflight was
# skipped or the host rebooted early, this closes the gap. STAGING only.)

set -uo pipefail
# Today's next 04:00 IST (local RTC, so no UTC conversion):
if [ "$(date +%H%M)" -lt 0400 ]; then TARGET=$(date -d "today 04:00" +%s); else TARGET=$(date -d "tomorrow 04:00" +%s); fi
EPOCH=$TARGET
# Non-disruptive validation: -n dry-run first (proves the tool + time math, changes nothing):
if ! rtcwake -m off -n -t "$EPOCH" >/dev/null 2>&1; then
  echo "rearm: dry-run validation failed — not arming"; exit 1
fi
# Arm the one-shot alarm WITHOUT entering a power state. `rtcwake -m on` sets the
# alarm and returns immediately (host stays up) — this is the "program but don't
# power off" form, so the next 22:45 preflight / 23:00 controller finds it armed.
rtcwake -m on -a -t "$EPOCH" || { echo "rearm: failed to arm alarm for $(date -d "@$EPOCH" '+%H:%M')"; exit 1; }
ALRM=$(grep -E "^alrm_time|^alrm_pending" /proc/driver/rtc | tr '\n' ' ')
echo "rearm: 04:00 alarm armed. /proc/driver/rtc: $ALRM"
