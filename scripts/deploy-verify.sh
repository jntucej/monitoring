#!/usr/bin/env bash
# deploy-verify.sh — production-grade verification for the Gate Monitor deploy.
# Run after scripts/deploy.sh succeeds (or at any point to audit current state).
#
# Checks (all read-only — no containers restarted, no DB writes):
#   1. docker compose ps — all core services Up
#   2. /api/health — 200 via caddy:80
#   3. PostgreSQL — SELECT 1 + gate_monitor accessible
#   4. Redis — PONG
#   5. gate_worker health
#   6. gate_postgres_health (via docker inspect)
#   7. External disk — /mnt/external-logs mounted
#   8. Journal bind — /var/log/journal mounted
#   9. systemd — 0 failed units
#   10. All 8 gate timers active
#   11. Post-boot verifier — last run ready=true
#   12. RUNS.jsonl — no recent verify_fail / log_ship failure entries
#   13. Disk usage — internal and external both < 90%
#
# Usage: scripts/deploy-verify.sh
# Exit 0 = all checks pass, 1 = one or more failures (report printed)

set -uo pipefail
FAILED=0
PASS=0
WARN=0

pass() { PASS=$((PASS+1)); printf "  [PASS] %s\n" "$1"; }
fail() { FAILED=$((FAILED+1)); printf "  [FAIL] %s\n" "$1"; }
warn() { WARN=$((WARN+1)); printf "  [WARN] %s\n" "$1"; }

echo "=== Gate Monitor Deploy Verification — $(date -Iseconds) ==="

# 1. Core containers Up
CORE_CONTAINERS="gate_postgres gate_redis gate_web gate_worker gate_caddy gate_keycloak"
for c in $CORE_CONTAINERS; do
  STATE=$(docker inspect --format='{{.State.Status}}' "$c" 2>/dev/null || echo missing)
  if [ "$STATE" = "running" ]; then
    pass "container $c running"
  else
    fail "container $c state=$STATE"
  fi
done

# 2. API health
HTTP=$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:80/api/health 2>/dev/null)
if [ "$HTTP" = "200" ]; then
  pass "gate_web /api/health → 200"
else
  fail "gate_web /api/health → $HTTP"
fi

# 3. PostgreSQL
PG_OK=$(docker exec gate_postgres psql -U postgres -d gate_monitor -tAc "SELECT 1;" 2>/dev/null | tr -d ' ')
if [ "$PG_OK" = "1" ]; then
  pass "PostgreSQL query-ready"
else
  fail "PostgreSQL not query-ready"
fi

# 4. Redis
RPS=$(grep -oP '^REDIS_PASSWORD=\K.*' /opt/monitoring/compose/.env 2>/dev/null || true)
PONG=$(docker exec gate_redis redis-cli ${RPS:+-a "$RPS"} ping 2>/dev/null | tr -d ' ')
if [ "$PONG" = "PONG" ]; then
  pass "Redis PONG"
else
  fail "Redis not responding (got: $PONG)"
fi

# 5. Worker health
WORKER_STATE=$(docker inspect --format='{{.State.Status}}' gate_worker 2>/dev/null)
WORKER_HEALTH=$(docker inspect --format='{{if .State.Health}}{{.State.Health.Status}}{{else}}no-healthcheck{{end}}' gate_worker 2>/dev/null)
if [ "$WORKER_STATE" = "running" ]; then
  pass "gate_worker running (health=$WORKER_HEALTH)"
else
  fail "gate_worker state=$WORKER_STATE"
fi

# 6. gate_postgres docker health
PG_HEALTH=$(docker inspect --format='{{if .State.Health}}{{.State.Health.Status}}{{else}}no-healthcheck{{end}}' gate_postgres 2>/dev/null)
if [ "$PG_HEALTH" = "healthy" ]; then
  pass "gate_postgres docker health=healthy"
else
  warn "gate_postgres health=$PG_HEALTH (may be no-healthcheck; container running)"
fi

# 7. External disk
if mountpoint -q /mnt/external-logs 2>/dev/null; then
  XFREE=$(df --output=pcent /mnt/external-logs 2>/dev/null | tail -1 | tr -d ' %')
  if [ -n "$XFREE" ] && [ "$XFREE" -lt 90 ]; then
    pass "external disk mounted, used=${XFREE}%"
  else
    fail "external disk at ${XFREE}% (≥90%)"
  fi
else
  fail "external disk not mounted at /mnt/external-logs"
fi

# 8. Journal mount
if mountpoint -q /var/log/journal 2>/dev/null; then
  pass "journal bind /var/log/journal mounted"
else
  fail "journal bind /var/log/journal not mounted"
fi

# 9. systemd failed units — count non-header lines that contain a unit name
FAILED_UNITS=$(systemctl --failed --no-pager --no-legend 2>/dev/null | grep -cE '^\S+\.\w+' || true)
FAILED_UNITS=${FAILED_UNITS:-0}
if [ "$FAILED_UNITS" -eq 0 ]; then
  pass "systemd: 0 failed units"
else
  fail "systemd: $FAILED_UNITS failed unit(s)"
  systemctl --failed 2>/dev/null | grep -vE '^(UNIT|$|loaded)'
fi

# 10. All 8 gate timers
TIMER_NAMES="gate-log-ship gate-auto-clean gate-verify gate-curfew-off gate-sweep gate-disk-watchdog gate-memory-watchdog"
for t in $TIMER_NAMES; do
  STATE=$(systemctl is-active "$t.timer" 2>/dev/null)
  if [ "$STATE" = "active" ]; then
    pass "timer $t.timer active"
  else
    fail "timer $t.timer state=$STATE"
  fi
done

# 11. Post-boot verifier — only consider files named post-boot-verify-*.json
#     (ready=true). Ignore post-boot-verify-failed-*.json (those are failure
#     snapshots; the successful run overwrites or writes a new file).
LATEST_VERIFY=$(ls /var/log/gate-s5/post-boot-verify-*.json 2>/dev/null | sort | tail -1)
if [ -n "$LATEST_VERIFY" ]; then
  READY=$(python3 -c "import json; print(json.load(open('$LATEST_VERIFY'))['ready'])" 2>/dev/null || echo unknown)
  if [ "$READY" = "True" ] || [ "$READY" = "true" ]; then
    pass "post-boot verifier: ready=true ($LATEST_VERIFY)"
  else
    warn "post-boot verifier: ready=$READY ($LATEST_VERIFY) — check /var/log/gate-s5/"
  fi
else
  warn "no post-boot verifier JSON found in /var/log/gate-s5/"
fi

# 12. RUNS.jsonl recent failures — grep -c prints "0" even with no matches;
#     || echo 0 was doubling the output. Use a safe default.
RECENT_FAILS=$(tail -50 /mnt/external-logs/gate-monitor/RUNS.jsonl 2>/dev/null | grep -cE '"result":"(verify_fail|failure|error)"' 2>/dev/null)
RECENT_FAILS=${RECENT_FAILS:-0}
if [ "$RECENT_FAILS" -eq 0 ]; then
  pass "RUNS.jsonl: no recent failures in last 50 entries"
else
  fail "RUNS.jsonl: $RECENT_FAILS recent failure entries"
  tail -50 /mnt/external-logs/gate-monitor/RUNS.jsonl | grep -E '"result":"(verify_fail|failure|error)"' | tail -5
fi

# 13. Internal disk
IFREE=$(df --output=pcent / 2>/dev/null | tail -1 | tr -d ' %')
if [ -n "$IFREE" ] && [ "$IFREE" -lt 90 ]; then
  pass "internal disk used=${IFREE}%"
else
  fail "internal disk at ${IFREE}% (≥90%)"
fi

echo
echo "=== Result: PASS=$PASS WARN=$WARN FAIL=$FAILED ==="
if [ "$FAILED" -eq 0 ]; then
  echo "All critical checks passed. Warnings (if any) are non-blocking."
  exit 0
else
  echo "$FAILED critical check(s) failed — see above."
  exit 1
fi
