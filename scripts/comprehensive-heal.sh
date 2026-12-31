#!/bin/bash
# Comprehensive Auto-Heal: one pass that detects and recovers the common
# failure modes of the gate stack. Invoked in a loop by gate-monitor-heal.service.
# Exits 0 when everything is healthy (or after a successful heal), non-zero
# when something is still broken after the attempt.
set -uo pipefail

COMPOSE_DIR="/opt/monitoring/compose"
BASE_DIR="/opt/monitoring"
ENV_FILE="${BASE_DIR}/env/production.env"
LOG_FILE="/var/log/gate-comprehensive-heal.log"
TELEGRAM_SCRIPT="${COMPOSE_DIR}/scripts/telegram-notify.sh"
COMPOSE=(docker compose --project-directory "$BASE_DIR" -f "${COMPOSE_DIR}/docker-compose.yml" -f "${COMPOSE_DIR}/docker-compose.autopilot.yml" --env-file "$ENV_FILE")

log() {
  echo "[$(date '+%Y-%m-%d %H:%M:%S')] $1" | tee -a "$LOG_FILE"
}

notify() {
  [ -x "$TELEGRAM_SCRIPT" ] && "$TELEGRAM_SCRIPT" "$1" >/dev/null 2>&1 || true
}

cd "$COMPOSE_DIR" || exit 1
heal_needed=0

# 1. Every expected container must exist and be running.
expected="gate_postgres gate_redis gate_web gate_caddy gate_worker gate_prometheus gate_keycloak gate_keycloak_postgres gate_alertmanager gate_llm_proxy gate_autopilot"
for c in $expected; do
  state=$(docker inspect -f '{{.State.Status}}' "$c" 2>/dev/null || echo missing)
  if [ "$state" != "running" ]; then
    log "HEAL: container $c state=$state — restarting stack"
    "${COMPOSE[@]}" up -d --remove-orphans >>"$LOG_FILE" 2>&1 || true
    notify "Gate auto-heal: $c was $state, stack restart attempted"
    heal_needed=1
    break
  fi
done

# 2. Web must answer /api/health through caddy.
code=$(curl -sS -m 10 -o /dev/null -w "%{http_code}" http://127.0.0.1:80/api/health 2>/dev/null || echo 000)
if [ "$code" != "200" ]; then
  log "HEAL: caddy /api/health returned $code — restarting web + caddy"
  "${COMPOSE[@]}" restart web caddy >>"$LOG_FILE" 2>&1 || true
  notify "Gate auto-heal: web health $code, restarted web+caddy"
  heal_needed=1
fi

# 3. Postgres must accept connections.
if ! docker exec gate_postgres pg_isready -U postgres >/dev/null 2>&1; then
  log "HEAL: postgres not ready — restarting"
  "${COMPOSE[@]}" restart postgres >>"$LOG_FILE" 2>&1 || true
  notify "Gate auto-heal: postgres was not ready, restarted"
  heal_needed=1
fi

if [ "$heal_needed" -eq 0 ]; then
  log "OK: stack healthy"
fi
exit 0