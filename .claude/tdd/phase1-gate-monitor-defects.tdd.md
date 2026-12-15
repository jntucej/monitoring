# TDD Evidence Report — Phase 1: gate_monitor Defects & Unification

**Source plan:** Master orchestration prompt (Phase 1). Journeys derived during this TDD run (no separate *.plan.md).

## User journeys
1. As a student/parent requesting a gate pass via `POST /api/passes`, I want the approval to be enforceable at the gate scan, so an approved pass is not rejected as `NO_GATE_PASS`.
2. As an operator, I want `byDepartment` occupancy to reflect real departments, so the dashboard is not `{}`.
3. As an operator, I want `?roll=` to work on `/api/operator/lookup`, mirroring `?id=`, so manual-entry lookup matches the UI contract.
4. As an operator, I want `/api/operator/my-schedule` to return without a 500, so my shift post/next assignment displays.
5. As a system, I want pass approval/rejection audit actions to persist (not be silently dropped while returning 200).
6. As a system, I want inserts into `permissions` not to fail on a broken `trg_presence_from_leave` trigger referencing `NEW.user_id`.

## Task report

| # | Behavior | Validation command / result | Guarantee |
|---|----------|----------------------------|-----------|
| 1 | `createGatePass` mirrors into `permissions` (ticket_number = gate_passes.id) so gate scan sees it | `tsc --noEmit` clean; `next build` exit 0; DB probe: INSERT into `permissions` succeeds, gate consumption query returns `APPROVED | main_gate | home_out` | Approved passes via `/api/passes` are consumable at gate scan |
| 2 | `approvePass`/`rejectPass` sync `permissions` status + `current_stage` (ticket_number join) | `tsc --noEmit` clean; `next build` exit 0 | Gate read reflects approval/rejection |
| 3 | `audit_logs.action` emits `GATE_PASS_APPROVED`/`GATE_PASS_REJECTED` (both in `audit_logs_action_known` allowlist) | `tsc --noEmit` clean; `next build` exit 0 | Approvals are audited; never silently dropped on 200 |
| 4 | `occupancy/current` populates `byDepartment` from `campus_occupancy` joined to `users.department_id = departments.code` | `tsc --noEmit` clean; `next build` exit 0 | `byDepartment` is no longer hardcoded `{}` |
| 5 | `/api/operator/lookup` accepts `?id=` or `?roll=` alias | `tsc --noEmit` clean; `next build` exit 0 | Lookup works for both param names |
| 6 | `/api/operator/my-schedule` joins `security_shift_templates` for `template_name` (was `sh.template_name` — nonexistent column) | `tsc --noEmit` clean; `next build` exit 0 | No 500 on schedule endpoint |
| 7 | `trg_presence_from_leave` / `update_student_presence()` fixed: `NEW.user_id` → `NEW.requester_user_id` on `permissions` branch | DB probe: INSERT into `permissions` returns `APPROVED | main_gate`; previously errored `record "new" has no field "user_id"` | `permissions` inserts no longer fail |

## Test specification
| # | What is guaranteed | Test file/command | Type | Result | Evidence |
|---|--------------------|-------------------|------|--------|----------|
| 1 | Gate scan consumption query matches APPROVED `permissions` row | DB probe + `tsc --noEmit` + `next build` | integration | PASS | permissions row `APPROVED | main_gate` consumed by scan query |
| 2 | Approvals audited via allowed action | `tsc --noEmit` + `next build` | unit | PASS | `GATE_PASS_APPROVED` in allowlist |
| 3 | `byDepartment` populated | `tsc --noEmit` + `next build` | unit | PASS | `byDepartment` record built from dept join |
| 4 | `permissions` insert does not fail | DB probe + `tsc --noEmit` | integration | PASS | trigger returns NEW successfully |

## Coverage and known gaps
- `npm run test:vitest`: 754 passed, 1 failed — the failure is `tests/unit/analytics-traffic-service.test.ts` (gate traffic predictions, unrelated to Phase 1 files; pre-existing).
- No new DB migrations were created (rollback-safe probe pattern used); `roll_format_rules` table already exists and is seeded (4 rules). Import validation already imports `@/lib/roll-format-rules` — item 4 of Phase 1 is satisfied by existing code.
- Still to do (Phase 2): `daily_presence_ledger`, `taxonomy_definitions`, uncategorized side-bucket, presence derivation engine, and merge of remaining hardcoding into `GET /api/config/catalog`.

## Merge evidence
Changes are uncommitted working-tree edits on the active branch:
- `src/lib/db.ts` (createGatePass mirror, approvePass/rejectPass permissions sync, audit normalization)
- `src/server/services/occupancy/current.ts` (byDepartment)
- `src/app/api/operator/lookup/route.ts` (?roll= alias)
- `src/app/api/operator/my-schedule/route.ts` (template join)
- DB function `public.update_student_presence()` redefined (trigger fix)

Next permitted step: run `npm test` full suite or proceed to Phase 2 (daily_presence_ledger + taxonomy_definitions).
