#!/bin/bash
# gate-s5-evidence.sh — collect S5 cycle evidence (read-only, safe to run at any point)
# Call it at 04:20 IST (or later) tomorrow to capture all 5 verification points.
# Safe to run now too — it just reports the current state.

set -uo pipefail
OUT="/var/log/gate-s5/evidence-$(date +%Y%m%dT%H%M).txt"
mkdir -p "$(dirname "$OUT")"

{
  echo "============================================================"
  echo " CEJTEST S5 CYCLE EVIDENCE — $(date -Iseconds)"
  echo "============================================================"
  echo
  echo "--- [1] Did the server reach S5 at 23:00? ---"
  echo "boot_id (current): $(cat /proc/sys/kernel/random/boot_id)"
  echo "system uptime:     $(uptime -p)"
  echo "boot epoch:        $(stat -c %Y /proc/sys/kernel/random/boot_id)"
  echo "last login/boot:   $(last -5 2>/dev/null | head -3)"
  echo
  echo "shutdown alerts (blocks / S5 events):"
  cat /var/log/gate-s5/shutdown-alerts.jsonl 2>/dev/null || echo "(none)"
  echo
  echo "preflight alerts:"
  cat /var/log/gate-s5/preflight-alerts.jsonl 2>/dev/null | tail -5 || echo "(none)"
  echo
  echo "marker (if present):"
  cat /run/gate-s5-preflight.ok 2>/dev/null || echo "(no marker — host was up, not shut down, or marker consumed)"
  echo
  echo "--- [2] Did the RTC wake the host at 04:00? ---"
  echo "current RTC state:"
  cat /proc/driver/rtc | grep -E "alrm|pending|batt|rtc_time|rtc_date"
  echo
  echo "rearm log (all entries):"
  cat /var/log/gate-s5/rearm.jsonl 2>/dev/null || echo "(no rearm log yet)"
  echo
  echo "--- [3] Container recovery state ---"
  docker ps --format '{{.Names}}\t{{.Status}}' | sort
  echo
  echo "exited/stopped containers:"
  docker ps -a --filter "status=exited" --format '{{.Names}}\t{{.Status}}' 2>/dev/null || echo "(none)"
  echo
  echo "compose project status:"
  docker compose -f /opt/monitoring/compose/docker-compose.yml ls 2>/dev/null
  echo
  echo "--- [4] 04:05 re-arm state ---"
  echo "CMOS alarm currently set:"
  cat /proc/driver/rtc | grep -E "alrm_time|alrm_date|alrm_pending|batt_status"
  echo
  echo "rearm timer last trigger:"
  systemctl show gate-s5-rearm.timer -p LastTriggerUSec --value 2>/dev/null \
    | xargs -I{} date -d "@(( {} / 1000000 ))" 2>/dev/null || echo "(check systemctl list-timers)"
  systemctl list-timers --all 2>/dev/null | grep -E "gate-s5|gate-post-boot"
  echo
  echo "--- [5] 04:15 post-boot verifier result ---"
  echo "verify JSON (if present):"
  cat /run/gate-post-boot-verify.json 2>/dev/null || echo "(verifier has not run yet in this boot)"
  echo
  echo "verifier timer status:"
  systemctl show gate-post-boot-verify-boot.timer -p LastTriggerUSec --value 2>/dev/null \
    | xargs -I{} date -d "@(( {} / 1000000 ))" 2>/dev/null || echo "(check systemctl list-timers)"
  echo
  echo "service states (post-boot chain):"
  for s in gate-stack gate-monitor-heal gate-boot-recovery gate-crash-recovery gate-post-boot-verify; do
    printf "  %-30s %s\n" "$s" "$(systemctl is-active "$s" 2>&1)"
  done
  echo
  echo "--- [BONUS] EFI After-Power-Loss read-back ---"
  V=/sys/firmware/efi/efivars/AfterPowerLoss-fb3b9ece-4aba-4933-b49d-b4d67d892351
  echo "AfterPowerLoss: $(od -An -tx1 "$V" 2>/dev/null | tr -s ' ')"
  echo "  0x00 = Power Off (stays off on AC restore)"
  echo "  0x01 = Power On  (auto power-on on AC restore) — target, requires physical BIOS write"
  echo
  echo "============================================================"
  echo " SUMMARY"
  echo "============================================================"
  # Point 1
  BOOT_EPOCH=$(stat -c %Y /proc/sys/kernel/random/boot_id)
  UPTIME_H=$(( ( $(date +%s) - BOOT_EPOCH ) / 3600 ))
  if [ "$UPTIME_H" -lt 2 ]; then
    echo "[1] S5 + 04:00 RTC wake: LIKELY (host booted <2h ago — consistent with a 04:00 wake)"
  elif [ "$UPTIME_H" -gt 4 ]; then
    echo "[1] S5 + 04:00 RTC wake: UNCERTAIN (uptime ${UPTIME_H}h — may have missed the 04:00 wake; check alerts)"
  else
    echo "[1] S5 + 04:00 RTC wake: IN PROGRESS OR EARLY (uptime ${UPTIME_H}h)"
  fi
  # Point 3
  RUN=$(docker ps -q | wc -l)
  echo "[3] containers running: $RUN / 23"
  # Point 4
  AT=$(grep "^alrm_time" /proc/driver/rtc | awk '{print $3}')
  AD=$(grep "^alrm_date"  /proc/driver/rtc | awk '{print $3}')
  if [ -n "$AT" ] && { [ "${AT%%:*}" = "03" ] || [ "${AT%%:*}" = "04" ]; }; then
    echo "[4] 04:05 re-arm: CMOS alarm SET (alrm_time=$AT $AD)"
  else
    echo "[4] 04:05 re-arm: CMOS alarm NOT SET (alrm_time='${AT:-empty}')"
  fi
  # Point 5
  if [ -f /run/gate-post-boot-verify.json ]; then
    READY=$(grep -o '"ready": *[a-z]*' /run/gate-post-boot-verify.json | awk '{print $2}')
    echo "[5] 04:15 verifier: ready=$READY"
  else
    echo "[5] 04:15 verifier: has not run yet in this boot"
  fi
} > "$OUT" 2>&1

# Also print to stdout
cat "$OUT"
echo
echo "evidence saved to: $OUT"
