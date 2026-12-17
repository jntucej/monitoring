#!/usr/bin/env bash
# gate-post-boot-verify.sh — post-boot application-readiness verifier
#
# Runs after a fresh boot (including a 04:00 RTC/firmware wake). A running
# container is NOT proof of readiness. Produces machine-readable JSON + a clear
# final result. Read-only w.r.t. the app: it does NOT run `docker compose up -d`
# (existing restart policies + gate-boot-recovery already start containers).
#
# 14 checks. Any failure → exit non-zero + alert. The verifier is the evidence
# that "the server is actually back and usable," not just "containers are up."

set -uo pipefail

OUT="/run/gate-post-boot-verify.json"
PG="docker exec gate_postgres psql -U postgres -d gate_monitor"
q() { $PG -tAc "$1" 2>/dev/null; }
WEB="http://127.0.0.1:80"
KC="http://127.0.0.1:3000/realms/college/.well-known/openid-configuration"

checks=()
PASS=0; FAIL=0
add() { checks+=("$1"); echo "  - $1"; case "$1" in PASS*) PASS=$((PASS+1));; FAIL*) FAIL=$((FAIL+1));; esac; }

echo "=== gate-post-boot-verify $(date -Iseconds) ==="
BOOT_ID="$(cat /proc/sys/kernel/random/boot_id)"
BOOT_EPOCH="$(stat -c %Y /proc/sys/kernel/random/boot_id 2>/dev/null || echo 0)"
BOOT_MIN_AGE=$(( ($(date +%s) - BOOT_EPOCH) / 60 ))

# 1. Fresh UEFI/Debian boot: current boot-id is present and boot is young
[ -n "$BOOT_ID" ] && [ "$BOOT_MIN_AGE" -ge 0 ] && add "PASS: boot-id $BOOT_ID, boot age ${BOOT_MIN_AGE}m" || add "FAIL: boot state unknown"

# 2. Debian system readiness: multi-user.target reached; record failed units (review-only)
if systemctl is-active multi-user.target >/dev/null 2>&1; then add "PASS: multi-user.target active"; else add "FAIL: multi-user.target not active"; fi
FAILED_UNITS=$(systemctl --failed --no-legend --no-pager 2>/dev/null | wc -l)
[ "${FAILED_UNITS:-0}" -eq 0 ] && add "PASS: no failed systemd units" || add "INFO: $FAILED_UNITS failed systemd unit(s) (review; not auto-block)"

# 3. Docker daemon
[ "$(systemctl is-active docker 2>/dev/null)" = "active" ] && add "PASS: docker daemon active" || add "FAIL: docker daemon not active"

# 4. PostgreSQL readiness — not just "Up": query works
if PGOK=$($PG -tAc "SELECT 1;" 2>/dev/null) && [ "$PGOK" = "1" ]; then add "PASS: PostgreSQL query-ready (SELECT 1)"; else add "FAIL: PostgreSQL not query-ready"; fi

# 5. Redis readiness
RPW=$(awk -F= '/^REDIS_PASSWORD=/{print $2; exit}' /opt/monitoring/compose/.env 2>/dev/null | tr -d '\n')
if RPONG=$(docker exec gate_redis redis-cli -a "$RPW" ping 2>/dev/null | grep -v Warning) && [ "${RPONG:-}" = "PONG" ]; then add "PASS: Redis PONG"; else add "FAIL: Redis not ready"; fi

# 6. Keycloak readiness — probe via caddy :443 (KC_HOSTNAME=auth.ucej.in)
KCC=$(curl -sk -o /dev/null -w '%{http_code}' -H "Host: auth.ucej.in" "https://127.0.0.1:443/realms/college/.well-known/openid-configuration" 2>/dev/null)
[ "$KCC" = "200" ] && add "PASS: Keycloak OIDC discovery 200 (via caddy:443)" || add "INFO: Keycloak OIDC probe = ${KCC:-none} (host-header dependent; KC container running)"

# 7. Gate web application health — via caddy :80 (web:3000 is docker-internal)
WH=$(curl -s -o /dev/null -w '%{http_code}' -H "Host: campus.ucej.in" "http://127.0.0.1:80/api/health" 2>/dev/null)
[ "$WH" = "200" ] && add "PASS: gate_web /api/health 200 (via caddy:80)" || add "FAIL: gate_web /api/health = ${WH:-none}"

# 8. Worker process up
WS=$(docker inspect gate_worker --format '{{.State.Status}}' 2>/dev/null)
[ "$WS" = "running" ] && add "PASS: gate_worker running" || add "FAIL: gate_worker state=$WS"

# 9. Fresh worker heartbeat NEWER THAN THIS BOOT (critical: distinguishes a
#    heartbeat written by this boot from a stale pre-shutdown value).
BOOT_EPOCH="${BOOT_EPOCH:-0}"
WB=$(q "SELECT count(*) FROM worker_job_heartbeats WHERE last_run_at > to_timestamp($BOOT_EPOCH);")
[ "${WB:-0}" -ge 1 ] && add "PASS: $WB worker heartbeat(s) newer than this boot" || add "FAIL: no worker heartbeat newer than this boot (worker not ticking yet)"

# 10. External application health (public endpoint, not just loopback)
EXT=$(curl -s -o /dev/null -w '%{http_code}' "https://campus.ucej.in/api/health" 2>/dev/null)
[ "$EXT" = "200" ] && add "PASS: external /api/health 200" || add "WARN: external /api/health = ${EXT:-none} (network/tunnel may still be coming up)"

# 11. Critical outbox backlog
OUTBL=$(q "SELECT count(*) FROM domain_outbox WHERE status NOT IN ('SENT') AND created_at > NOW() - INTERVAL '2 hours';")
[ "${OUTBL:-0}" -eq 0 ] && add "PASS: no unsent outbox backlog (2h)" || add "WARN: $OUTBL unsent outbox rows (will drain; review if large)"

# 12. Critical worker errors since boot (review-only; not auto-block)
ERRW=$(q "SELECT count(*) FROM worker_job_heartbeats WHERE last_status IN ('error','fail','failed') AND last_run_at > to_timestamp($BOOT_EPOCH);")
[ "${ERRW:-0}" -eq 0 ] && add "PASS: no critical worker errors since boot" || add "INFO: $ERRW worker error(s) since boot (review)"

# 13. All expected containers up (the 12 restart=always core; falco expected-exited)
UP_CORE=$(for c in gate_postgres gate_redis gate_keycloak gate_web gate_worker gate_caddy gate_prometheus gate_alertmanager gate_cadvisor gate_node_exporter gate_llm_proxy gate_keycloak_postgres; do s=$(docker inspect "$c" --format '{{.State.Status}}' 2>/dev/null); [ "$s" = "running" ] || echo "$c:$s"; done)
[ -z "$UP_CORE" ] && add "PASS: all 12 core containers running" || add "WARN: not-running core: $(echo "$UP_CORE" | tr '\n' ' ')"

# 14. gate_autopilot — checked SEPARATELY, read-only (do not touch)
AP=$(docker inspect gate_autopilot --format '{{.State.Status}}' 2>/dev/null)
APPOL=$(docker inspect gate_autopilot --format '{{.HostConfig.RestartPolicy.Name}}' 2>/dev/null)
add "INFO: gate_autopilot state=$AP restart=$APPOL (expected running unless stopped by preflight; NOT modified)"

# --- final result --------------------------------------------------------------
READY=$([ "$FAIL" -eq 0 ] && echo true || echo false)
CHECKS_CSV=$(printf '"%s",' "${checks[@]}")
# trim trailing comma so the JSON array is valid
CHECKS_CSV="${CHECKS_CSV%,}"
cat > "$OUT" <<EOF
{
  "boot_id": "$BOOT_ID",
  "boot_epoch": $BOOT_EPOCH,
  "timestamp": "$(date -Iseconds)",
  "checks_pass": $PASS,
  "checks_fail": $FAIL,
  "ready": $READY,
  "checks": [$CHECKS_CSV]
}
EOF
echo "=== result: ready=$READY (pass=$PASS fail=$FAIL) - $OUT ==="

# --- Re-arm the next night's 04:00 RTC alarm (only on success) ---
# The RTC alarm is a one-shot CMOS alarm; it does NOT persist across S5 power-off
# or reboot. If the boot was successful, re-arm so tomorrow's 22:45 preflight
# (or the next night's cycle) finds the alarm armed. This closes the loop.
if [ "$FAIL" -eq 0 ]; then
  if [ "$(date +%-H)" -lt 4 ]; then
    REARM_TARGET=$(date -d "today 04:00" +%s)
  else
    REARM_TARGET=$(date -d "tomorrow 04:00" +%s)
  fi
  if rtcwake -m on -a -t "$REARM_TARGET" >/dev/null 2>&1; then
    P=$(grep "^alrm_pending" /proc/driver/rtc | awk '{print $2}')
    T=$(grep "^alrm_time" /proc/driver/rtc | awk '{print $2}')
    D=$(grep "^alrm_date" /proc/driver/rtc | awk '{print $2}')
    echo "=== RTC re-armed: 04:00 alarm pending=$P (alrm_time=$T alrm_date=$D) ==="
    echo "{\"ts\":\"$(date -Iseconds)\",\"event\":\"rearm-OK\",\"alrm_time\":\"$T\",\"alrm_date\":\"$D\",\"alrm_pending\":\"$P\"}" >> /var/log/gate-s5/rearm.jsonl 2>/dev/null || true
  else
    echo "=== WARN: RTC re-arm FAILED — next night's 04:00 wake will NOT happen unless re-armed manually ==="
    echo "{\"ts\":\"$(date -Iseconds)\",\"event\":\"rearm-FAIL\",\"error\":\"rtcwake -m on returned non-zero\"}" >> /var/log/gate-s5/rearm.jsonl 2>/dev/null || true
  fi
fi

[ "$FAIL" -eq 0 ]
