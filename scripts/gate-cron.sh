#!/usr/bin/env bash
# gate-cron — single-file replacement for /etc/cron.d/gate-jobs
# All 15 cron-triggered endpoints, one shell invocation each (no line-continuation bugs).
# Base: https://campus.ucej.in (monitor.ucej.in does not resolve; endpoints verified on campus)
# Secret: read from /opt/monitoring/compose/.env CRON_SECRET at runtime (never hard-coded here).
set -euo pipefail
SECRET="$(grep -oP '^CRON_SECRET=\K[0-9a-f]+' /opt/monitoring/compose/.env 2>/dev/null || true)"
[ -n "$SECRET" ] || { echo "FATAL: CRON_SECRET not found" >&2; exit 1; }
B="https://campus.ucej.in/api/cron"
L() { curl -sk -X POST -H "x-cron-secret: $SECRET" "$B/$1" >> /var/log/gate-cron.log 2>&1 && echo "$(date -Is) $1 ok" >> /var/log/gate-cron.log; }

case "$1" in
  audit-rotate) L audit-rotate ;;
  expire-passes) L expire-passes ;;
  sla-breach) L sla-breach ;;
  gate-reconcile) L gate-reconcile ;;
  mess-reconcile) L mess-reconcile ;;
  complaint-triage) L complaint-triage ;;
  exam-eligibility-manifest) L exam-eligibility-manifest ;;
  birthday-check) L birthday-check ;;
  leave-chain) L leave-chain ;;
  audit-chain) L audit-chain ;;
  register-open) L register-open ;;
  faculty-review) L faculty-review ;;
  class-message-release) L class-message-release ;;
  class-issue-aggregation) L class-issue-aggregation ;;
  class-confirmation-prompts) L class-confirmation-prompts ;;
  dispatch-notifications) L dispatch-notifications ;;
  class-reminders) L class-reminders ;;
  *) echo "unknown job: $1" >&2; exit 1 ;;
esac
