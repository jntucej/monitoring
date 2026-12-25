# Runbook: `extend_disk`

**Alert:** Forecast predicts `disk_free_pct` drops below 5% within ~24h
**Severity:** SEV-2 (forecast, needs approval)
**Runbook URL:** /sysadmin/runbooks#extend_disk
**Auto-response:** Forecaster creates an `extend_disk` operator_actions row
                 (risk: high → requires sysadmin approval).

## What this means
The disk-free forecast model projects the backup volume will hit critical
free-space within the forecast window. This is a *predicted* breach, not yet
an active one — there is time to act before backups start failing.

## Approval path
1. Open `/sysadmin/actions` → pending → find the `extend_disk` row.
2. Review `evidence` (current free %, growth rate, predicted breach time).
3. Approve (two-person quorum if configured) or reject with a note.
4. On approval the action enters the execution queue; the worker performs
   the resize/extend step (or surfaces manual instructions if no auto-exec).

## Manual steps (if auto-exec is disabled or rejected)
```bash
# 1. Confirm current pressure
df -h /opt/monitoring/backups

# 2. Prune old backups (> 7 days, keep 3-day floor)
find /opt/monitoring/backups -name "gate-db-*.sql.gz" -mtime +7 -delete

# 3. Re-check free space
df -h /opt/monitoring/backups

# 4. If still critical, extend the volume at the hypervisor/cloud level,
#    then grow the filesystem:
sudo growpart /dev/sda 1   # adjust device/partition
sudo resize2fs /dev/sda1

# 5. Verify: df -h shows < 80% used; next master-backup.sh run succeeds
bash /opt/monitoring/scripts/master-backup.sh
```

## Rollback
- Rejected forecast: no change; forecaster re-evaluates next cycle.
- Partial extend: re-run `growpart`/`resize2fs` idempotently; no data loss.

## Escalation
- 15 min: sysadmin (approve/reject the forecast action)
- 1 hour: principal + Telegram emergency group
- 4 hours: emergency contact list (see RUNBOOK.md § Contacts)
