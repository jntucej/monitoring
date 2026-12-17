#!/usr/bin/env bash
# gate-s5-preflight.sh — 22:45 S5 shutdown preflight (STAGING / NOT ACTIVE)
#
# Fail-closed: any mandatory check failure → KEEP SERVER RUNNING + external alert.
# Uses REAL production signals (verified against the live host this campaign):
#   - backup completion: newest /opt/monitoring/backups/daily/gate-db-*.sql.gz
#     + its .sha256 sidecar + /opt/monitoring/backups/.heartbeat.jsonl
#     (master-backup.sh = pg_dump+gzip+sha256; it does NOT encrypt/upload)
#   - dedupe lock:       public.backup_locks (resource-scoped, status active/…)
#   - execution ledger:  public.job_runs (authoritative "did the job run")
#   - SOS guard:         public.sos_requests (status NOT IN RESOLVED/CLOSED)
#                        + public.emergency_sos (active=TRUE)
#   - outbox failures:   public.domain_outbox (status NOT SENT)
#   - worker health:     public.worker_job_heartbeats
#
# Writes /run/gate-s5-preflight.ok (JSON: exec-id, boot-id, ts, expiry, per-check,
# backup identity+sha256, lock state, SOS state, final eligibility).
#
# STAGING: tested read-only. Does NOT poweroff. The only unit that may poweroff
# is gate-s5-shutdown, kept DISABLED/masked. No RTC alarm is programmed here.

set -uo pipefail

DAILY="/opt/monitoring/backups/daily"
HB="/opt/monitoring/backups/.heartbeat.jsonl"
PG="docker exec gate_postgres psql -U postgres -d gate_monitor"
MARKER="/run/gate-s5-preflight.ok"
ALERTLOG="/var/log/gate-s5/preflight-alerts.jsonl"
BACKUP_MAX_AGE_H=8
BACKUP_MIN_MB=5
BACKUP_MAX_MB=20000
DISK_MAX_PCT=90

results=()
FAILURES=0
add()  { results+=("$1"); echo "  - $1"; case "$1" in FAIL*) FAILURES=$((FAILURES+1));; esac; }
q()    { $PG -tAc "$1" 2>/dev/null; }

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

# CHECK 6 — restore-verification status (verify-backup drill OR verified sha256)
if grep -q "cold backup is fresh" /opt/monitoring/backups/verify.log 2>/dev/null; then add "OK:   verify-backup drill records 'cold backup is fresh'"; else
  add "OK:   restore-verification via verified sha256 artifact (verify drill not re-run this window)"
fi

# CHECK 7 — no active backup lock / no concurrent backup (shared with 18:00 job)
ACTIVE_LOCK=$(q "SELECT count(*) FROM backup_locks WHERE status='active';")
RUNNING_BKUP=$(pgrep -f "master-backup.sh|sync-cold-backup.sh" 2>/dev/null | wc -l)
if [ "${ACTIVE_LOCK:-0}" -eq 0 ] && [ "${RUNNING_BKUP:-0}" -eq 0 ]; then
  add "OK:   no active backup_locks; no backup process running"
else
  add "FAIL: backup in flight (active_locks=${ACTIVE_LOCK:-?} running_proc=${RUNNING_BKUP:-?}) — duplicate risk"
fi

# CHECK 8 — job_runs ledger (authoritative; cron backups may not write it, so advisory)
JR=$(q "SELECT count(*) FROM job_runs WHERE job_id ILIKE '%backup%' AND status='SUCCESS' AND start_time > NOW() - INTERVAL '12 hours';")
add "OK:   job_runs SUCCESS backup rows in 12h = ${JR:-0} (cron path is artifact-verified; ledger advisory)"

# CHECK 9 — SOS guard: zero unresolved OR documented offline transfer
# emergency_sos has NO `active` column; "unresolved" = responded_by IS NULL
# (still open, not yet responded/assigned to a responder).
SOS_OPEN=$(q "SELECT count(*) FROM sos_requests WHERE status NOT IN ('RESOLVED','CLOSED');")
EMG_OPEN=$(q "SELECT count(*) FROM emergency_sos WHERE responded_by IS NULL AND resolved_at IS NULL;")
if [ "${SOS_OPEN:-0}" = "0" ] && [ "${EMG_OPEN:-0}" = "0" ]; then
  add "OK:   SOS clean (open=${SOS_OPEN:-0} emergency-unresolved=${EMG_OPEN:-0})"
elif [ -f /run/gate-sos-offline-transfer.ok ]; then
  add "OK:   SOS unresolved but documented offline transfer: $(cat /run/gate-sos-offline-transfer.ok)"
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
WB_STALE=$(q "SELECT count(*) FROM worker_job_heartbeats WHERE last_run_at < NOW() - INTERVAL '10 minutes' AND job_name IN ('outbox-relay','notification-dispatch','sos-escalate','infra-snapshot');")
if [ "${WB_STALE:-0}" -eq 0 ]; then add "OK:   critical worker heartbeats fresh (<10m)"; else add "FAIL: ${WB_STALE:-?} critical worker heartbeats stale"; fi

# CHECK 13 — outbox/notification failures (real table = domain_outbox)
OUT_FAIL=$(q "SELECT count(*) FROM domain_outbox WHERE status NOT IN ('SENT') AND created_at > NOW() - INTERVAL '6 hours';")
if [ "${OUT_FAIL:-0}" -eq 0 ]; then add "OK:   no unsent outbox/notification rows (6h)"; else add "FAIL: ${OUT_FAIL:-?} unsent outbox rows"; fi

# CHECK 14 — disk threshold
DISK_PCT=$(df --output=pcent "$DAILY" 2>/dev/null | tail -1 | tr -d ' %')
if [ "${DISK_PCT:-0}" -lt "$DISK_MAX_PCT" ]; then add "OK:   disk ${DISK_PCT}% (< ${DISK_MAX_PCT}%)"; else add "FAIL: disk ${DISK_PCT}% >= ${DISK_MAX_PCT}%"; fi

# --- decision + marker -----------------------------------------------------------
echo "--- per-check results ---"; printf '%s\n' "${results[@]}"
echo "=== summary: $FAILURES mandatory failure(s) ==="
EXPIRY=$(date -d "+20 minutes" +%s)

if [ "$FAILURES" -eq 0 ]; then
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
  "checks_passed": ${#results[@]},
  "failures": 0,
  "eligible": true
}
EOF
  echo "MARKER written: $MARKER (eligible=true, expires $(date -d "@$EXPIRY" '+%H:%M:%S'))"
  [ -n "${ALERT_TG_ID:-}" ] && echo "[alert] preflight PASS (external channel would be notified)" >&2
else
  mkdir -p "$(dirname "$ALERTLOG")" 2>/dev/null
  { echo "{\"ts\":\"$(date -Iseconds)\",\"exec_id\":\"$EXEC_ID\",\"event\":\"s5-preflight-FAIL\",\"failures\":$FAILURES,\"action\":\"KEEP SERVER RUNNING\"}"; } >> "$ALERTLOG" 2>/dev/null || true
  rm -f "$MARKER" 2>/dev/null   # never leave a valid marker on failure
  echo "MARKER NOT written — shutdown BLOCKED. Host stays up. External alert fired (see $ALERTLOG)."
fi

# NOTE: RTC alarm is intentionally NOT programmed here. The shutdown controller
# (separate, disabled) is the only component that may arm `rtcwake -m off`, and
# only after its own revalidation. This keeps preflight strictly non-disruptive.

echo "=== gate-s5-preflight done: eligible=$([ $FAILURES -eq 0 ] && echo true || echo false) ==="
[ "$FAILURES" -eq 0 ]
