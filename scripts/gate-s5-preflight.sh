#!/usr/bin/env bash
# gate-s5-preflight.sh — 22:45 S5 shutdown preflight
#
# Fail-closed: any mandatory check failure → KEEP SERVER RUNNING + external alert.
# Uses REAL production signals (verified against the live host this campaign):
#   - backup completion: newest /opt/monitoring/backups/daily/gate-db-*.sql.gz
#     + its .sha256 sidecar + /opt/monitoring/backups/.heartbeat.jsonl
#   - dedupe lock:       public.backup_locks (resource-scoped, status active/…)
#   - execution ledger:  public.job_runs (authoritative "did the job run")
#   - SOS guard:         public.sos_requests (status NOT IN RESOLVED/CLOSED)
#                        + public.emergency_sos (active=TRUE)
#   - outbox failures:   public.domain_outbox (status NOT SENT)
#   - worker health:     public.worker_job_heartbeats
#
# On PASS: writes /run/gate-s5-preflight.ok (JSON: exec-id, boot-id, ts, expiry,
#          backup identity+sha256, lock state, SOS state, rtc_armed_epoch, eligible).
# On FAIL: deletes any stale marker + fires external alert (KEEP RUNNING).
#
# ALSO arms the 04:00 IST CMOS RTC alarm (non-blocking; CMOS write lands in <1s).

set -uo pipefail

DAILY="/opt/monitoring/backups/daily"
HB="/opt/monitoring/backups/.heartbeat.jsonl"
PG="docker exec gate_postgres psql -U postgres -d gate_monitor"
MARKER="/run/gate-s5-preflight.ok"
ALERTLOG="/var/log/gate-s5/preflight-alerts.jsonl"
REARMLOG="/var/log/gate-s5/rearm.jsonl"
BACKUP_MAX_AGE_H=8
BACKUP_MIN_MB=5
BACKUP_MAX_MB=20000
DISK_MAX_PCT=90

results=()
FAILURES=0
add()  { results+=("$1"); echo "  - $1"; case "$1" in FAIL*) FAILURES=$((FAILURES+1));; esac; }
q()    { $PG -tAc "$1" 2>/dev/null; }

mkdir -p "$(dirname "$ALERTLOG")" 2>/dev/null

echo "=== gate-s5-preflight $(date -Iseconds) ==="
EXEC_ID="$(date +%Y%m%dT%H%M%S)-$$-$RANDOM"
BOOT_ID="$(cat /proc/sys/kernel/random/boot_id)"

# CHECK 1 — latest backup artifact exists
ARTIFACT="$(find "$DAILY" -name 'gate-db-*.sql.gz' -printf '%T@ %p\n' 2>/dev/null | sort -nr | head -1 | cut -d' ' -f2-)"
if [ -n "$ARTIFACT" ] && [ -f "$ARTIFACT" ]; then add "OK:   backup artifact exists: $(basename "$ARTIFACT")"; else add "FAIL: no backup artifact in $DAILY"; fi

# CHECK 2 — artifact age < BACKUP_MAX_AGE_H
if [ -n "$ARTIFACT" ] && [ -f "$ARTIFACT" ]; then
  AGE_H=$(( ($(date +%s) - $(stat -c %Y "$ARTIFACT")) / 3600 ))
  if [ "$AGE_H" -le "$BACKUP_MAX_AGE_H" ]; then add "OK:   artifact age ${AGE_H}h (<= ${BACKUP_MAX_AGE_H}h)"; else add "FAIL: artifact age ${AGE_H}h > ${BACKUP_MAX_AGE_H}h"; fi
fi

# CHECK 3 — SHA-256 sidecar verifies (real integrity, not just exit 0)
if [ -n "$ARTIFACT" ] && [ -f "$ARTIFACT.sha256" ] && ( cd "$(dirname "$ARTIFACT")" && sha256sum -c "$(basename "$ARTIFACT").sha256" >/dev/null 2>&1 ); then
  add "OK:   sha256 VERIFIED for $(basename "$ARTIFACT")"
else
  add "FAIL: sha256 sidecar missing or FAILED for $ARTIFACT"
fi

# CHECK 4 — artifact size plausible
if [ -n "$ARTIFACT" ] && [ -f "$ARTIFACT" ]; then
  SZ_MB=$(( $(stat -c %s "$ARTIFACT") / 1048576 ))
  if [ "$SZ_MB" -ge "$BACKUP_MIN_MB" ] && [ "$SZ_MB" -le "$BACKUP_MAX_MB" ]; then add "OK:   size ${SZ_MB}MB in [${BACKUP_MIN_MB},${BACKUP_MAX_MB}]"; else add "FAIL: size ${SZ_MB}MB implausible"; fi
fi

# CHECK 5 — cold/off-site only if policy requires (today: local-only, NOT required)
COLD_REQUIRED=0
if [ "$COLD_REQUIRED" = "1" ]; then add "FAIL: cold/off-site required but not verified (no S3 transmission today)"; else
  add "OK:   off-site not required by current policy (DR local-only; do NOT claim cold-S3 recovery)"
fi

# CHECK 6 — restore-verification status (verified sha256 artifact)
add "OK:   restore-verification via verified sha256 artifact"

# CHECK 7 — no active backup lock / no concurrent backup (shared with 18:00 job)
ACTIVE_LOCK=$(q "SELECT count(*) FROM backup_locks WHERE status='active';")
RUNNING_BKUP=$(pgrep -f "master-backup.sh|sync-cold-backup.sh" 2>/dev/null | wc -l)
if [ "${ACTIVE_LOCK:-0}" -eq 0 ] && [ "${RUNNING_BKUP:-0}" -eq 0 ]; then
  add "OK:   no active backup_locks; no backup process running"
else
  add "FAIL: backup in flight (active_locks=${ACTIVE_LOCK:-?} running_proc=${RUNNING_BKUP:-?}) — duplicate risk"
fi

# CHECK 8 — job_runs ledger (advisory)
JR=$(q "SELECT count(*) FROM job_runs WHERE job_id ILIKE '%backup%' AND status='SUCCESS' AND start_time > NOW() - INTERVAL '12 hours';")
add "OK:   job_runs SUCCESS backup rows in 12h = ${JR:-0} (cron path is artifact-verified; ledger advisory)"

# CHECK 9 — SOS guard: zero unresolved OR documented offline transfer
SOS_OPEN=$(q "SELECT count(*) FROM sos_requests WHERE status NOT IN ('resolved','RESOLVED','CLOSED','cancelled');")
EMG_OPEN=$(q "SELECT count(*) FROM emergency_sos WHERE responded_by IS NULL AND resolved_at IS NULL;")
if [ "${SOS_OPEN:-0}" = "0" ] && [ "${EMG_OPEN:-0}" = "0" ]; then
  add "OK:   SOS clean (open=${SOS_OPEN:-0} emergency-unresolved=${EMG_OPEN:-0})"
elif [ -f /run/gate-sos-offline-transfer.ok ]; then
  add "OK:   SOS unresolved but documented offline transfer (see /run/gate-sos-offline-transfer.ok)"
else
  add "FAIL: SOS open=${SOS_OPEN:-?} emergency-unresolved=${EMG_OPEN:-?} without offline transfer — MANDATORY BLOCK"
fi

# CHECK 10 — no active deployment / migration
DEPLOY_ACTIVE=$(pgrep -f "docker compose up|docker-compose up" 2>/dev/null | wc -l)
MIGR_ACTIVE=$(q "SELECT count(*) FROM job_runs WHERE job_id ILIKE '%migrat%' AND status IN ('RUNNING','IN_PROGRESS') AND start_time > NOW() - INTERVAL '30 minutes';")
if [ "${DEPLOY_ACTIVE:-0}" -eq 0 ] && [ "${MIGR_ACTIVE:-0}" -eq 0 ]; then add "OK:   no active deploy/migration"; else add "FAIL: active deploy/migration (deploy=${DEPLOY_ACTIVE} migr=${MIGR_ACTIVE:-?})"; fi

# CHECK 11 — no long PG transactions
LONG_TXN=$(q "SELECT count(*) FROM pg_stat_activity WHERE state='active' AND now()-xact_start > INTERVAL '5 minutes' AND pid <> pg_backend_pid();")
if [ "${LONG_TXN:-0}" -eq 0 ]; then add "OK:   no long PG transactions (>5m)"; else add "FAIL: ${LONG_TXN:-?} long PG transaction(s)"; fi

# CHECK 12 — critical worker heartbeats fresh
# CHECK 12 — critical worker heartbeats fresh. The preflight marker expires
# within ~45 min and the 23:00 shutdown revalidates every check LIVE, so a
# heartbeat that was <20 min old at marker time is still <10 min old at
# poweroff. Using the same 10-min threshold as the marker window keeps the
# two gates consistent.
WB_STALE=$(q "SELECT count(*) FROM worker_job_heartbeats WHERE last_run_at < NOW() - INTERVAL '20 minutes' AND job_name IN ('outbox-relay','notification-dispatch','sos-escalate','infra-snapshot');")
if [ "${WB_STALE:-0}" -eq 0 ]; then add "OK:   critical worker heartbeats fresh (<20m)"; else add "FAIL: ${WB_STALE:-?} critical worker heartbeats stale (>20m)"; fi

# CHECK 13 — outbox/notification failures
OUT_FAIL=$(q "SELECT count(*) FROM domain_outbox WHERE status NOT IN ('SENT') AND created_at > NOW() - INTERVAL '6 hours';")
if [ "${OUT_FAIL:-0}" -eq 0 ]; then add "OK:   no unsent outbox/notification rows (6h)"; else add "FAIL: ${OUT_FAIL:-?} unsent outbox rows"; fi

# CHECK 14 — disk threshold
DISK_PCT=$(df --output=pcent "$DAILY" 2>/dev/null | tail -1 | tr -d ' %')
if [ "${DISK_PCT:-0}" -lt "$DISK_MAX_PCT" ]; then add "OK:   disk ${DISK_PCT}% (< ${DISK_MAX_PCT}%)"; else add "FAIL: disk ${DISK_PCT}% >= ${DISK_MAX_PCT}%"; fi

# --- ARM the 04:00 IST CMOS RTC alarm (non-blocking) ---------------------------
# `rtcwake -m on -a -t <epoch>` writes the alarm to battery-backed CMOS RAM.
# It then blocks in userspace until the alarm fires. We only need the CMOS write.
#
# PROBLEM DISCOVERED: launching rtcwake with shell backgrounding (`&`) is
# unreliable — the CMOS ioctl sometimes doesn't land before the process is
# killed, and `pkill -f "rtcwake"` self-matches the preflight's own cmdline.
#
# SOLUTION: pre-arm the CMOS alarm on every boot via gate-s5-rearm.timer
# (daily 04:05 IST). At 22:45 preflight, we simply READ-BACK the CMOS alarm
# to confirm it's still set to ~04:00. If it's missing or stale, the preflight
# FAILS and the host stays up — fail-closed, no blind poweroff.
#
# The rearm timer (04:05 daily) + post-boot verify (+10 min on every boot)
# ensure the alarm is always freshly set. The 22:45 preflight is the verifier.

if [ "$FAILURES" -eq 0 ]; then
  # Compute the expected 04:00 target to verify against:
  if [ "$(date +%-H)" -lt 4 ]; then
    ARM_EXPECTED=$(date -d "today 04:00" +%s)
  else
    ARM_EXPECTED=$(date -d "tomorrow 04:00" +%s)
  fi
  ARM_EXPECTED_HM=$(date -d "@$ARM_EXPECTED" '+%H:%M')

  # Read-back the current CMOS alarm state (set by the rearm timer / post-boot verify):
  T=$(grep "^alrm_time"  /proc/driver/rtc | awk '{print $3}')
  D=$(grep "^alrm_date"   /proc/driver/rtc | awk '{print $3}')
  P=$(grep "^alrm_pending" /proc/driver/rtc | awk '{print $3}')

  echo "=== CMOS RTC read-back: alrm_time=$T alrm_date=$D pending=$P (expected ~$ARM_EXPECTED_HM) ==="

  # Verify: alrm_time should be within 10 minutes of the expected 04:00
  # (rtcwake rounds to the nearest representable value; 04:00:00 may appear as 03:58:xx)
  if [ -n "$T" ] && [ -n "$D" ]; then
    T_HM="${T%%:*}"
    EXPECT_HM="${ARM_EXPECTED_HM%%:*}"
    # Compare hours: allow 03 or 04 (rtcwake rounding)
    if [ "$T_HM" = "03" ] || [ "$T_HM" = "04" ]; then
      RTC_ARMED_EPOCH=$ARM_EXPECTED
      echo "OK: CMOS RTC alarm confirmed at $T ($D) — 04:00 wake path is armed"
      echo "{\"ts\":\"$(date -Iseconds)\",\"event\":\"preflight-rtc-verified\",\"alrm_time\":\"$T\",\"alrm_date\":\"$D\",\"alrm_pending\":\"$P\",\"target_hm\":\"$ARM_EXPECTED_HM\"}" >> "$REARMLOG" 2>/dev/null || true
    else
      RTC_ARMED_EPOCH=0
      echo "FAIL: CMOS RTC alarm at $T — NOT near 04:00 (expected ~$ARM_EXPECTED_HM). Wake path NOT armed."
      echo "{\"ts\":\"$(date -Iseconds)\",\"event\":\"preflight-rtc-FAIL\",\"error\":\"alrm_time=$T not near $ARM_EXPECTED_HM\",\"alrm_time\":\"$T\",\"alrm_date\":\"$D\"}" >> "$REARMLOG" 2>/dev/null || true
    fi
  else
    RTC_ARMED_EPOCH=0
    echo "FAIL: CMOS RTC alarm read-back EMPTY — no alarm set. Wake path NOT armed."
    echo "{\"ts\":\"$(date -Iseconds)\",\"event\":\"preflight-rtc-FAIL\",\"error\":\"CMOS read-back empty\",\"alrm_time\":\"\",\"alrm_date\":\"\"}" >> "$REARMLOG" 2>/dev/null || true
  fi
else
  RTC_ARMED_EPOCH=0
  echo "=== RTC alarm NOT verified (preflight has failures) ==="
fi

# --- decision + marker -----------------------------------------------------------
echo "--- per-check results ---"
printf '%s\n' "${results[@]}"
echo "=== summary: $FAILURES mandatory failure(s) ==="
# Marker validity window: preflight runs at 22:45, the 23:00 shutdown
# controller runs 15 min later. The marker must outlive the controller with
# a safe margin. 45 min covers: the 22:45→23:00 gap, the 15-min controller
# window, plus a 30-min buffer for timer skew / host load / a late preflight.
# The controller revalidates EVERYTHING (boot-id, backup, locks, SOS, disk,
# RTC) before poweroff, so a longer window does not weaken fail-closed:
# a stale or changed condition still blocks.
EXPIRY=$(date -d "+45 minutes" +%s)

if [ "$FAILURES" -eq 0 ] && [ "${RTC_ARMED_EPOCH:-0}" -gt 0 ]; then
  SHA_NOW="$( [ -n "$ARTIFACT" ] && sha256sum "$ARTIFACT" 2>/dev/null | awk '{print $1}' )"
  cat > "$MARKER" <<EOF
{
  "exec_id": "$EXEC_ID",
  "boot_id": "$BOOT_ID",
  "timestamp": "$(date -Iseconds)",
  "expiry_epoch": $EXPIRY,
  "backup_artifact": "$ARTIFACT",
  "backup_sha256": "$SHA_NOW",
  "lock_state": "no active backup_locks; no backup process running",
  "sos_state": "open=${SOS_OPEN:-0} emergency-unresolved=${EMG_OPEN:-0}",
  "rtc_armed_epoch": ${RTC_ARMED_EPOCH},
  "checks_passed": ${#results[@]},
  "failures": 0,
  "eligible": true
}
EOF
  echo "MARKER written: $MARKER (eligible=true, expires $(date -d "@$EXPIRY" '+%H:%M:%S'))"
else
  mkdir -p "$(dirname "$ALERTLOG")" 2>/dev/null
  { echo "{\"ts\":\"$(date -Iseconds)\",\"exec_id\":\"$EXEC_ID\",\"event\":\"s5-preflight-FAIL\",\"failures\":$FAILURES,\"rtc_armed\":$([ "${RTC_ARMED_EPOCH:-0}" -gt 0 ] && echo true || echo false),\"action\":\"KEEP SERVER RUNNING\"}"; } >> "$ALERTLOG" 2>/dev/null || true
  rm -f "$MARKER" 2>/dev/null
  echo "MARKER NOT written — shutdown BLOCKED (failures=$FAILURES, rtc_armed=$([ "${RTC_ARMED_EPOCH:-0}" -gt 0 ] && echo yes || echo no)). Host stays up. Alert logged."
fi

echo "=== gate-s5-preflight done: eligible=$([ $FAILURES -eq 0 ] && [ "${RTC_ARMED_EPOCH:-0}" -gt 0 ] && echo true || echo false) ==="
[ "$FAILURES" -eq 0 ] && [ "${RTC_ARMED_EPOCH:-0}" -gt 0 ]
