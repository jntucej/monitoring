# Runbook: `escalation`

**Alert:** Forecast predicts `error_rate` reaches 0.02 within ~4 min
**Severity:** SEV-2 (forecast, needs approval)
**Runbook URL:** /sysadmin/runbooks#escalation
**Auto-response:** Forecaster creates an `escalation` operator_actions row
                 (risk: high → requires sysadmin approval).

## What this means
The error-rate forecast projects the API error rate will cross the 0.02
threshold within minutes. This is a *predicted* breach — likely caused by a
deploy regression, a downstream dependency degrading, or a traffic spike.

## Approval path
1. Open `/sysadmin/actions` → pending → find the `escalation` row.
2. Review `evidence` (current error rate, trend, affected endpoints).
3. Approve (two-person quorum if configured) or reject with a note.
4. On approval the action enters the execution queue (escalate to next tier).

## Manual steps (if auto-exec is disabled or rejected)
```bash
# 1. Confirm current error rate
curl -s http://localhost:3000/api/sysadmin/infrastructure | jq '.errorRate'

# 2. Identify failing endpoints
# Open /sysadmin monitoring → API observability; sort by error rate desc

# 3. Check recent deploys
git log --oneline -5

# 4. Check dependent services
docker ps && docker logs gate_web --tail 50 | grep -i error

# 5. If a bad deploy, roll back
docker compose --env-file /opt/monitoring/env/production.env up -d --force-recreate web

# 6. Verify: error rate returns below 0.01; monitor 15 min
```

## Rollback
- Rejected forecast: no change; forecaster re-evaluates next cycle.
- Rolled-back deploy: re-deploy previous image tag if needed.

## Escalation
- 15 min: sysadmin (approve/reject the forecast action)
- 1 hour: principal + Telegram emergency group
- 4 hours: emergency contact list (see RUNBOOK.md § Contacts)
