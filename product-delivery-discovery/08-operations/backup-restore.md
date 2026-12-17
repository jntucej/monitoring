# Backup & Restore

**Status:** VERIFIED — strong backup/DR evidence.

## RTO / RPO
- RTO 4 hours; RPO 1 hour (max data-loss window).
  - source: `HANDOVER.md` §3, `RUNBOOK-DR.md`; confidence HIGH, VERIFIED.

## Backup
- Daily logical backup: `pg_dump -Fc` via `/etc/cron.d/gate-backup` → `/mnt/external-logs` (1.9 T mount); runner `scripts/backup-runner.mjs`.
  - source: `docs/PRODUCTION-STACK.md` §11; confidence HIGH.
- Backup frequency: every 6h (cron) with hourly target in `scripts/setup-crons.sh` to close the 1h RPO gap.
  - source: `RUNBOOK-DR.md`; confidence HIGH.
- Offsite S3: `worker/lib/s3-offsite.js`, `OFFSITE_S3_ENABLED` **disabled by default**, AES256 + sha256 metadata.
  - source: `docs/PRODUCTION-STACK.md` §11, `docs/u10-s3-offsite-setup.md`; confidence HIGH.

## Verification + drills
- Verify: `scripts/verify-backup.sh` (`pg_restore --list`), nightly 03:15.
- Restore drill: `scripts/quarterly-restore-drill.sh` (quarterly, <2h) + `scripts/monthly-readable-backup.sh` (monthly).
  - source: `docs/PRODUCTION-STACK.md` §11; confidence HIGH.

## Restore procedure
- Recovery = restore dump into fresh `pgdata` and recreate the stack. No hot standby.
  - source: `docs/PRODUCTION-STACK.md` §11 "DR posture"; confidence HIGH.
- DB policy records: `backup_policies`, `recovery_points` (`is_latest_good`).
  - source: `docs/PRODUCTION-STACK.md` §11; confidence HIGH.
- `backup_payload_column` migration (20271230000011) adds a payload column for backup records.
  - source: migration filename; confidence MEDIUM.

## Gaps
- Offsite backup disabled by default (no verified offsite copy until enabled).
  - source: `docs/PRODUCTION-STACK.md` §11; confidence HIGH.
- No automated rollback / no backup gate in the deploy pipeline (gap #9).
  - source: `docs/PRODUCTION-STACK.md` §13; confidence HIGH.
