# WP-ATTEND — Attendance Static Integration Findings

- Date: 2026-12-27
- HEAD at audit start: `c1d1e9d86 docs: external MCP security implementation evidence report` (branch `main`)
- Auditor: WP-ATTEND subagent (static, read-only)
- Status: COMPLETE
- Runtime/test runs: NONE. No app, DB, migration, or test execution. Mock-only unit tests exist at `tests/unit/attendance-intervals.test.ts`, `tests/unit/attendance-session-store.test.ts`, `tests/unit/attendance-unified.test.ts` but were not run (strict no-runtime mode).

Model of record: `attendance_records` (TEXT status, TEXT dedupe_key UNIQUE, `person_id` has NO FK, `class_id` added by migration `20271225000001`) + `movement_logs` (gate/staff) + `worker_attendance_logs` + `attendance_daily` rollup (`20271230000016`, trigger-maintained) + `attendance_disputes` (`20270116000002`, CHECK status IN OPEN/IN_REVIEW/RESOLVED/DISMISSED, UNIQUE(person_id,date,status)) + `attendance_register_locks`/`attendance_amendments` (`20270205000001`) + `attendance_condonations` (`20270131000050`). No `attendance_sessions/entries/exceptions` tables exist (grep over `database/migrations/` → 0 hits). Live class sessions live in an in-memory store (`src/lib/attendance/session-store.ts`), persisted to `attendance_records` on close.

## 1. Wiring matrix

| ID | Surface | Handler file:line | Service/tables | Downstream consumers | Status |
|---|---|---|---|---|---|
| W01 | POST /api/faculty/attendance/take | `faculty/attendance/take/route.ts:27` (export :271) | attendance_records upsert + leave_requests + students notifications | absence notify, HOD leave bridge | VERIFIED_STATIC |
| W02 | GET /api/faculty/attendance/roster | `roster/route.ts:46` (export :195) | classes+student_details+attendance_records+attendance_disputes | faculty roster UI | FAILED_STATIC (unscoped, W02) |
| W03 | PATCH /api/faculty/attendance/roster/[studentId] | `roster/[studentId]/route.ts:37` | attendance_records upsert (meta reason) | attendance_daily trigger | FAILED_STATIC (no class-scope guard) |
| W04 | POST /api/faculty/attendance/confirm | `confirm/route.ts:37` | class_confirmations via `recordConfirmation` | pre-class gate, student notifications | VERIFIED_STATIC |
| W05 | POST /api/faculty/attendance/amend | `amend/route.ts:25` | attendance_amendments + attendance_records + domain_outbox | hall-ticket unlock outbox | FAILED_STATIC (status-case bug, ATT-02) |
| W06 | POST /api/faculty/attendance/lock | `lock/route.ts:25` | attendance_register_locks + outbox | amend eligibility, gatekeeper state | VERIFIED_STATIC (but see ATT-04) |
| W07 | GET /api/faculty/attendance/export | `export/route.ts:~25` | own classes + attendance_records (self-scoped) | CSV | VERIFIED_STATIC |
| W08 | GET /api/faculty/attendance/upcoming | `upcoming/route.ts:166` | timetable feed/class_periods + class_confirmations + schedule_exceptions + class_flexible | command-center confirmed/excluded | VERIFIED_STATIC |
| W09 | GET /api/faculty/attendance/student-disputes | `student-disputes/route.ts:21` | attendance_disputes | faculty review UI | FAILED_STATIC (TIER.OPERATOR excludes faculty, :76) |
| W10 | GET/POST /api/faculty/attendance/session | `session/route.ts:115/:127` | in-memory session-store; persist on close → attendance_records; class_confirmations on cancel | student live view, absence notify | PARTIALLY_VERIFIED (no scope guard on start/close) |
| W11 | GET/POST /api/classes/[id]/attendance | `classes/[id]/attendance/route.ts:20/:52` | attendance_records (no class_id written) | weekly cal, HOD | FAILED_STATIC (no scope guard; GET any role) |
| W12 | GET/POST /api/admin/attendance | `admin/attendance/route.ts:15/:31` | attendance_records | admin register | PARTIALLY_VERIFIED (unvalidated status, ATT-10) |
| W13 | GET roster/summary/calendar/activity | `admin/attendance/*/route.ts` | `src/server/services/attendance-unified.ts` (movement_logs + attendance_records + worker_attendance_logs) | admin dashboard UIs | VERIFIED_STATIC |
| W14 | POST /api/admin/attendance/bulk-import | `bulk-import/route.ts:51` | attendance_records multi-row upsert | attendance_daily trigger | PARTIALLY_VERIFIED (ATT-09) |
| W15 | GET/POST /api/attendance_records | `attendance_records/route.ts:14/:34` | Supabase client read-all; POST writes movement_logs | legacy import | FAILED_STATIC (leak + behavior mismatch, ATT-06/13) |
| W16 | POST check-in / check-out / movement GET / missed-scan | `staff/attendance/{check-in:41,check-out,movement:25,missed-scan:39}` | movement_logs; missed-scan → attendance_disputes (broken schema, ATT-03) | intervals, exceptions | FAILED_STATIC (missed-scan) / VERIFIED (others) |
| W17 | GET /api/staff/attendance-intervals | `attendance-intervals/route.ts:33` | movement_logs → `computePersonAttendance` (`lib/attendance-intervals.ts`) | staff self/admin interval view | VERIFIED_STATIC |
| W18 | GET /api/staff/attendance-exceptions | `attendance-exceptions/route.ts:30` | Supabase users+employee_details+movement_logs | VP exceptions desk UI | FAILED_STATIC (role over-broad, local-timezone logic) |
| W19 | worker attendance GET/POST/DELETE | `workers/attendance/route.ts:63/:88` | worker_attendance_logs | worker pings | PARTIALLY_VERIFIED (self-erase DELETE, ATT-14) |
| W20 | student attendance suite (overview/threshold/heatmap/live/logs/condonation/dispute/root/calendar) | `student/attendance/*/route.ts` | attendance_records self-scoped + attendance_disputes + attendance_condonations + config_exam_eligibility_rules | student dashboards | PARTIALLY_VERIFIED (status-case split, ATT-01) |
| W21 | GET /api/students/weekly-attendance | `weekly-attendance/route.ts:19` | attendance_records (all users) | — | FAILED_STATIC (exposed to student role, ATT-06) |
| W22 | GET /api/students/[id]/attendance | `[id]/attendance/route.ts:19` | attendance_records 30-day agg | professional drill-down | VERIFIED_STATIC |
| W23 | hod attendance-sessions/performance/corrections(+detail/+resolve), hod/classes/[id]/attendance, hod/students/attendance | `hod/attendance*/route.ts` | attendance_daily, class_session_reviews, attendance_records, attendance_disputes | HOD desk | FAILED_STATIC (attendance-sessions, ATT-08) / VERIFIED (rest) |
| W24 | POST /api/attendance/condonation/[id]; GET /api/attendance/hierarchy | `condonation/[id]/route.ts:18`; `hierarchy/route.ts` | attendance_condonations state machine + audit; movement_logs+attendance_records | hall-ticket engine | VERIFIED_STATIC |
| W25 | principal class-attendance / exam candidate-attendance / lms / mess | respective routes | attendance_records (principal counts `status="PRESENT"` JS-side, :82) | leadership dashboards | FAILED_STATIC (case mismatch, ATT-01) |
| W26 | faculty marks submit/publish/correct/import + ai marks/attendance | `faculty/marks/*/route.ts`, `faculty/ai/marks|attendance/execute` | public.marks (separate table); ai-attendance writes attendance_records+attendance_daily within faculty_mission ownership | evaluation chain | VERIFIED_STATIC (see clearance) |
| W27 | UI: faculty take/pre-class/live/period-review/command-center; student dispute/calendar/eligibility/live/history; admin attendance (+bulk-import/hierarchy/policy/reconciliation/rfid-health) | `src/app/faculty/attendance/**`, `src/app/(student)/student/attendance/**`, `src/app/(admin)/admin/attendance/**` | call W01-W14, W18, W20, W23 | — | PARTIALLY_VERIFIED |

## 2. Traces 1–11

**T1 Timetable → attendance session.** VERIFIED_STATIC, with caveat: a scheduled class does NOT auto-generate an attendance context. `upcoming/route.ts:197-316` derives dated slots from the published timetable feed (`buildFeedSlots` + `sessionIdFor(classId, subjectCode, date, periodNo)` at :221) with holiday/cancel exclusions (`loadFeedExclusions`, :207); legacy fallback reads `class_periods` per day_of_week (:317-338). Faculty then start a live session manually (W10) and close persists it (`session/route.ts:39-113`). `attendance_daily` rows are trigger-maintained, not generated from the timetable. Evidence of absence: no cron/worker writing per-schedule attendance sessions (grep `attendance_daily` producers = only trigger + manual `recompute_attendance_daily`).

**T2 Faculty assignment → attendance authorization.** PARTIALLY_VERIFIED. Exact check in `take/route.ts:45-58`: `classes.class_teacher_id = caller OR EXISTS(faculty_assignments … is_active)` else 403. Same ownership check in `lock/route.ts:41-49`; slot-scope check in `confirm/route.ts:68-118` (published timetable `findPublishedFacultyForSlot`, else `class_periods` fallback); AI execute is scoped to `faculty_missions.faculty_id` owner (`ai/attendance/execute/route.ts:~64-70`). NOT guarded: session start/close (client-supplied `facultyId`, default `"u-faculty"`, `session/route.ts:147` — mismatch vs `class_periods` is only `console.warn`, :103-106), roster GET, roster PATCH (roster-membership check only, `roster/[studentId]/route.ts:68-81`), classes/[id] POST.

**T3 Attendance session → student roster.** VERIFIED_STATIC. Authoritative roster join = `classes → student_details(department/year/section) → users(student, ACTIVE)` (`roster/route.ts:84-96`). Live-session rosters are client-supplied student lists (`session/route.ts:131-149`); on close, non-UUID ids (demo s1…s8) are silently skipped (:48). A student missing from a roster is never marked → surfaces as "unmarked" in aggregates (`roster/route.ts:83`) — no error, silent gap.

**T4 Student record → attendance entry lifecycle.** PARTIALLY_VERIFIED. `status` is free TEXT (schema.sql:1260-1276); one row/person/day via `dedupe_key` upsert. Write domains in use: `present/absent` (take, session), `present/absent/late` (classes POST, roster PATCH), `present_online/offline/counted/absent` (bulk-import, admin root default `present_online`), `PRESENT` (amend), `IN/OUT` (presence categorize/harness). There is NO transition guard, no unmarked row type ("unmarked" is the derived absence of a row), and any writer may overwrite any status any time.

**T5 Staff check-in/out → intervals.** VERIFIED_STATIC for the core; FAILED_STATIC for the exception path. check-in writes `movement_logs` direction IN (`check-in/route.ts:78-102`) with duplicate-scan guard (:59-76) and idempotency key (:46-57); intervals are derived at read time by `computePersonAttendance` (`lib/attendance-intervals.ts`, open-IN handling documented :10-25) via `attendance-intervals/route.ts:70-106`. missed-scan → "exception" write targets `attendance_disputes(staff_id,event_type,claimed_time,workplace,supporting_document_url,additional_explanation,requested_by,requested_at)` (`missed-scan/route.ts:74-94`) — none of those columns exist in the table DDL (`20270116000002:8-22`, `person_id NOT NULL`, status CHECK OPEN/IN_REVIEW/RESOLVED/DISMISSED while the route inserts `'submitted'`). This path fails at runtime by static evidence.

**T6 Movement logs → reporting.** VERIFIED_STATIC. `movement_logs` feeds `attendance-unified.ts` (lines 399,509,712,751 — gate movement for staff/students/workers), `/api/attendance/hierarchy` (gate scans + faculty records), admin summary/calendar/roster/activity (W13). Triggers on `movement_logs` write audit + daily stats + occupancy (`20260101000004_baseline_triggers.sql:10-16`).

**T7 Dispute lifecycle.** FAILED_STATIC. Student raises → `student/attendance/dispute/route.ts:39-51` (OPEN, dedupe via UNIQUE(person_id,date,status)). HOD list/detail (`hod/attendance/corrections/{route.ts,[id]}`) → resolve `corrections/[id]/resolve/route.ts:37-58` (RESOLVED/DISMISSED + `recordMutationAudit`). Missing hops: (a) no route transitions to `IN_REVIEW` (grep: only display filters reference it); (b) faculty review surface W09 is unusable by faculty (TIER.OPERATOR = operator/principal/admin/sysadmin, `student-disputes/route.ts:76`); (c) **resolution never updates `attendance_records`** (grep UPDATE attendance_records across hod/ + staff/attendance → 0 hits) — an approved "I was present" dispute still counts the day as absent in every aggregation.

**T8 Amendment → audit.** PARTIALLY_VERIFIED. `amend/route.ts:72-148`: single transaction — `attendance_amendments` row (basis/audit_note/applied_by), credit rows, `amendment_count` bump, `domain_outbox` events `ATTENDANCE_LOCKED_AMENDMENT` + `HALL_TICKET_UNLOCKED`, recompute of student aggregate, hall-ticket threshold read live from `policy_versions.faculty_gatekeeper` (`min_cie_pct`, :113-118). Audit linkage is via `lock_id`/`class_id`/`student_id`/`applied_by`. BUT the credit rows insert `status='PRESENT'` (:86) while the recompute counts `status IN ('present','late')` (:100-104) → the amendment's own effect is invisible to its own math (ATT-02).

**T9 Lock rules.** FAILED_STATIC. `lock/route.ts:56-93` upserts a LOCKED window + idempotent outbox event. Grep `attendance_register_locks` in `src/` → exactly 4 files: lock (write), amend (read gate), state/gatekeeper (read). **No write path (take, classes POST, roster PATCH, bulk-import, admin POST) checks lock status** → a sealed register accepts new/overwritten attendance marks for the whole window server-side, unguarded.

**T10 Bulk import → integrity.** PARTIALLY_VERIFIED. `bulk-import/route.ts:51-119`: status whitelist (:63-71), single-statement multi-row upsert (atomic on conflict), `dedupe_key=studentId-date`. Gaps: no UUID validation (`$::uuid` cast fails whole batch), no date-format validation, no existence check (no FK on `person_id`), duplicate (studentId,date) pairs inside one batch abort the statement (Postgres "cannot affect row a second time"), no per-row error reporting.

**T11 Attendance → reports/analytics.** PARTIALLY_VERIFIED. Source of truth = `attendance_records` (faculty-marked registers), `movement_logs` (gate/staff presence), `worker_attendance_logs` (workforce), `attendance_daily` (class/day rollup consumed by HOD surfaces). Consumers: admin W13, hierarchy, principal W25, student W20, HOD W23, exam candidate-attendance. All consumers fragment on status case: verdict uses `status='PRESENT'` exact, weekly-attendance `='present'`, principal dashboard JS `==="PRESENT"`, heatmap `upper(trim) IN ('PRESENT','IN','P')`, attendance_daily `LOWER()='present'`. One physical row is "present" in some reports and "unmarked" in others.

## 3. Findings

### P0 / P1 (detailed)

`ATT-01 | P0 | FAILED_STATIC | Status-vocabulary fragmentation breaks exam-eligibility verdict`
- Evidence: `src/server/policy/attendance-verdict.ts:69` `COUNT(*) FILTER (WHERE status = 'PRESENT')` (exact uppercase, TEXT column) vs primary writer `faculty/attendance/take/route.ts:25,93` (lowercase `present`/`absent`), `roster/[studentId]/route.ts:87` ("lowercase, matching the bulk writer's status domain"), `classes/[id]/attendance/route.ts:78` (`present/absent/late`). Other exact-`'PRESENT'` readers: `principal/operations/route.ts:61,116`, `student/state/route.ts:134`, `student/dashboard/route.ts:147,166`, `records/me/route.ts:23`, `faculty/state/gatekeeper/route.ts:256`; principal/class-attendance counts JS-side `status==="PRESENT"` (`:82-83`).
- Expected: one canonical status set (or case-insensitive counting everywhere) so the eligibility aggregate counts faculty-marked presents.
- Observed: a student marked present through the standard faculty take flow contributes 0 to `present` in the threshold verdict (`total` DOES count the rows, so pct is understated toward 0), while the same student's heatmap (`upper(trim) IN ('PRESENT','IN','P')`) shows it as present.
- Impact: exam/hall-ticket eligibility and debar verdicts are wrong for the dominant write path; regulated academic decision.
- Recommended correction: define status enum/check on `attendance_records.status`, migrate writers to it, and make every reader normalize (single SQL helper `attendance_status_class(status)`).

`ATT-02 | P1 | FAILED_STATIC | Amendment credit rows invisible to their own recompute`
- Evidence: `amend/route.ts:86` inserts credit rows `status='PRESENT'`, dedupe_key `amend-…` (violating the one-row-per-person-per-day invariant); recompute at :100-104 counts `status IN ('present','late')` over the window → credit rows are excluded from `present` but included in `total`.
- Expected: amending a locked register to credit N periods raises the student's aggregate (and can unlock the hall ticket).
- Observed: `newPct` is computed WITHOUT the credited periods (and is actually pulled DOWN by the inflated total); `HALL_TICKET_UNLOCKED` outbox decision (:121-131) is made on the wrong number; `attendance_daily` trigger (`20271230000016:29-34`, `LOWER(status)='present'`) also never counts the credit.
- Impact: the "self-healing" amendment silently fails; audit row says APPLIED while no aggregate changed; downstream unlock event can carry a wrong `newPct`.
- Recommended correction: write credits in the canonical status, dedupe under the standard `personId-date` key, and recompute with the same canonical counting helper used by reports.

`ATT-03 | P1 | FAILED_STATIC | Staff missed-scan correction path is unsatisfiable SQL`
- Evidence: `staff/attendance/missed-scan/route.ts:58-64,74-94` queries/inserts `attendance_disputes(staff_id, event_type, claimed_time, workplace, supporting_document_url, additional_explanation, status='submitted', requested_by, requested_at)`; table DDL `20270116000002_attendance_disputes.sql:8-22` defines none of those columns; `person_id NOT NULL` is omitted from the INSERT; `status` CHECK allows only OPEN/IN_REVIEW/RESOLVED/DISMISSED (`'submitted'` violates it). No later migration adds staff columns (grep `ADD COLUMN` on attendance_disputes → 0).
- Expected: staff missed-scan creates a reviewable correction without touching historical punches.
- Observed: the endpoint cannot succeed — column-missing error, NOT-NULL violation, and CHECK violation all statically guaranteed.
- Impact: staff exception/correction workflow (trace 5's exception path) is dead; supervisors have no intake for missed scans.
- Recommended correction: add a dedicated `staff_scan_corrections` table (or extend attendance_disputes with a polymorphic actor) and rewrite the route; keep the "never overwrite history" invariant.

`ATT-04 | P1 | FAILED_STATIC | Register lock is advisory: no mutation checks lock status`
- Evidence: grep `attendance_register_locks` in `src/` → only `lock` (write), `amend` (read gate), `state/gatekeeper` (read). `take/route.ts:92-100`, `classes/[id]/attendance/route.ts:84-89`, `roster/[studentId]/route.ts:89-97`, `bulk-import/route.ts:99-107` all upsert `attendance_records` with zero lock-window check.
- Expected: after a LOCKED fortnightly window, marks within `[period_start, period_end]` are blocked or routed to amendments.
- Observed: any faculty can re-mark any day inside a sealed register; only the per-student amend route honors the lock.
- Impact: "sealed" registers are not sealed — aggregates used for gatekeeper decisions can be changed post-seal without audit.
- Recommended correction: shared guard (query `attendance_register_locks` for an overlapping LOCKED window) invoked by every attendance_records write path.

`ATT-05 | P1 | FAILED_STATIC | Dispute resolution never corrects attendance records`
- Evidence: `hod/attendance/corrections/[id]/resolve/route.ts:37-43` updates only `attendance_disputes` (status/resolution/resolved_by/resolved_at); grep across `src/app/api` for writes from a resolved dispute into `attendance_records` → none. No route sets `IN_REVIEW` (faculty review hop missing).
- Expected: an approved dispute flips the disputed day to present/late and every aggregation reflects it.
- Observed: resolution closes the ticket; the student's records, threshold verdict, HOD reports and attendance_daily all keep counting the day as absent (or unmarked).
- Impact: the entire dispute product is a black hole — students are told their correction was accepted with no effect on eligibility.
- Recommended correction: on RESOLVED+approved, upsert the attendance_records row for (person_id, date) in the same transaction as the status flip (and recompute attendance_daily), with the dispute id in `meta`.

`ATT-06 | P1 | FAILED_STATIC | Cross-actor data exposure on attendance reads`
- Evidence: (a) `faculty/attendance/roster/route.ts:46-193` — no class-scope guard; any faculty reads ANY class roster + global open-dispute list (:137-163, disputes query has no class filter); (b) `attendance_records/route.ts:14-31,80` — GET returns the entire `attendance_records` table (supabase service client, no limit) and `requiredRole` includes `faculty, supervisor, operator`; (c) `students/weekly-attendance/route.ts:110-111` — `requiredRole` includes `student` with zero self-scoping, returning up to 200 other students' names+attendance; (d) `classes/[id]/attendance/route.ts:94` — `GET = withAuthorization(handleGet)` with no `requiredRole` = ANY authenticated role (middleware/authorization.ts:108 default) reads any class's today records.
- Expected: role+scope enforcement matching the UI intent (faculty→own classes; student→self).
- Observed: faculty can dump global attendance; students can list peers' attendance; any login reads class registers.
- Impact: PII/academic-record leakage; violates the self-scoped design stated in the routes' own comments.
- Recommended correction: add the take-style ownership guard to roster GET; restrict attendance_records GET to admin/sysadmin + limit; self-scope weekly-attendance for student role; add requiredRole to classes GET.

`ATT-07 | P1 | FAILED_STATIC | Unscoped attendance writes`
- Evidence: (a) `session/route.ts:127-151` — `start` accepts client `classId`, `facultyId` (default `"u-faculty"`), `students[]` with zero assignment check; close persists all to attendance_records (:298-305); mismatch vs timetable is warn-only (:90-111); (b) `roster/[studentId]/route.ts:68-81` — verifies student∈class but not caller∈class; (c) `classes/[id]/attendance/route.ts:52-92` — role check only, any class writable by any faculty (its own header claims the scope guard lives only in the faculty take route).
- Expected: T2's exact check (teacher-or-active-assignment) on every writer.
- Observed: a faculty can open/close a live session for a class they don't teach and persist a full register for it; AI execute is the only writer with solid scoping (mission ownership).
- Impact: cross-department register tampering by any authenticated faculty; audit trail points at the wrong actor.
- Recommended correction: extract the take/lock ownership query into one helper and apply it in session start, roster PATCH, and classes POST.

`ATT-08 | P1 | FAILED_STATIC | HOD attendance-sessions report queries nonexistent columns/status`
- Evidence: `hod/attendance-sessions/route.ts:80-81` — `SELECT COUNT(*) FROM attendance_condonations ad WHERE ad.class_id = m.class_id AND ad.status = 'PENDING'`; table DDL (`20270131000050:38-61`) has no `class_id` column and status CHECK is PENDING_HOD/PENDING_CAC/APPROVED/REJECTED (no 'PENDING').
- Expected: open-dispute count joins condonations by student/class.
- Observed: the subquery is guaranteed to raise `column ad.class_id does not exist` → the entire HOD live/ended sessions report 500s.
- Impact: HOD session oversight surface is down.
- Recommended correction: join `attendance_condonations.student_id` to the session's students and use `status IN ('PENDING_HOD','PENDING_CAC')`.

### P2 / P3 (compact)

| ID | Sev | Status | Title | Evidence | Expected | Observed | Impact | Correction |
|---|---|---|---|---|---|---|---|---|
| ATT-09 | P2 | PARTIALLY | Bulk-import integrity gaps | `bulk-import/route.ts:79-107` | validated UUID/date, per-row errors, FK-checked persons | no UUID/date validation; in-batch duplicate keys abort whole statement; `person_id` has no FK (`schema.sql:1261`) | bad imports 500 the whole batch; phantom rows for dead users allowed | z-validate each row; `EXCLUDE`-safe keys; add FK or pre-check existence |
| ATT-10 | P2 | PARTIALLY | Admin POST unvalidated status | `admin/attendance/route.ts:37-38` (`b.status` passed through, default `present_online`) | canonical status set | any string accepted; `present_online` counted by no report (T11) | status vocabulary pollution from admin surface | whitelist statuses |
| ATT-11 | P2 | PARTIALLY | UTC-vs-IST dedupe/“today” skew | `take/route.ts:75` (dedupeKey UTC slice) vs `CURRENT_DATE` insert; `roster/[studentId]/route.ts:85-90` (UTC key, server-TZ date in same statement); `staff/attendance/movement/route.ts:42-46` (IST date built as `…T00:00:00Z`); `attendance-exceptions/route.ts:52-53` (server-local midnight) | IST-day consistency | between 00:00–05:29 IST the dedupe key and/or date can disagree with other writers → duplicate rows for one day | duplicate day-rows, skewed dedupe, wrong “today” windows | single `getIstDateString()`-based key on every writer |
| ATT-12 | P2 | FAILED_STATIC | attendance_daily rollup blind spots | `20271230000016:29-47` + trigger :55-64 | rollup reflects all class marks | trigger skips rows with `class_id IS NULL` (classes/[id] POST writes no class_id); `LOWER(status)='present'` misses `present_online`/`IN`/`PRESENT`-variant writes; `enrolled` join ignores department (:37-41) | HOD rollup undercounts presents, overcounts enrolled | write class_id on all paths; normalize status in the function; scope enrolled to department |
| ATT-13 | P2 | PARTIALLY | attendance_records POST is misnamed import | `attendance_records/route.ts:43-67` | bulk write attendance | writes `movement_logs` instead; `skipped` counter never incremented (:41,:66); N serial transactions, not one | misleading audit counts; non-atomic "bulk" import | write the table it's named for or rename; single transaction |
| ATT-14 | P3 | PARTIALLY | Worker self-erase of own pings | `workers/attendance/route.ts:81-87` (DELETE own 'Location ping' rows, NULLs own lat/lng) | immutable audit trail | worker can remove own attendance evidence, self-scoped, CSRF-guarded | tamperable workforce log | restrict to supervisor/admin, or mark-as-corrected instead of delete |
| ATT-15 | P3 | FAILED_STATIC | Consolidated schema.sql drift | `database/schema.sql` has 0 occurrences of attendance_register_locks/_amendments/_disputes/_condonations/attendance_daily and no `class_id` on attendance_records (1260-1276), while all exist in migrations | schema.sql = schema of record | fresh DBs built from schema.sql break W05/W06/W23/W24 | fresh-environment breakage | regenerate schema.sql from migrations |
| ATT-16 | P3 | VERIFIED_STATIC | faculty/dispute role mismatch | `student-disputes/route.ts:76` (`TIER.OPERATOR` = operator/principal/admin/sysadmin — no `faculty`), impl assumes faculty (:27-42) | faculty can review their students' disputes | 403 for the intended actor | faculty review hop of T7 is unreachable for faculty | add `faculty` (+dept scope) or re-point the UI to HOD corrections |

Clearance: **marks/attendance coupling** — `faculty/marks/{submit,publish,correct,import}` touch only `public.marks` + `faculty_assignments`/`classes` for scoping (grep: no `attendance_records` reference in `faculty/marks/**`); the only shared coupling is (a) class-scope authorization via `faculty_assignments` (same pattern, benign) and (b) the gatekeeper policy threshold `min_cie_pct` read by `amend/route.ts:113-118` (attendance → hall-ticket outbox, intended). No accidental shared-model coupling found.

## 4. Theoretical test cases

| TC | Scenario | Actor/role | Preconditions | Expected API | Expected DB | Downstream effect | Static evidence | Runtime-verification requirement |
|---|---|---|---|---|---|---|---|---|
| TC-ATT-01 | take attendance for unassigned class | faculty | no assignment row | 403 FORBIDDEN | no write | none | take/route.ts:45-61 | verify FK data + guard live |
| TC-ATT-02 | re-take same class+day | faculty | 1 row exists | 200, upsert | 1 row, status overwritten, updated_at bump | dedupe holds | take/route.ts:92-100 | confirm no dup row |
| TC-ATT-03 | threshold after lowercase 'present' marks | student | faculty-take marks exist | 200 verdict with pct>0 | none | eligibility correct | FAILS by design — verdict exact 'PRESENT' (attendance-verdict.ts:69) | reproduce ATT-01 |
| TC-ATT-04 | amend locked register | sealing faculty | LOCKED row | 200 + newPct reflecting credit | amendment row + N 'PRESENT' credit rows + outbox | hall-ticket unlock correct | amend/route.ts:72-148; newPct wrong (ATT-02) | verify outbox + ticket engine consume |
| TC-ATT-05 | take inside a LOCKED window | faculty | lock row LOCKED covering today | 409/403 (lock respected) | no write | register sealed | NO such check exists (ATT-04) | reproduce unguarded write |
| TC-ATT-06 | dispute duplicate same day | student | OPEN dispute exists | 400 DUPLICATE | no 2nd row | queue stays 1 | UNIQUE(person_id,date,status); dispute/route.ts:42-49 | confirm ON CONFLICT DO NOTHING path |
| TC-ATT-07 | HOD approves "was present" dispute | hod | OPEN dispute + absent row | 200 RESOLVED | disputes row flips; attendance_records row flipped to present + daily recomputed | report/aggregates show present | only disputes row flips (ATT-05) | verify report after resolve |
| TC-ATT-08 | staff missed-scan submit | staff | missing punch | 201 submitted | correction row visible to supervisor | punch history intact | route unsatisfiable vs DDL (ATT-03) | observe actual error code |
| TC-ATT-09 | double check-in | staff | IN open today | 409 ALREADY_CHECKED_IN | no row | no dup | check-in/route.ts:59-76 | confirm guard on live data |
| TC-ATT-10 | unpaired IN at day end | staff | IN only | intervals show open interval, present counted, out null | none (derived) | presence correct | lib/attendance-intervals.ts:10-25,317 | run with fixture rows |
| TC-ATT-11 | bulk-import dup keys in batch | admin | 2 rows same student+date | 200 with per-row report | atomic apply | none | statement aborts on 2nd key (ATT-09) | confirm 500 vs partial |
| TC-ATT-12 | bulk-import unknown studentId | admin | invalid UUID | 200 with failed-row list | nothing written | none | `::uuid` cast aborts (ATT-09) | confirm batch abort |
| TC-ATT-13 | faculty reads foreign class roster | faculty | no assignment | 403/empty | none | none | returns full roster + global disputes (ATT-06) | confirm leak live |
| TC-ATT-14 | student reads weekly-attendance | student | any | self-only list | none | none | returns up to 200 peers (ATT-06) | confirm leak live |
| TC-ATT-15 | close live session with unconfirmed students | faculty | unconfirmed remain | 409 ROSTER_NOT_VERIFIED | no persist | none | session/route.ts:230-237 | confirm UI re-verify loop |
| TC-ATT-16 | take attendance 02:00 IST | faculty | UTC day differs from IST day | single row for today-IST | 1 row, key consistent with date | no dup | UTC slice vs CURRENT_DATE (ATT-11) | run at window |
| TC-ATT-17 | student confirms on other replica | student | session opened on replica A | 200 | — | — | in-memory store (session-store.ts) | multi-replica runtime only |
| TC-ATT-18 | condonation APPROVED + fee cleared | principal/admin | PENDING_CAC row | 200 state flips | attendance_condonations updated + audit | hall ticket unlocks | condonation/[id]/route.ts:54-88 | verify ticket engine consumer |
| TC-ATT-19 | HOD open sessions report | hod | condonation rows exist | 200 with open_disputes | none | HOD desk usable | subquery 500s (ATT-08) | confirm live error |
| TC-ATT-20 | worker deletes own pings | worker | pings exist | 200 cleared | own ping rows deleted, lat/lng nulled | self-erased log | workers/attendance/route.ts:81-87 | confirm self-scope only |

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

## 6. NOT_INSPECTED within package (and why)

- `faculty/ai/attendance|marks/prepare` route bodies and `faculty_missions` schema — only execute paths traced; mission/preparation state machine out of scope for attendance module proper.
- `integrations/lms/attendance`, `mess/attendance`, `exam/candidate-attendance`, `principal/operations`, `vp/academics` bodies — role flags + table names grepped only; their domains (LMS sync, mess, exam) belong to other WPs.
- `src/lib/attendance/session-store.ts` internals (393 lines) — API surface and persistence verified; pure state-machine edge cases (e.g., concurrent close) left to unit tests not run here.
- UI component logic of admin `reconciliation`, `rfid-health`, `policy` pages and `(student)/student/attendance/eligibility|live` pages — endpoint mapping assumed from fetch URLs; no component-level trace.
- `attendance/condonation` (root, no [id]) and `attendance/hierarchy` full bodies — hierarchy summarized via status/SQL greps only.
- `workers/attendance` GET scoping for supervisors viewing others' logs — role list checked, per-row scoping not verified.
- Historical migration ordering (whether `attendance_daily` trigger existed before `class_id` column landed) — only current state traced.
