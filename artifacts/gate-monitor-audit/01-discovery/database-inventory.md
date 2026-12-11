# Database & Migration Inventory

## Tooling & execution order
- **Runner**: `scripts/migrate.ts` (`npx tsx scripts/migrate.ts [--dry-run]`) — forward-only. Reads `database/migrations/*.sql` in **lexical filename order** (14-digit version prefix = execution order), applies only files matching `^\d{14}_*.sql`, skips `*.down.sql` rollbacks and `_`-prefixed files, records each applied version in `public.schema_migrations (version, filename, checksum)` and **fails on checksum drift** of already-applied files (legacy no-checksum rows trusted). Lines ~100–370 of migrate.ts.
- **CI gates**: `scripts/check-migrations.sh` (replays full chain on scratch DB, enforces unique version prefixes, loads `database/schema.sql` with `ON_ERROR_STOP=1` for drift detection); `scripts/check-schema-drift.sh`, `scripts/verify-db-migrations.ts`, `scripts/regenerate-schema.sh`.
- `database/schema.sql` (1735 lines) = cumulative reference DDL for core tables; `database/bootstrap.sql` + `bootstrap-roles.sql` = role/DB bootstrap; `database/seeds/` = seed data; `database/ops/` = operational SQL.

## Counts
- Forward migrations: **339** (excluding 2 `_legacy_*` no-op marker files and 8 `*.down.sql` rollback files).
- Version range: `20260101000000` (baseline) → `20271225000008`; heaviest waves: 2027-01-31 (60 files, 'zero hardcoding campus OS'), 2027-01-29/30 (institutional subsystem), 2026-12-31 (16 files).
- Rollback coverage: only the newest ~50 migrations have `.down.sql`; the other 339 are forward-only — no automated downgrade path.
- Execution order = pure filename order; no FK/graph scheduling. `schema_migrations` tracks applied state; replay check verifies the whole chain is reproducible.

## Destructive / irreversible migrations
| Migration | Effect |
|---|---|
| `20260101000005_baseline_views.sql` | DROP TABLE system_config (if empty) + drop/recreate students view (baseline bootstrap) |
| `20261019000000_employee_details_optional_metadata.sql` | DROP INDEX employee_details_employee_id_key (metadata made optional) |
| `20261029000000_hardening.sql` | DROP VIEW movement_logs_v |
| `20261030000001_deduplicate_notifications_read_state.sql` | ALTER TABLE notifications DROP COLUMN read + DROP INDEX idx_notif_read |
| `20261030000003_fix_schema_issues.sql` | DROP INDEX users_email_lower_key (constraint reworked) |
| `20261030000004_fix_remaining_schema_issues.sql` | conditional DROP VIEW permission_requests + recreate (alias re-declared; view-only, data safe) |
| `20261030000005_refresh_students_view.sql` | DROP/RECREATE students view |
| `20261112000003_mess_token_unique_and_cleanup.sql` | data dedup: DELETE duplicate mess_tokens + DROP INDEX idx_mess_tokens_code |
| `20261115000003_notification_priority_rank.sql` | DROP INDEX idx_sms_queue_claimable (replaced) |
| `20261216000000_remove_mfa_subsystem.sql` | **irreversible**: DROP TABLE mfa_login_challenges + DROP 4 MFA columns from users + DROP reject_privileged_without_mfa() |
| `20261223000002_config_roles_registry_view.sql` | conditional DROP VIEW config_roles + legacy DROP TABLE config_roles |
| `20261228000000_drop_sso_subsystem.sql` | **irreversible**: DROP TABLE sso_authorization_states, sso_config + DROP users.sso_provider/sso_subject |
| `20261231000002_onboarding_progress_unique.sql` | data wipe: DELETE onboarding_progress rows for `demo-user` + dedup delete |
| `20270204000061_persistence_gap_fill.sql` | DROP TABLE policy_versions (recreated) inside DO block + gap-fill DDL |
| `20270205000063_hod_os_contract.sql` | DELETE FROM attendance_register_locks (reseed); the DROP TABLE statements are commented-out documentation |

**Column-type changes** (data coercion): `20261011000025_audit_action_widen.sql` (audit_logs.action → VARCHAR(100)); `20261026000001_permission_workflow_reconciliation.sql` (scope_id → TEXT USING ::text); `20261027000000_audit_action_canonical.sql` (audit_logs.action → VARCHAR(100)).

**Data deletes in forward migrations** (dedup/cleanup, not full wipes): `20261011000036_sustainability_metric_date_unique.sql`, `20261021000020_rate_limit_buckets.sql`, `20261114000001_student_dashboard_tables.sql` (login_attempts), `20261223000003_security_hardening2.sql` (login_attempts), `20261229000040_gate_passes_qr_unique.sql` (gate_passes dedup), `20270101000002_dedupe_custom_reasons.sql`, `20270205000001_faculty_gatekeeper.sql` (attendance_register_locks).

- No TRUNCATE in any forward migration — all TRUNCATE hits are `REVOKE TRUNCATE` privilege statements (`20261231000014_least_privilege_gate_app_enrollment.sql`, `20270106000001_gate_app_grant_hardening.sql`, `20270112000000_sentinel_surfaced_fixes.sql`).

## Key tables
| Table | Purpose | First created in |
|---|---|---|
| `users` | Auth identity (JWT subject, password hash, session_version; MFA/SSO columns added then dropped) | database/schema.sql:37 |
| `gates` | Gate points (campus entry/exit locations) | database/schema.sql:22 |
| `movement_logs` | In/out movement ledger per user (gate scans) | database/schema.sql:116 |
| `visitor_logs` | Visitor entry/exit records | database/schema.sql:157 |
| `gate_passes` | Pre-authorized pass QR rows (QR, validity, expired status, used_at replay protection) | database/schema.sql:169 |
| `gate_exceptions` | Operator/supervisor exception + security-event decision log (event_type × gate_id) — the production gate-event log that powers analytics traffic | database/migrations/20270131000003_gate_records_control_plane.sql:153 |
| `gate_devices` | Gate hardware telemetry, heartbeat + fault state | 20270131000003_gate_records_control_plane.sql (control plane) |
| `domain_outbox` | Reliable outbox for cross-domain events (autonomy/reliability pattern) | 20270131000056_autonomy_reliability.sql:51 (also recreated in 000059, 000203) |
| `audit_logs` | Audit trail; action widened to VARCHAR(100) | database/schema.sql:290 |
| `access_requests` | Supervisor/admin access-approval workflow rows | 20270131000031_admin_supervisor_ops.sql:21 |
| `enrollment_codes / user_roles` | App enrollment codes + RBAC role assignments | 20261014000005_enrollment_codes_and_user_roles.sql |
| `login_attempts / pin_login_attempts` | Brute-force lockout records | baseline + 20261007000003 |
| `schema_migrations` | Migration bookkeeping (version, filename, checksum) | created by scripts/migrate.ts:103 |
| `campus_occupancy / daily_stats` | Occupancy + daily aggregates for dashboards | database/schema.sql:133,143 |

Total distinct `public.` tables across migrations: ~364 (excluding views).