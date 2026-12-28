#!/bin/bash
# Network Watchdog: Tailscale + Cloudflare tunnel + public origin reachability.
# Exits 0 healthy, non-zero on failure (systemd Restart=always keeps it looping).
set -uo pipefail

TELEGRAM_SCRIPT="/opt/monitoring/compose/scripts/telegram-notify.sh"
LOG_FILE="/var/log/gate-network-watchdog.log"
PUBLIC_URL="${NETWORK_WATCHDOG_URL:-https://campus.ucej.in/}"
CF_DDNS_CONTAINER="cloudflare-ddns"

log() {
  echo "[$(date '+%Y-%m-%d %H:%M:%S')] $1" | tee -a "$LOG_FILE"
}

notify() {
  [ -x "$TELEGRAM_SCRIPT" ] && "$TELEGRAM_SCRIPT" "$1" >/dev/null 2>&1 || true
}

fail=0

# 1. cloudflared tunnel process alive
if ! pgrep -x cloudflared >/dev/null 2>&1; then
  log "ERROR: cloudflared process not running"
  notify "Gate network: cloudflared process is DOWN"
  fail=1
fi

# 2. cloudflared systemd unit active (if the unit exists)
if systemctl list-unit-files cloudflared.service >/dev/null 2>&1; then
  if ! systemctl is-active --quiet cloudflared.service; then
    log "WARN: cloudflared.service not active, attempting restart"
    systemctl restart cloudflared.service 2>/dev/null || true
    fail=1
  fi
fi

# 3. Tailscale connected
if ! tailscale status >/dev/null 2>&1; then
  log "ERROR: tailscale not connected"
  notify "Gate network: Tailscale is DOWN"
  fail=1
fi

# 4. Public origin reachable through the tunnel
code=$(curl -sS -m 15 -o /dev/null -w "%{http_code}" "$PUBLIC_URL" 2>/dev/null || echo 000)
if [ "$code" != "200" ] && [ "$code" != "302" ]; then
  log "ERROR: $PUBLIC_URL returned HTTP $code"
  notify "Gate network: $PUBLIC_URL returned HTTP $code"
  # Try restarting the tunnel as first-line recovery
  systemctl restart cloudflared.service 2>/dev/null || true
  fail=1
fi

# 5. DDNS container healthy (home.ucej.in record freshness)
if [ -n "$CF_DDNS_CONTAINER" ]; then
  state=$(docker inspect -f '{{.State.Status}}' "$CF_DDNS_CONTAINER" 2>/dev/null || echo missing)
  if [ "$state" != "running" ]; then
    log "ERROR: $CF_DDNS_CONTAINER state=$state"
    notify "Gate network: cloudflare-ddns container is $state"
    fail=1
  fi
fi

if [ "$fail" -eq 0 ]; then
  # Healthy: log quietly, no telegram spam
  log "OK: network healthy (tunnel up, tailscale up, origin $code, ddns running)"
fi
exit "$fail"