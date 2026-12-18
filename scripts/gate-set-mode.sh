#!/usr/bin/env bash
# gate-set-mode.sh — nightly power schedule for the Gate Monitor stack.
# OFF (23:00): stop app containers (web/caddy/worker/llm-proxy/cloudflared),
#              keep postgres + redis running for data integrity.
# ON  (04:00): ensure postgres+redis up, then start all app containers.
# All ops go through the production compose project at /opt/monitoring/compose.
# Uses `docker start/stop` (lightweight, no OOM) instead of `docker compose up -d`
# for the app services — containers are already created from the first boot.
set -uo pipefail
LOG=/var/log/gate-set-mode.log

log() { echo "[$(date '+%Y-%m-%d %H:%M:%S')] $*" | tee -a "$LOG"; }

case "$1" in
  OFF|off)
    log "OFF: stopping app containers"
    docker stop gate_web gate_caddy gate_worker gate_llm_proxy 2>&1 | tee -a "$LOG"
    docker stop gate_cloudflared 2>/dev/null || true
    log "OFF: done (postgres + redis kept running)"
    ;;
  ON|on)
    log "ON: ensuring postgres + redis"
    (cd /opt/monitoring/compose && docker compose up -d postgres redis >> "$LOG" 2>&1)
    for i in $(seq 1 20); do
      docker exec gate_postgres pg_isready -q 2>/dev/null && break
      sleep 2
    done
    log "ON: starting app containers"
    docker start gate_web gate_caddy gate_worker gate_llm_proxy 2>&1 | tee -a "$LOG"
    docker start gate_cloudflared 2>/dev/null || true
    log "ON: done"
    ;;
  CURFEW|OPEN|MAINTENANCE)
    log "$1 (legacy gate-mode keyword) — no longer a power op, ignoring"
    ;;
  *)
    log "unknown command: $1 (expected OFF/ON)"
    exit 1
    ;;
esac
exit 0
