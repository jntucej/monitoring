# Course Registration Auto-Mapper — Implementation Status

> Grounded in the real schema. Distinguishes **built + committed** from **pending**.
> Last updated after the Part 2 + Part 4 commits.

## What is BUILT (committed)

| Layer | Artifact | Status |
|-------|----------|--------|
| Section/cohort + enrollment model | `class_sections`, `section_memberships`, `course_enrollments` (+ `section_id` FK on existing `course_offerings`) | ✅ migration `20271207000002` |
| Policy-driven credit/cohort rules | `policy_versions` row `course_registration` (min/standard/max credits, section strength, tie-breaker) | ✅ migration `20271207000003` |
| Auto-grouping allocator | `autoGroupRegistration()` — preferred → overflow → least-full section; ENROLLED/WAITLISTED per offering; FCFS+CGPA | ✅ `course-registration.ts` |
| Upload surface | `POST /api/student/registration` — idempotent (`processed_events`), atomic (`withOutboxTransaction`), emits `STUDENT_AUTO_GROUPED` + advisor-review `deadline_watch` | ✅ |
| Soft-state + audit columns | `membership_status`, `removed_at`, `moved_to_section_id`, `change_reason`, `changed_by`; enrollment `dropped_at`; approval `_by` columns | ✅ migration `20271207000004` |
| Safe roster mutation | `dryRunRosterMutation` + `applyRosterMutation` (high-risk needs cleared two-person quorum; bumps catalog cache) | ✅ `course-registration.ts` |
| Roster mutation endpoints | `POST /api/admin/roster/rebalance` (?dryRun=1) + `POST /api/admin/roster/override` | ✅ |
| **Stage 1** advisor approval | `POST /api/faculty/registrations/advise` — PENDING_ADVISOR→PENDING_HOD; mentee-scoped + faculty-delegation fallback | ✅ |
| **Stage 2** HoD approval | `POST /api/hod/registrations/approve` — PENDING_HOD→APPROVED/RETURNED; dept-scoped | ✅ |
| **Stage 3** academic archive | `POST /api/admin/registrations/verify` — completeness check + `academic_verified_by` + `REGISTRATION_ACADEMIC_VERIFIED` outbox | ✅ |
| Prerequisite + standing check | `verifyStudentRegistration` now loads `course_prerequisites` and blocks on unmet prereqs (satisfied by PUBLISHED/LOCKED mark or prior-semester APPROVED registration) | ✅ |
| SLA monitoring | `worker/jobs/deadline_sweep.js` consumes the `registration_advisor_review` watch written at upload | ✅ (existing consumer) |
| Two-person quorum | `governance_matrix` + `StepUpModal` — high-risk roster overrides require `quorumCleared` | ✅ (enforced in `applyRosterMutation`) |

## What is PENDING (not built — needs a decision / a real surface)

| Item | Why it's pending | Blocker |
|------|-----------------|---------|
| PDF/OCR ingestion (`/api/registrations/upload`) | ✅ `POST /api/student/registration/upload` runs the real M2→M3 pipeline (`createAiRuntime().runDocumentPipeline`, reusing `model_runtime/ocr.py`), stores the original (S3/R2 + SHA-256), idempotent, flags low-confidence OCR rows + H.T. No mismatch. Structured output feeds the existing registration surface. |
| H.T. No mismatch quarantine + registration-window check | ✅ Both now built. H.T. No mismatch flagged by upload route. Registration window enforced via `getRegistrationRulesFull()` + `isRegistrationOpen()` in the upload route — reads `registration_window` (opens_at/closes_at) from the ACTIVE `course_registration` policy_versions row; 409 when closed, permissive (always open) when no window is set. |
| Prerequisite + standing + duplicate-course rule checks | ✅ Done: prereqs evaluated against `course_prerequisites` + PUBLISHED/LOCKED marks + prior APPROVED registrations. Standing gate added: `student_details.academic_status` DEBARRED/SUSPENDED → hard block; `resolveAttendanceVerdict()` hallTicketLocked → warning. |
| Downstream provisioning consumer | ✅ `worker/jobs/registration_provisioning.js` (60s cron, registered in `worker/index.mjs`) claims `REGISTRATION_ACADEMIC_VERIFIED` / `STUDENT_AUTO_GROUPED` / `STUDENT_ROSTER_MUTATED` via FOR UPDATE SKIP LOCKED, provisions `student_details.year/section` so faculty roll-call / lab-batch / attendance views stay consistent. | — |
| 4-way retention copy (HoD/advisor/student/office) | ✅ `registration_retention_copies` table (migration `20271222000001`) + `insertRetentionCopies()` in `registration-retention.ts`. The verify route writes HoD (from `users.department_id → hod`), advisor (from `mentee_assignments`), student, and academic-office copies atomically inside `withOutboxTransaction`. Retain-until read from `retention_policy_rules` or 8-yr JNTUH default. |
| Registration-window check | ✅ Built via `getRegistrationRulesFull()` + `isRegistrationOpen()` in the upload route — 409 when closed. |

## Verification

- tsc clean for all new/changed files.
- Live: all 5 new routes return `401` (auth guard active), no compile errors in the server log.
- Migrations are additive + idempotent; the live `student_course_registrations` status enum already covers `PENDING_ADVISOR`/`PENDING_HOD`/`APPROVED`/`REJECTED`/`RETURNED`.

## Files

```
src/server/services/autonomous/course-registration.ts   (allocator + safe-mutation service)
src/app/api/student/registration/route.ts               (upload surface)
src/app/api/faculty/registrations/advise/route.ts       (stage 1)
src/app/api/hod/registrations/approve/route.ts          (stage 2)
src/app/api/admin/registrations/verify/route.ts          (stage 3)
src/app/api/admin/roster/rebalance/route.ts             (safe mutation, dry-run capable)
src/app/api/admin/roster/override/route.ts              (high-risk override, quorum-gated)
database/migrations/202712070000{02,03,04}_*.sql        (schema + policy seed + audit columns)
```
