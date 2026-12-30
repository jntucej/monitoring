# Why the links are missing — root-cause + gate-chain + how-to-wire

Date 2026-12-29. Read-only diagnosis of the LIVE database (no prod writes, no
deploys). The full detector suite was executed offline against the real schema
via a one-shot probe (SELECTs only). Total live findings: **1,575**.

## 1. The 1,575 findings, grouped and root-caused

| Rule | Sev | Count | Root cause (WHY it's missing) | How it's wired |
| --- | --- | --- | --- | --- |
| I-20 no-attendance-context | low | **1,518** | Enrolled students with **zero** `attendance_records`. The class simply hasn't conducted attendance sessions yet — not a broken link, a not-yet-used feature. | **Not a wire.** Informational; clears itself as sessions are marked. No target. |
| I-10 missing-department-workplace | medium | 24 | 24 faculty have no department (no workplace). | `POST /wire {target:department}` (allowlisted, deterministic) or forward to HOD. |
| I-11 faculty-unassigned | high | 15 | 15 faculty have no active `faculty_assignments` row AND `subject_faculty_wirings` is **0 rows** — curriculum wiring was never built. | **Forward-only** to HOD/Dean (judgment: which subject/class). No deterministic target. |
| I-01 student-without-details | critical | 9 | 9 active students have no `student_details` row (several are QA/smoke-test identities). | `POST /wire {target:department}` or `{target:class-enrollment}` to create the canonical link; test identities → delete instead. |
| I-04 department-identifier-mismatch | medium | 5 | D-022: `classes.department_id` mixes UUID + text code vs `student_details.department` code. | Normalization backfill (admin/sysadmin) — the wire `department` target writes the canonical UUID. |
| I-03 missing-current-enrollment | high | 2 | Enrolled student whose `class_id` dangles / matches no live class. | `POST /wire {target:class-enrollment, classId}`. |
| I-08 stale-outbox-event | medium | 1 | `fgk-attendance-locked-cse-a` (ATTENDANCE_LOCKED) is 30d old, status=SENT but `processed_at IS NULL`. The relay marks SENT without backfilling `processed_at` → the detector counts it stale forever. | **System gap** (not a person link): fix the outbox consumer to stamp `processed_at` on SENT. Flagged for the consumer. |
| I-17 dayscholar-with-active-allocation | low | 1 | A day-scholar (DM/DF) still carries an active hostel allotment / hostel block. | Forward to hostel_manager (release the allotment). |

Net: of 1,575, **1,518 are informational** (I-20). The genuinely actionable
link-missing set is **57** (24+15+9+2+1+… + I-08/I-17), dominated by
unassigned faculty (I-11) and faculty-without-department (I-10).

## 2. The gate-pass chain — why people get `NO_GATE_PASS`

**The table is `permissions`, not `gate_passes`** — `gate_passes` does not
exist; the earlier audit's "gate_passes" is a legacy name and the code has
converged on `permissions`. A gated scan (OUT for home_out/day_pass/exam)
succeeds only if the student has an **APPROVED** `permissions` row with
`now() ∈ [from_date, to_date]` and matching `workflow_type` + gate scope.

Live state (68 rows):
- ESCALATED 29 · CANCELLED 25 · COMPLETED 6 · **APPROVED 5** · PENDING 1 · REJECTED 1 · EXPIRED 1
- Of the 5 APPROVED: 4 belong to one "Demo student" and are all **expired**
  (Oct/Nov 2026 windows); only 1 is currently valid (Campus Admin → 2027-01-01).

**So in effect no live student holds a valid pass** → any pass-requiring scan
returns `403 NO_GATE_PASS`. Two structural causes:
1. **Approval backlog:** 29 ESCALATED rows are stuck — the Step-3 review
   (hostel_manager/warden after Parent clearance) isn't completing, so passes
   never reach APPROVED.
2. **Reader fork:** `src/lib/student-exit-flow.ts` reads `permissions` through
   the **Supabase** client while every other surface uses the Postgres pool.
   If RLS/service-role config differs between the two, the scan-reader can miss
   rows the pool sees → false `NO_GATE_PASS`. This fork should be collapsed.

**How to wire a gate pass** (the missing link = one APPROVED row per student):
- Deterministic: admin inserts an APPROVED `permissions` row with the right
  `workflow_type` + `from_date`/`to_date` + `requester_user_id` (the student).
- Workflow: complete the ESCALATED approvals (warden/hostel_manager/parent
  stages) to flip them to APPROVED.
- **New detector (planned, not built):** `I-21 student-needs-pass-no-active-approval`
  — "a student whose profile/role requires a pass type but has no live APPROVED
  permission." That's the gate-side "missing link" the detectors should surface.

## 3. QA credentials — live login check

Rode the same auth chain the role-scoped inbox uses, against the running build:

| QA identity | Result |
| --- | --- |
| HOD, faculty (qa-1793585308), HOSTEL_MANAGER | **authenticate OK** (token issued) |
| Admin (Admin / ADMIN@123) | **stale password** — INVALID_CREDENTIALS |
| Student (20JJ1A0211 / Student@123) | **stale password** — INVALID_CREDENTIALS |

Both failing users are `auth_provider=email`, active, MFA-off, with a stored
hash — the QA-table passwords simply don't match the live hashes. Role gates
on the running build behaved correctly (`/api/sysadmin/integrity-center` =
403 for HOD/faculty/hostel_manager). All `/api/integrity/*` (inbox/wire/forward/
uncategorized) return **404 on the running build** — expected, they ship with
the pending deploy.

## 4. Classification

| Item | Status |
| --- | --- |
| Read-only root-cause of all 1,575 live findings | **DONE** (table above) |
| Gate-pass chain traced (`permissions`, not `gate_passes`) + why NO_GATE_PASS | **DONE** |
| I-08 outbox `processed_at` gap identified | **DONE** (consumer fix = next) |
| QA credentials verified against live auth | **DONE** (3 OK, 2 stale) |
| I-16/I-17/I-18 hostel detectors | **FIXED** — they referenced columns that don't exist (`hra.status`, `hra.block_id`); now use `vacated_at IS NULL` / `hra.block`. Probe re-ran clean. |
| New detector I-21 (student needs pass, no active approval) | **PLANNED** |
| Collapse the Supabase reader fork in student-exit-flow | **PLANNED** |
| Outbox consumer stamps `processed_at` on SENT (fixes I-08) | **PLANNED** |
| Live end-to-end of inbox/wire/forward | **BLOCKED** on the pending deploy |

## 5. Closed-loop implementation (2026-12-29 evening, follow-up)

Everything below is code-complete; live end-to-end still rides on the deploy.

- **Paste-14 handler mapped, not copied.** The pasted `handleIntegrityCheckRequired`
  targets a different schema (`rule_code`/`owner_role_key`/`missing_fields`/
  `daily_presence_ledger` don't exist here; its `ON CONFLICT` has no arbiter).
  Our existing `reconcileIntegrity` + `integrity_check_consumer` already
  implements the same intent (the relay explicitly excludes
  `INTEGRITY_CHECK_REQUIRED` for the dedicated consumer — no duplicate engine).
- **reconcile upsert fixed** — `ON CONFLICT (rule,entity_type,entity_id)` had no
  matching unique index (the real key is `(rule,entity_type,entity_id,status)`).
  Now SELECT-branch upsert: open-family → re-affirm; RESOLVED → REOPENED;
  none → INSERT. Idempotent (52 rows after two runs, not 104).
- **D-022 confirmed and fixed everywhere**: `departments.id` is the only uuid in
  the chain; `users/student_details/classes/subjects.department*` are all TEXT
  CODES. Fixed: `scopeDepartment` (was coalescing code+uuid → 22P02), HOD
  scoping in scopeClause/inbox/uncategorized (broken `d.id = u.department_id`
  joins), wire `department` target (now writes the code, both sides),
  roster side-bucket dept lookups, table-registry relationship kinds.
- **Routing fix**: I-17/I-18 routed to the removed `warden` role → now
  `hostel_manager` (live role). One stale ledger row re-routed.
- **Baseline reconcile (spec prerequisite #4) run**: 52 open issues persisted,
  routed admin(48)/hod-scoped(2)/sysadmin(1)/hostel_manager(1), `detected_source
  = RECONCILER`, idempotent. The inbox now has real data.
- **Frontend kit (slice 1) built**: `src/components/integrity/` —
  `useIntegrityInbox`/`useUncategorized` + `wireIssue`/`forwardIssue` (CSRF +
  auth headers, cache invalidation), `NeedsWiringPill`, `WiringDrawer`
  (catalog-hydrated Wire Now / Forward), `FieldDetailDrawer` +
  `PressableReadOnlyField` (locked-field inspector with authority chain).
  tsc clean; plugs into any role shell header in one line.

Live ledger state after baseline: `admin 48 · hod 2 · sysadmin 1 · hostel_manager 1` — all valid roles, no ghosts.

