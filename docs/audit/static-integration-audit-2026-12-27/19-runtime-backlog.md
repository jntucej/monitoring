# 19 — Runtime Verification Backlog (consolidated)

What static inspection **cannot** establish and must be proven at runtime. Consolidated from the §RUNTIME_REQUIRED sections of the 6 completed packages; INTG appended at integration.



## WP-ATTEND (source: wp-attendance.md)
## 5. RUNTIME_REQUIRED backlog

1. Whether `attendance_disputes` CHECK/UNIQUE constraints are actually enforced for the missed-scan path (static: guaranteed fail; live error code unknown) — ATT-03.
2. `attendance_daily` trigger firing under migration order and whether the 30-day backfill (`20271230000016`) has ever run in this deployment.
3. In-memory session-store behavior under multiple Next.js instances / serverless replicas (TC-ATT-17) — session loss, double-close races.
4. `domain_outbox` consumers: does anything process `ATTENDANCE_LOCKED*` / `HALL_TICKET_UNLOCKED` into the hall-ticket engine? (grep `domain_outbox` consumers outside writes was not exhaustively traced in this package.)
5. Supabase client table parity for W15/W18 (`attendance_records`, `movement_logs`, `gates` relation, `employee_details`) — raw-pg and Supabase may point at different schemas.
6. Rate-limit store persistence and `withApiChain` defaults (CSRF/trusted-header application per route flag) in production.
7. Notification fan-out (absence leaves, guardian alerts, cancel notifications) delivery and dedupe — fire-and-forget paths.
8. RLS policies on `attendance_disputes` (student-own vs admin) interaction with app-level role guards — policy `attendance_disputes_admin` uses `is_admin_self()`; verify GUC context matches `withTransaction` usage.
9. Real data volume: `attendance_records` unbounded GET (W15) and unbounded dispute-list queries (LIMITs present but no pagination).


## WP-GATE (source: wp-gate-security.md)
## 5. RUNTIME_REQUIRED backlog

1. Verify `public.device_user_mappings` exists in the live DB (GATE-03) and backfill its DDL into a migration.
2. Execute a device replace against a staging DB to confirm the `uq_gate_devices_gate_kind` violation (GATE-04), then apply the partial-index migration.
3. Confirm `DEVICE_PUSH_SECRET`/`INTERNAL_MW_SECRET` are set in every deployment; add a boot-time assertion (GATE-02).
4. Run TC-GATE-04/09 as regression tests once the fixes land (replay dedup + correction RBAC).
5. Confirm `process_location_scan` RPC behavior for `is_manual=true` corrections (index excludes manual rows — verify correction flow still dedups).
6. Confirm `student_curfew_scores` writer (curfew endpoint reads only; no writer found in this package — locate it, likely a scheduled job outside WP-GATE scope).
7. Mock-only vitest: not executed (gate flows require Postgres + RPCs; a server-free unit test of `correctScan` scoping would be safe and is recommended as a follow-up).


## WP-SCHED (source: wp-scheduling-time.md)
## 6. RUNTIME_REQUIRED backlog

1. Confirm the deployed Postgres `TimeZone` (affects `CURRENT_DATE` in take/lock, duty-instance `date+time` casts, `from_ts::date` in HOD alerts). Static: not pinned anywhere in repo (no `TZ`/`timezone` in compose/env files found).
2. Execute TC-SCHED-01/04/05/07/08/11/17: seed schedules, run boundary calls with mocked or shifted host clock, record actual gate/shift/attendance behavior.
3. Verify whether a second host crontab (outside `scripts/setup-crons.sh`) triggers the unregistered `/api/cron/*` routes (SCH-05); check `system_admin/scheduled-jobs` UI state in prod.
4. Confirm `DEADLINE_TICKER_ENABLED` etc. are unset in prod env (proving SCHED-01 orphan impact) — read-only env inspection.
5. Confirm `worker` service in compose actually runs `worker/index.mjs` (package.json:13-14) and whether any supervisor imports `src/workers/*`.
6. Timezone-boundary soak: run take/session-close/duty generator at 00:00–05:30 IST against a UTC container (Docker `TZ=UTC`) and diff `attendance_records.date` vs IST expectation.


## WP-PASS (source: wp-passes-qr-guardian.md)
## 5. RUNTIME_REQUIRED backlog
1. Confirm F-P1-01 against a live DB: `SELECT column_name FROM information_schema.columns WHERE table_name='visitor_passes'` (gate_id vs location_id) and `SELECT * FROM location_visitor_token_pools LIMIT 1`; exercise visitor-passes POST→validate→scan end-to-end.
2. Confirm RLS behavior of `vp_select_staff` under an app role post-rename (policy subquery references `users.gate_id`).
3. Reproduce batch-verify 500 (TC-PASS-20) — deterministic from DDL but needs one live call.
4. Confirm `pass_feedback` absence (`\dt pass_feedback`) and whether `ON CONFLICT (pass_id)` ever matched a constraint.
5. Verify `permission_requests` vs `permissions` split: passes/[passId]/status reads `permission_requests` — confirm which table the UI's pass ids actually live in.
6. Measure 2-seg token replay window behavior (TC-PASS-08/09) including nonce-drain across two gate clients.
7. Confirm legacy `location_passes` never marked used on scan (TC-PASS-11) by observing used_at after an OUT scan.
8. Overstay: check whether any nightly job outside this package flags `visitor_passes` overruns (W34 only found `visitor_logs`).
9. Cron token check: is /api/cron/leave-chain actually scheduled (requireCronAuth + cron-auth config).


## WP-AUTHZ (source: wp-roles-security.md)
## 6. RUNTIME_REQUIRED backlog

1. Reproduce AUTHZ-01: create admin→student `admin` delegation, hit one default-gated `/api/admin/*` route; confirm 200 + audit `delegationId`.
2. Execute TC-AUTHZ-05/07 (IDOR + stale OTP) against seeded guardian fixtures; confirm 200 pre-fix.
3. AUTHZ-03: `domain="users"` unknown-table call by principal; confirm silent no-op + audit; then `routing_policies` quorum bypass with a non-matrix key.
4. Register one test client row to demonstrate AUTHZ-04 cross-role dashboard leak (student → `principal.get_dashboard`), then apply the deny-unknown-prefix fix and re-run.
5. Confirm `assertFreshStepUp` wiring difference: publish-or-rollback (decorative token) vs lockdown PATCH/DELETE (real step-up) — verify 401 STEP_UP_REQUIRED on the latter with a stale session.
6. Verify vitest suites mock Postgres and run side-effect-free before using them as evidence for delegation/CSRF claims (per package rule; not executed in this audit).


## WP-UI (browser-level) (source: wp-frontend-wiring.md)
## 6. RUNTIME_REQUIRED backlog (browser-level)

Every item in §5 requires a live browser + authenticated session per role; none can be closed statically. Highest-value browser verifications:
1. **TC-UI-01/02** — confirm the Principal/VP FloatingAgent Inbox actually crashes (React error boundary) or renders empty; capture console + network for `GET /api/executive/ai/inbox` (expect 200 with `data.items`, UI reads `data.data.items`).
2. **TC-UI-04** — reproduce fail-open freeze status under a real active lockdown (security-safety).
3. **TC-UI-12** — confirm the sysadmin attendance infinite fetch loop and 429 storm in devtools.
4. **TC-UI-17** — regression control: family surface should pass (correct envelope) and prove the fix direction (unwrapping) is what other surfaces need.
5. **TC-UI-03** — verify the real `POST /api/parents/me/consent` persists, to size the guardian-consent fix.

All of the above: **RUNTIME_REQUIRED** (browser + per-role session + seeded DB). No static evidence can close them.

---


- WP-INTG runtime items appended at integration.

## WP-INTG (source: wp-crossmodule-db-jobs.md)
## 6. RUNTIME_REQUIRED backlog

1. `psql` live DB: dump DDL of `permissions, gate_passes, location_devices, guardian_relations, student_guardians, duty_roster, system_config, timetable_slots` → new migration (INTG-04/08/09).
2. Live-check `notifications.recipient_type` CHECK and `users.active` column (schema.sql may lag prod).
3. Run `scripts/check-schema-drift.sh` against PROD_DATABASE_URL (scratch replay) — validates all DDL claims above.
4. Execute each of the 18 unregistered cron routes once with CRON_SECRET; confirm 200 + register schedulers.
5. Register a failing outbox event; verify DEAD_LETTER + ops alert lands (after INTG-05 recipient fix).
6. Replay migrations on scratch PG in version order; confirm domain_outbox/deadline_watches/processed_events effective shapes = 0056.
7. Exercise TC-INTG-08/11 (dedupe idempotency) under concurrent kiosk load.
8. Confirm declarative automation_workflows rules actually evaluate (INTG-15).


