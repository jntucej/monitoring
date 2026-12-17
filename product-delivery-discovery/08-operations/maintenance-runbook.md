# Maintenance Runbook

**Status:** VERIFIED — a dedicated "Backup & Maintenance Center" schema + worker jobs + cron schedules.

## Maintenance schema (`20270131000037_backup_and_maintenance_center.sql`, 8 tables)
- `backup_policies`, `backup_executions`, `backup_artifacts`, `backup_manifests`, `backup_locks`, `backup_classifications`, `recovery_points`, `system_maintenance_alerts`.
  - source: CREATE TABLE grep; confidence HIGH.
- `system_maintenance_alerts`: `alert_type`, `severity` (info|warning|critical), `message`, `source` (default `backup-maintenance`), `status` (open|acknowledged|resolved), `details JSONB`.
  - source: same migration; confidence HIGH.

## Scheduled maintenance work
- `backup-maintenance` worker job (30m cadence) — prunes backups.
- `retention-cold-archive` worker job (1h) + `retention_policies` table — cold archival.
- Host cron: `retention`, `audit-rotate`, `mess-finalize`, `mess-no-show-check` in `/etc/cron.d/gate-jobs`.
  - source: `docs/PRODUCTION-STACK.md` §9; confidence HIGH.

## Drills
- Nightly verify-backup (03:15, `scripts/verify-backup.sh` → scratch DB restore drill).
- Quarterly restore drill (first Tuesday 03:00, `scripts/quarterly-restore-drill.sh`; must complete <2h).
- Monthly chaos test (Sunday 02:00, `scripts/monthly-chaos-test.sh`).
  - source: `HANDOVER.md` §3, `RUNBOOK-DR.md`; confidence HIGH.

## Kill switch
- `backup_verify_enabled` + `drill_enabled` rows in `automation_controls` toggle the drills from `/sysadmin/actions`.
  - source: `HANDOVER.md` §6; confidence HIGH.
