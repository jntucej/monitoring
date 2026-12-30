# Integrity Triggers v2 — Thin Change-Capture Expansion (Sequence Step 3)

Date 2026-12-29. Per the agreed sequence (Tables capability → coverage matrix →
**missing trigger implementation** → detector expansion → reconciliation
verification): the 7 relationship-bearing tables that the Tables capability
exposed as reconcile-only now get thin capture triggers.

## Design (not a blanket sweep)

- One shared function `fn_enqueue_integrity_check()` (replaced, v2) enqueues
  `INTEGRITY_CHECK_REQUIRED` into `domain_outbox` — **enqueue only**, zero
  business logic. Detectors + reconcile still decide what's actually broken.
- Each UPDATE trigger is `WHEN`-scoped to relationship-meaningful columns
  (audit/updated_at/session churn never enqueues).
- Deterministic per-mutation `idempotency_key` (same-second double-fires
  coalesce on the UNIQUE index).
- **New payload field `focus`**: `true` when the row's own id is a reconcile
  entity (timetable_slots→I-14, attendance_records→I-15,
  hostel_room_allotments→I-09, wirings→faculty user via
  `faculty_profiles.user_id`); `false` when the blast radius is wider than the
  row (classes/subjects/class_periods → their issues key on
  students/assignments/attendance records). The consumer (updated) runs a
  full sweep for any `focus:false` row in the batch, scoped reconcile
  otherwise.

## Tables + WHEN columns

| Table | INSERT | UPDATE WHEN | focus |
| --- | --- | --- | --- |
| classes | ✓ | department_id, program, regulation, academic_year, semester, is_active, status | false |
| subjects | ✓ | department_id, is_active, label | false |
| subject_faculty_wirings | ✓ | faculty_id, offering_id, wiring_role, is_active | true* |
| timetable_slots | ✓ | offering_id, section_id, day_of_week, period_no, room_code, is_active | true |
| class_periods | ✓ | class_id, faculty_id, period_no, day_of_week, slot_status, substitute_faculty_id | false |
| attendance_records | ✓ | class_id, period_no, status, direction | true |
| hostel_room_allotments | ✓ | student_id, room_number, block, vacated_at | true |

\* `true` only when `faculty_profiles.user_id` resolves; otherwise the row
enqueues with null entity + full sweep.

## Files

- `database/migrations/20290110000000_integrity_db_triggers_v2.sql` — new
  (applied by the migrate runner on next deploy; NOT applied to prod yet).
- `worker/jobs/integrity_check_consumer.js` — honors `focus` (full-sweep vs
  scoped batch).
- `src/lib/integrity/table-registry.ts` — 7 entries now declare
  `triggerCaptured: true / captureMode: "TRIGGER"` (intent; the Tables API
  still reports the LIVE `pg_trigger` state, so the UI is truthful either way).

## Verification performed (within constraints: no prod writes, no deploys)

- Migration SQL executed in a **rolled-back transaction**: exit 0, no errors;
  prod `pg_trigger` still shows only the original 4 tables (8 triggers) →
  prod state unchanged.
- Entity resolution verified against live schema: `subject_faculty_wirings.faculty_id →
  faculty_profiles.id` (FK) and `faculty_profiles.user_id` exist;
  `subjects` PK is text `code` (handled in the function); `classes` column
  list confirmed before writing the WHEN clause.
- `node --check` consumer JS: clean. `tsc` on all touched TS: 0 errors.
- Offline suite: 12/12 pass.

## Classification

| Item | Status |
| --- | --- |
| v2 migration (7 tables, thin enqueue, focus payload) | **IMPLEMENTED** (validated in rolled-back txn) |
| Consumer `focus` handling (full-sweep vs scoped) | **IMPLEMENTED** (JS-checked) |
| Registry intent flags | **IMPLEMENTED** |
| Live application + end-to-end (psql mutation → outbox → consumer → issue) | **BLOCKED** — needs the pending web+worker deploy (user stop-order still in force) |
| Complaints / curriculum / academic-config triggers | **NOT IMPLEMENTED** — deliberately excluded: no detectors exist for them yet; triggers would enqueue into a consumer that finds nothing. They stay reconcile-only + honest-gap in the coverage matrix (detector expansion is sequence step 4) |
