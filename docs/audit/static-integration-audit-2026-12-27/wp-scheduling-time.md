# WP-SCHED — Scheduling & Time Static Integration Findings

- **Date:** 2026-12-27
- **HEAD at start:** `c1d1e9d86 docs: external MCP security implementation evidence report` (branch `main`; working tree audited as-is, untracked `docs/audit/` present)
- **Auditor:** WP-SCHED subagent (static, no-runtime)
- **Status:** COMPLETE

Method: read-only file reads + grep. No services started, no source edited. Every check below is `VERIFIED_STATIC` with file:line unless marked otherwise.

---

## 1. Scheduler inventory

ID | scheduler/worker/surface | file:line | what it owns | consumers | status
---|---|---|---|---|---|
SCH-01 | deadline-ticker worker (60s setInterval) | `src/workers/deadline-ticker.ts:52` | Sweeps `deadline_watches` OPEN & due → BREACHED; emits CURFEW_OVERDUE / VISITOR_OVERSTAY / SLA_BREACHED to `domain_outbox` | outbox-relay, alerts feeds (family/hostel state routes read `deadline_watches` + outbox events) | **ORPHANED + BROKEN** (see SCHED-01/02) |
SCH-02 | outbox-relay worker (30s) | `src/workers/outbox-relay.ts:57` | Claims `domain_outbox`, "evaluates" automation_workflows (stub: marks SENT without evaluating, line 28-29), retries/backoff → DEAD_LETTER | All outbox emitters (timetable publish, attendance locks, TPO campaigns) | **ORPHANED + BROKEN** (never imported anywhere; SCHED-01) |
SCH-03 | tpo-dispatch worker (30s) | `src/workers/tpo-dispatch-worker.ts:79` | Dispatches `tpo_notification_recipients` via channel adapters, backoff, dead-letter | TPO campaigns (application deadline notifications) | **ORPHANED** (never imported by `worker/index.mjs` or anywhere) |
SCH-04 | host cron `/etc/cron.d/gate-jobs` (external runner POSTs `/api/cron/*` with `x-cron-secret`) | `scripts/setup-crons.sh:88-185` | expire-passes (*/15), sla-breach (hourly), alerts-eval (*/5), gate-reconcile (*/5), mess-reconcile (05:00), complaint-triage (*/30), exam-eligibility-manifest (22:00), birthday-check (00:30), leave-chain (*/30), audit-chain (02:00), register-open (*/5), faculty-review (19:00), class-message-release (*/5), audit-rotate (03:30), retention/run (04:30) | gate, hostel, exam, mess modules | REGISTERED (host cron; app-side `requireCronAuth` gate at `src/server/http/cron-auth.ts:16`) |
SCH-05 | `/api/cron/*` routes NOT registered in gate-jobs | `src/app/api/cron/{class-confirmation-prompts,class-reminders,class-issue-aggregation,silence-ticker,assignment-due-reminders,class-review-prompt,face-time-reconcile,academic-automation,…}` (~17 dirs vs ~14 registered) | attendance-confirmation prompts, reminders, reconciliation | faculty/student dashboards | NOT IN CRON FILE — only run manually via `admin/jobs/[id]/run` unless a second host crontab exists (RUNTIME_REQUIRED) |
SCH-06 | academic timetable publish/allocate | `src/app/api/admin/timetable/publish/route.ts:48`, `allocate/route.ts:90` | Promotes DRAFT `institution.timetable_entries` + lint block; emits `timetable_allocations_created` / `TimetablePublished` outbox events; invalidates catalog cache inline | class-sessions, confirmations, faculty upcoming, exam surfaces | EXISTS (publish is ACID via `withOutboxTransaction` `src/lib/kernel/outbox.ts:7`) |
SCH-07 | security shift templates + publish + copy-forward | `src/app/api/security/shifts/templates/route.ts`, `publish/route.ts` | `security_shift_templates` (start/end TIME, days_of_week int[]), publish → `security_shifts` (UNIQUE(shift_date,template_id)), 7-day copy-forward of post assignments | pending-slots, handover, extra, close | EXISTS; overnight handling partial (SCHED-04) |
SCH-08 | attendance window surfaces: register-open cron + confirmation prompts + session close | `src/app/api/cron/register-open/route.ts:24-46`, `cron/class-confirmation-prompts/route.ts:37,97,116`, `faculty/attendance/session/route.ts` (close persists to `attendance_records`) | "Open/close" of attendance registers (Telegram prompt to CR/ICR at period start), NO_SHOW marking, amendment after lock | faculty attendance take/amend/lock | EXISTS but time-clocks are wrong (SCHED-05/06) |
SCH-09 | gate open/close windows (location_schedules + holidays + access rules) | `src/server/policy/gate-schedule.ts:25-155`, enforced in `src/server/services/scan/record.ts:327`; admin UI `src/app/api/admin/gates/schedule/route.ts` | Per-gate per-day-of-week open/close windows, holiday closure, priority access rules | every gate scan | EXISTS; overnight window broken (SCHED-07) |
SCH-10 | pass validity + expiration | `src/app/api/gate/verify-pass/route.ts` (GET window check; POST QR `claim.exp` + from/to window), `src/app/api/cron/expire-passes/route.ts` (24h cancel sweep, to_date+grace expiry, legacy sweep) | hostel pass windows, QR token expiry, auto-EXPIRED status | gate scans, gate UI | EXISTS; two-clock boundary issues (SCHED-08) |
SCH-11 | leave/visitor overstay watches | `src/app/api/hostel/passes/action/route.ts:163-168` (CURFEW_RETURN watch on GATE_OUT), `src/app/api/family/harness/route.ts:122-142` (VISITOR_OVERSTAY fast-forward), `cron/leave-chain/route.ts` (TTL + auto-expiry */30) | `deadline_watches` rows + leave chain (WARDEN_APPROVED → PARENT_ACKNOWLEDGED → GATE_ISSUED) | deadline-ticker (dead), gate operators, warden | EXISTS but feed into a dead/broken consumer (SCHED-02) |
SCH-12 | duty instances generator (staff) | `src/app/api/duty-schedule/route.ts:333-375` | Expands `duty_shifts` weekly templates into dated `duty_instances` over [from,to]; swap + status transitions | duty roster | EXISTS; raw local-time + no overnight handling (SCHED-09/10) |
SCH-13 | exam schedule import | `src/app/api/admin/exam-schedule/route.ts` (GET ~45, CSV import 80-175) | `exam_schedule` slots keyed (subject,exam_type,exam_date,hall); audience merge; no cross-subject overlap check | hall tickets, eligibility manifest | PARTIAL (SCHED-11) |
SCH-14 | S5 power schedule | `src/app/api/sysadmin/s5-power-schedule/route.ts` | Persisted nightly poweroff 23:00 / RTC wake 04:00 config (host executes) | ops | EXISTS (settings-only, no app-side scheduler) |
SCH-15 | worker jobs runner | `worker/index.mjs:94-109` (audit rotation, movement-log cleanup, notification dispatch/retry, SOS lease/escalate, guard ping check every 2min, mess jobs) | host-side node worker | ops | EXISTS; does NOT import `src/workers/*.ts` (SCHED-01) |

---

## 2. The 10 critical scenarios

1. **Faculty assigned to correct subject+section (enforced?)** — **PARTIAL.** Allocation stores `faculty_ids` per section (`admin/timetable/allocate/route.ts:103-122`); linter blocks cross-section faculty clashes (`src/lib/kernel/timetable-linter.ts:237-259`). But attendance take only checks the caller teaches *the class* (class-teacher OR any active subject assignment to that class, `faculty/attendance/take/route.ts:45-58`) — no subject/period matching. A subject faculty of class X can take attendance for a period of a subject they don't teach.
2. **Class schedule produces correct attendance context** — **EXISTS.** Sessions are DERIVED from `class_periods` (period_no, day_of_week, faculty_id, class_id) with deterministic id `sha256(classId:subject:date:period)` — `src/lib/class-session.ts:43-51,63-105`; join to `class_confirmations` by that session_id (`class-sessions/confirmations/today/route.ts:48,58`). Subject resolved via `faculty_assignments` subquery (`class-session.ts:76-81`).
3. **Faculty blocked from attendance for unrelated class** — **EXISTS (class-level) / MISSING (subject/session-level).** Guard at `faculty/attendance/take/route.ts:45-61` returns 403 for unassigned classes; same guard on lock (`faculty/attendance/lock/route.ts:41-51`) and amend (`faculty/attendance/amend/route.ts:67`). No check that the period/subject of the class matches the faculty's subject assignment, and `personId` values are not validated against the class roster (any UUID can be recorded, `take/route.ts:63-90`).
4. **Two incompatible classes cannot share a resource/room** — **EXISTS (code, publish-time) / no DB constraint.** Room clash + faculty clash detection in `src/lib/kernel/timetable-linter.ts:195-281` (`room_clash` code at 271-275), run on publish (`timetable/publish/route.ts` → `validateTimetable`) and per-entry upsert (`checkEntryConflicts`, used by `admin/timetable/entries/route.ts` and `[id]`). It is advisory at publish gate, not a schema constraint; direct writes to `institution.timetable_entries` bypass it.
5. **Guard assignments cannot create invalid overlapping shifts** — **MISSING (P1 — no overlap guard exists).** DB guards: `UNIQUE (shift_date, template_id)` on `security_shifts` (`database/migrations/20270131000015_security_shifts.sql:25`) prevents double-publish of a *template*; `UNIQUE (shift_id, operator_id)` on `shift_post_assignments` (:42) prevents one operator two posts in the *same* shift. Nothing prevents: (a) extra shift (`security/shifts/extra/route.ts`) with arbitrary client `starts_at/ends_at` overlapping published shifts, (b) the same operator assigned into two shifts whose windows overlap on different dates, (c) posting a guard already checked in elsewhere. No availability surface for guards (only a liveness ping: `worker/jobs/guard_ping_check.js`).
6. **Shift handover references previous AND next assignment** — **PARTIAL.** Accept flow updates same-shift rows: relieves `from_operator` and checks in `to_operator` with `handover_from = <outgoing assignment id>` (`security/shifts/handover/[id]/accept/route.ts`). It does **not** reference the *next* shift's assignment at the post, and has no time-window validation (a handover can be accepted after the shift ended; no check against `security_shifts.status`/`ends_at`).
7. **Leave approval changes gate verification behavior** — **EXISTS.** `gate/verify-leave-chain/route.ts:30-64` (chain completeness by status + timestamps, interval containment `from_ts<=$2, to_ts>=$3`); unapproved-exit check consults `permissions` live (`src/server/services/scan/unapproved-midday-exit.ts:64-74`, workflow_type 'hostel'/'staff_leave'); HOD/parent alerts on leave-covered absence in `faculty/attendance/take/route.ts:112-171`.
8. **Pass validity checked against correct time window (which clock?)** — **PARTIAL (P1).** Pre-scan GET `gate/verify-pass/route.ts` uses DB `NOW()` against `permissions.from_date/to_date` (TIMESTAMPTZ, added in `database/migrations/20261026000001_permission_workflow_reconciliation.sql:30-31`) ✓. POST QR path uses **app-process clock** `Date.now()` for `claim.exp` and from/to bounds (`verify-pass/route.ts`, `new Date(row.from_date).getTime() > Date.now()`). The actual scan consumption in `src/server/services/scan/record.ts:626-650` stamps `used_at` **without any window check at all** — an out-of-window or future pass is consumed on OUT scan (see SCHED-08).
9. **Attendance lock respects correct session date** — **PARTIAL.** Register lock key is the fortnightly window `(class_id, period_start, period_end)` upsert (`faculty/attendance/lock/route.ts:56-67`), not per-session; `period_start/period_end` are client-supplied and never validated against the timetable or "window already ended". Amendment credits land on `period_end` (last day) (`amend/route.ts:83-90`) — consistent, but the window itself is unvalidated. No open/close *amendment* time limit after lock.
10. **Schedule changes propagate to dependents** — **PARTIAL.** Dependents found: class_periods→class-sessions/confirmations (derived on read, no events); location_schedules/holidays→gate scan (live-queried per scan, no events ✓); timetable publish→`TimetablePublished` outbox event (`timetable-studio.ts:703`) **with ZERO consumers** (grep: no handler anywhere; the outbox relay that would consume it is the orphaned/stub SCH-02); exam import emits no event; shift template edits affect only future publishes (copy-forward), no notification. No central change-handler/event for schedules — propagation is "derived on read" except the dead outbox.

---

## 3. Time-convention report

**Storage convention:** timestamptz everywhere sensible (`security_shifts.starts_at/ends_at` TIMESTAMPTZ; `permissions.from_date/to_date` TIMESTAMPTZ; `location_passes.from_datetime/to_datetime` TIMESTAMPTZ; `deadline_watches.due_at` TIMESTAMPTZ). DATE/TIME-without-TZ for calendar units: `exam_schedule.exam_date DATE + start_time TIME`, `class_periods.day_of_week + start_time/end_time TIME`, `security_shift_templates.start_time/end_time TIME`, `location_schedules.open_time/close_time TIME`, `attendance_records.date DATE`.

**Presentation/IST convention (the intended one):** `src/server/policy/dates.ts:6-54` — `getIstDateString` / `istDateOf` / `lastIstDayStrings` anchored on Asia/Kolkata; DB index buckets on `timestamp AT TIME ZONE 'Asia/Kolkata'` (`database/migrations/20281224000002_add_data_integrity_triggers.sql`, `idx_movement_logs_user_day`); `src/lib/class-session.ts:188-191` fixed UTC+5:30 offset helper; `cron/class-confirmation-prompts` shifts `now+5.5h` before comparing. **Convention: IST calendar date for day bucketing, TIMESTAMPTZ storage, NOW() for DB-side comparisons.**

**Violations (raw local / UTC assumptions):**

- V1 `src/app/api/cron/register-open/route.ts:24-30` — process-local `getHours()/getDay()` drives "which periods are active now" against IST TIME columns; in a UTC container this is 5h30m off and the weekday is wrong in the 00:00–05:30 IST window. **Broken.**
- V2 `src/lib/class-session.ts:116-121,133-139` — compares naive IST wall-clock strings (`YYYY-MM-DDTHH:MM`) against `now.toISOString()` (UTC) via string comparison; `nextClassSession` / `recentlyEndedSessions` misclassify sessions within a 5.5h window. **Broken.**
- V3 `src/lib/faculty/context-resolver.ts:189-195` — `nextDateForWeekday` uses `getUTCDay()` + `toISOString().slice(0,10)` on a local `Date`: UTC calendar day, off by one day in the 00:00–05:30 IST window; and `attendance_marked_today` uses `CURRENT_DATE` (DB-timezone dependent). **Broken.**
- V4 `src/app/api/hostel/passes/action/route.ts:167` — curfew due_at built as `new Date(`${utcDate}T${due}:00Z`)`: a 22:00 IST curfew becomes 22:00 **UTC** (03:30 IST next day). **Broken.**
- V5 `src/app/api/faculty/attendance/take/route.ts:75` & `session/route.ts:47,254` — `new Date().toISOString().slice(0,10)` (UTC date) for `dedupe_key` while the row's `date` is `CURRENT_DATE` / `$2::date`; the two can differ in the 00:00–05:30 IST window and across timezones, making the upsert overwrite *yesterday's* row. **Broken.**
- V6 `src/app/api/duty-schedule/route.ts:355-367` — expansion uses `date.toISOString().slice(0,10)` (UTC) for `shift_date`, and `starts_at = shift_date::date + start_time` in DB-session timezone with no IST conversion; overnight duty shifts (end<start) produce `ends_at < starts_at` (invalid interval, no +1-day correction). **Broken.**
- V7 `src/server/policy/gate-schedule.ts:79-83,130-148` — overnight windows (`22:00→06:00`) fail string comparison `istTimeStr >= open && <= close`; the gate reports CLOSED at 02:00 inside a legitimately-open overnight window. **Broken midnight boundary (P1).**
- V8 `src/app/api/class-sessions/confirmations/today/route.ts:67-68` — `Date.parse(s.startAt)` parses the naive string in server-local tz, then mixed against the +5.5h-shifted UTC-format string; `minutesToStart` is off by 5.5h unless the container runs in IST. Also line 77 puts `subjectCode` in the `hall` field (UI bug).
- V9 `src/server/policy/gate-schedule.ts:175` — weekday fallback `at.getUTCDay()` (UTC) when Intl lookup misses; off by a day in the 00:00–05:30 IST window.
- V10 `src/app/api/security/shifts/publish/route.ts:37-43` — hardcoded `+05:30` offset string interpolation (works, but only if template times are naive IST wall times; a UTC-offset-bearing `start_time` value would double-shift).

**Correct sites (verified):** `src/server/policy/dates.ts`, `src/lib/timetable-slots.ts:180-190` (UTC-midnight-anchored calendar math = timezone-safe), `cron/class-confirmation-prompts/route.ts:37,116` (same-format IST-wall-string comparison), `gate/verify-pass` GET (DB NOW()), `cron/expire-passes` (timestamptz + grace intervals), `deadline_watches` sweeps (DB `NOW()`).

---

## 4. Findings

### P0/P1 detailed

`SCHED-01 | P0 | VERIFIED_STATIC | src/workers/*.ts schedulers are orphaned — no runner imports them`
- Evidence: `worker/index.mjs:94-109` imports only `worker/jobs/*`; repo-wide grep for `workers/deadline-ticker|workers/outbox-relay|workers/tpo-dispatch` returns zero importers. The three files self-arm only if imported AND `DEADLINE_TICKER_ENABLED`/`OUTBOX_RELAY_ENABLED`/`TPO_DISPATCH_ENABLED=true` (`deadline-ticker.ts:52`, `outbox-relay.ts:57`, `tpo-dispatch-worker.ts:79`).
- Expected: curfew/visitor-overstay watches flip to BREACHED every 60s; outbox events relayed; TPO notifications dispatched.
- Observed: nothing runs them. `domain_outbox` PENDING rows and due `deadline_watches` accumulate forever; curfew breach alerts never fire via this path.
- Impact: the entire time-based escalation layer (CURFEW_OVERDUE, VISITOR_OVERSTAY, SLA breach routing, timetable publish events, attendance-lock → hall-ticket unlock) is silent in any deployment that follows `package.json` `worker` scripts.
- Recommended correction: import the three tickers into `worker/index.mjs` (or delete them and migrate their SQL into `worker/jobs/`), and gate on env as today.

`SCHED-02 | P1 | VERIFIED_STATIC | deadline-ticker SELECTs columns that do not exist on the live deadline_watches schema; watch_type matching is also wrong`
- Evidence: DDL `database/migrations/20270131000056_autonomy_reliability.sql:17-33` (wins the `IF NOT EXISTS` race with `:000059`) defines `deadline_watches` WITHOUT `tenant_id` / `assigned_role`; `src/lib/kernel/outbox.ts:60-64` comment states the same. Ticker does `SELECT id, tenant_id, watch_type, entity_id, assigned_role, escalation_step, policy_version_id FROM public.deadline_watches` (`deadline-ticker.ts:13-15`) → runtime error every tick. Additionally it matches `watch_type === "curfew"` / `"visitor"` (`:22-24`) while all writers insert `'CURFEW_RETURN'`, `'VISITOR_OVERSTAY'`, `'SLA_ESCALATION'` (`hostel/passes/action/route.ts:166`, `family/harness/route.ts:122-132`, `principal/harness/route.ts:210`) — even with the columns fixed, every curfew/visitor breach would misclassify as `SLA_BREACHED`.
- Expected: curfew watch breach → CURFEW_OVERDUE event; visitor watch → VISITOR_OVERSTAY.
- Observed: SELECT would throw (unknown column), and the type mapping is wrong against every writer.
- Impact: see SCHED-01; the escalation taxonomy is inconsistent between writers and consumer.
- Recommended correction: align ticker to the real schema (`watch_type, entity_type, entity_id, due_at, escalation_step, policy_version_id`), map `CURFEW_RETURN→CURFEW_OVERDUE`, `VISITOR_OVERSTAY→VISITOR_OVERSTAY` (family/harness value) or standardize writers to one enum, and fix the `INSERT INTO domain_outbox (tenant_id, ..., scope_filter, ...)` at `:37-43` — `domain_outbox` has neither column (`000056` DDL:51-62; kernel/outbox folds scope into payload precisely because).

`SCHED-03 | P1 | VERIFIED_STATIC | outbox-relay claims non-existent columns and writes a status value forbidden by the CHECK constraint; workflow evaluation is a stub`
- Evidence: `claimOutboxBatch` selects `tenant_id, scope_filter` from `domain_outbox` (`src/lib/kernel/outbox.ts:94-103`) but the live table (DDL `000056:51-62`) has neither → every claim errors. `outbox-relay.ts:46-51` sets `status='RETRYING'` on failure, but the CHECK enum is `(PENDING, PROCESSING, SENT, DEAD_LETTER)` (`000056:55-56`) → the retry write itself violates the constraint, dead-lettering immediately. Relay "evaluation" is `// json-logic evaluation would go here — for now, just mark as processed` (`outbox-relay.ts:28-29`).
- Expected: events consumed, workflows evaluated, notifications dispatched.
- Observed: even if wired, the relay cannot claim a row successfully and silently marks unevaluated events SENT.
- Impact: all transactional outbox consumers (TimetablePublished, ATTENDANCE_LOCKED → hall-ticket unlock, HALL_TICKET_UNLOCKED, security shift notifications path) are no-ops.
- Recommended correction: fix `claimOutboxBatch` to select `id, event_type, payload, attempts, status, next_retry_at`; use an in-enum status (`PROCESSING`); implement or remove the json-logic stub; add `tenant_id` to the table only if multi-tenancy is real.

`SCHED-04 | P1 | VERIFIED_STATIC | security shifts: no time-overlap guard for extra/assignment; overnight template edge-case mishandled`
- Evidence: `security/shifts/extra/route.ts` INSERTs `security_shifts` with client-supplied `starts_at/ends_at`, no validation (`starts<ends` not checked), no overlap check against existing published shifts for the same post or the operator, no availability check (guards have none — see SCH-05). `security/shifts/[id]/assignments/route.ts` POST has no operator-availability or overlap check either. Overnight math in `publish/route.ts:39-43` uses text comparison `end_time <= start_time`; equal times (00:00→00:00) are treated as overnight (a 24h shift), and `end_time` parsed from `start_time::text` (possibly "HH:MM:SS" from the TIME column) — `t.end_time <= t.start_time` compares text incl. seconds, so "06:00:00" vs "22:00:00" works, "06:00:00" vs "06:00:00" flips overnight incorrectly.
- Expected: a guard cannot be assigned to two overlapping shifts at any post; shifts with overlapping post windows are rejected or flagged.
- Observed: first-come-last-served with only `UNIQUE(shift_id, operator_id)` — the same operator can sit in overlapping shifts on different dates; two operators can be posted to the same post+shift; extra shifts can silently swallow an entire published shift.
- Impact: invalid on-duty coverage, unbillable/unsafe guard rosters, undetected double-booking. **Missing overlap guard = P1, stated.**
- Recommended correction: before INSERT/assign, `SELECT ... FROM security_shifts s2 WHERE s2.post overlaps AND tsrange(starts_at, ends_at) && tsrange($2, $3)` (add post to shifts or query via `shift_post_assignments`), reject 409; validate `starts_at < ends_at`; use `time` casts, not text, for overnight detection.

`SCHED-05 | P1 | VERIFIED_STATIC | register-open cron uses process-local clock for period matching (attendance window open)`
- Evidence: `src/app/api/cron/register-open/route.ts:24-46` — `nowH/nowM/dayOfWeek` from `new Date().getHours()/getDay()` (server-local), matched against `class_periods.start_time/end_time` TIME columns (IST wall time). In the standard UTC container this fires 5h30m off, and weekday is wrong 00:00–05:30 IST.
- Expected: attendance register prompts fire at the actual IST period start.
- Observed: prompts fire at UTC wall-clock "period starts" (or not at all when the local weekday ≠ IST weekday), so the "open window" of attendance is mis-timed relative to the timetable.
- Impact: attendance taken/missed on the wrong calendar basis; NO_SHOW/confirm prompts (`class-confirmation-prompts`) and this cron disagree on "now".
- Recommended correction: replace with `getIstTimeString`/`getIstDayOfWeek` (`src/server/policy/gate-schedule.ts:160-192`) or query with `NOW() AT TIME ZONE 'Asia/Kolkata'`.

`SCHED-06 | P1 | VERIFIED_STATIC | attendance writes use UTC date strings while rows are dated CURRENT_DATE (IST bucketing)`
- Evidence: `faculty/attendance/take/route.ts:75` (`dateKey = toISOString().slice(0,10)` into `dedupe_key`, row `date` = `CURRENT_DATE`), `faculty/attendance/session/route.ts:47,254` (same for live-session persistence and cancel). `src/server/policy/dates.ts:15-25` documents that this exact pattern is the known offender ("In the 00:00–05:30 IST window … returns YESTERDAY's IST day") yet these two files still use it.
- Expected: IST-date bucketing consistent with the movement/mess indexes.
- Observed: between 00:00 and 05:30 IST (or on any non-UTC host), a re-take collides with the *previous day's* `dedupe_key` and `ON CONFLICT ... DO UPDATE` overwrites yesterday's register; live-session close stamps attendance under the wrong day.
- Impact: silent attendance data loss/corruption at boundary; hall-ticket aggregates (computed over `attendance_records.date`) inherit the error.
- Recommended correction: use `istDateOf(new Date())` / `getIstDateString()` for both `date` and `dedupe_key`.

`SCHED-07 | P1 | VERIFIED_STATIC | gate overnight windows (midnight boundary) are broken by string comparison`
- Evidence: `src/server/policy/gate-schedule.ts:79-83` (`istTimeStr >= open && istTimeStr <= close`) and `:130-148` (same for access rules). A 22:00→06:00 window is closed at 02:00 per string ordering; `security/shifts/pending-slots/route.ts:13-19` (`sh.ends_at > NOW()`, `CROSS JOIN` every post × every published shift with no tenant filter) compounds with this for overnight guard shifts.
- Expected: overnight gate windows and guard shifts stay open across midnight.
- Observed: gate reports `GATE_SCHEDULE_CLOSED` mid-window; pending-slot counts for overnight shifts vanish after midnight on the *shift_date* side.
- Impact: operational lockout of gates/shifts crossing midnight — **broken midnight boundary, P1, stated.**
- Recommended correction: model windows as `tsrange`/intervals on a shifted day (`date + (open<close ? 0 : 1day)` end rollover), or compare minutes-with-24h-rollover.

`SCHED-08 | P1 | VERIFIED_STATIC | gate scan pass consumption ignores validity window; two clocks in verify-pass`
- Evidence: `src/server/services/scan/record.ts:626-650` consumes the newest unused APPROVED hostel permission on OUT scan with **no `from_date/to_date` filter** — a pass whose window hasn't started or has passed is still consumed. `gate/verify-pass/route.ts` POST path checks `claim.exp*1000 < Date.now()` and `new Date(row.from_date).getTime() > Date.now()` — app-process clock, not DB `NOW()` (drift between web/DB/worker processes can disagree at boundaries); GET path correctly uses `NOW()`.
- Expected: a pass is usable only inside its window, judged against one clock (DB NOW()).
- Observed: window enforced only at the pre-scan "verify" convenience endpoint; the scan itself can consume a stale or premature pass; boundary off-by-one depends on which process's clock is consulted.
- Impact: gate can record a "valid" consumption for an expired pass; expired-pass cron (`cron/expire-passes`) then races with a scan that still consumed it.
- Recommended correction: add `(from_date IS NULL OR from_date <= NOW()) AND (to_date IS NULL OR to_date >= NOW())` to the consuming UPDATE subquery; check QR `exp` against `SELECT EXTRACT(epoch FROM NOW())`.

`SCHED-09 | P1 | VERIFIED_STATIC | curfew watch due_at computed in UTC; duty generator raw-local with no overnight correction`
- Evidence: `src/app/api/hostel/passes/action/route.ts:167` — `new Date(`${utcDate}T${due}:00Z`)` treats the facilities curfew time (IST "HH:MM") as UTC → due_at is 5h30m late. `src/app/api/duty-schedule/route.ts:355-367` — `shift_date` from `toISOString()` (UTC) and `starts_at = shift_date::date + start_time` with end<start producing inverted intervals.
- Expected: curfew watch due at 22:00 IST; duty instance spans midnight when the shift does.
- Observed: curfew breach fires ~03:30 IST; overnight duty rows have `ends_at < starts_at`.
- Impact: curfew escalation is useless; duty roster data invalid for overnight shifts (reporting, swaps, status transitions at `:472-513`).
- Recommended correction: `IST_TZ` conversions (`TIMESTAMPTZ` at `date + time AT TIME ZONE 'Asia/Kolkata'`), and `end <= start → end + 1 day`.

`SCHED-10 | P1 | VERIFIED_STATIC | class-session comparisons mix naive IST strings with UTC ISO (next/recently-ended sessions)`
- Evidence: `src/lib/class-session.ts:118-120` (`s.endAt >= nowISO` where `endAt="YYYY-MM-DDTHH:MM"` naive IST, `nowISO` UTC) and `:133-139` (same in `recentlyEndedSessions`). Note `cron/class-confirmation-prompts/route.ts:37,116` does the same family of comparison *correctly* by first shifting `now` into the same naive-IST string format — proving the two patterns coexist and `class-session.ts` is the broken one.
- Expected: "next session" / "recently ended" computed in one consistent wall-clock frame.
- Observed: within ~5.5h of any moment, sessions are misclassified (e.g., a period ending 06:00 IST at 09:30 IST still counts as "upcoming").
- Impact: next-class reminders, review prompts and the student "next class" card point at ended or not-yet-started sessions; confirm-bulk / NO_SHOW marking follows the same wrong data.
- Recommended correction: build `startAt/endAt` as real timestamps (`${date}T${time}` at IST offset → parse, compare numerically) or shift `now` like the cron does.

### P2/P3 compact

ID | sev | title | evidence (file:line) | fix
---|---|---|---|---|
SCHED-11 | P2 | Exam import: no cross-subject/hall overlap check | `admin/exam-schedule/route.ts:134-165` (idempotent upsert only; a student's two subjects at the same time in different halls pass silently) | add an overlap diagnostic against same-audience time ranges, 409 or warn list |
SCHED-12 | P2 | Handover accept has no time/status window check; `ON CONFLICT DO UPDATE` silently re-posts an operator | `security/shifts/handover/[id]/accept/route.ts` (UPDATE ... WHERE status='pending' guarded ✓, but no `shift.status`/time check; DO UPDATE overwrites `post_id`) | verify shift is `published/active` and within ±window; reject re-post, return 409 |
SCHED-13 | P2 | `pending-slots` CROSS JOIN unbounded × no tenant filter | `security/shifts/pending-slots/route.ts:13-19` | INNER JOIN via a per-shift post requirement table; add tenant scoping |
SCHED-14 | P2 | Attendance lock accepts client-supplied window, no "window ended" or timetable validation; re-lock resets `locked_at` silently | `faculty/attendance/lock/route.ts:35-67` | validate `period_end < today` and alignment with period template before upsert |
SCHED-15 | P2 | `take` accepts arbitrary `personId` values (no roster membership check) | `faculty/attendance/take/route.ts:63-90` | join `class_enrollments`/`class_students` for the class; 400 on unknown person |
SCHED-16 | P2 | `unapproved-midday-exit` operator-precedence bug: `rows[0]?.count ?? 0 > 0` evaluates `0 > 0` after `??` binds tighter… actually `??` has lower precedence than `>`, so it parses as `rows[0]?.count ?? (0 > 0)` — when count is null it compares `undefined ?? true` → `true`; behaviorally masked but wrong | `src/server/services/scan/unapproved-midday-exit.ts:76` | `(rows[0]?.count ?? 0) > 0` |
SCHED-17 | P3 | Stale comment: "attendance_records has no class_id column" — it does (used by `take`) | `faculty/attendance/session/route.ts:36` comment vs `take/route.ts:93` | update comment or stop relying on `meta` for class scoping |
SCHED-18 | P3 | `verify-pass/route.ts` duplicate `interface PassRow` declarations (lines 30-39 and 40-49 merged by TS) + large blank block at top | `gate/verify-pass/route.ts` | remove duplicate |
SCHED-19 | P3 | `class-sessions/confirmations/today` returns `hall: s.subjectCode` | `class-sessions/confirmations/today/route.ts:77` | use `class_periods.hall` via session row |
SCHED-20 | P3 | ~17 `/api/cron/*` routes unregistered in `scripts/setup-crons.sh` (class-confirmation-prompts, class-reminders, silence-ticker, …) — only run on-demand | `scripts/setup-crons.sh` vs `src/app/api/cron/` | register or document on-demand expectation in sysadmin/cron UI |
SCHED-21 | P3 | TPO dispatch deadline passed as raw `::text` (no tz rendering) to adapters | `workers/tpo-dispatch-worker.ts:18,37` | format deadline in IST in payload |

---

## 5. Theoretical test cases

| TC | scenario | preconditions | expected behavior | static evidence | runtime requirement |
|----|----------|---------------|-------------------|-----------------|---------------------|
| TC-SCHED-01 | Overnight gate window 22:00–06:00, scan at 02:00 IST | active `location_schedules` row, gate open | scan allowed (inside window) | gate-schedule.ts:79-83 string compare → reports CLOSED (bug SCHED-07) | RUNTIME: confirm with seeded schedule + mocked clock |
| TC-SCHED-02 | Overnight guard shift 22:00→06:00 published via template | template `start_time=22:00:00, end_time=06:00:00` | `starts_at=D@22:00+05:30`, `ends_at=(D+1)@06:00+05:30` | publish/route.ts:37-43 (text compare, `+05:30` literal) | RUNTIME: publish and inspect row |
| TC-SCHED-03 | 24h template 00:00→00:00 | template equal start/end | unambiguous: reject or treat as 24h with explicit rule | `end_time <= start_time` true → overnight (SCHED-04) | static-only; decide policy then test |
| TC-SCHED-04 | Extra shift overlapping published shift, same post | published shift D 08:00–16:00 post P | 409/flag on overlap, or explicit overlap warning | extra/route.ts has zero overlap check (SCHED-04) | RUNTIME: insert, expect guard-absent today |
| TC-SCHED-05 | Same operator assigned to two shifts on consecutive dates with overlapping windows (22:00–06:00 + next-day 02:00–10:00) | two shifts, one operator | reject or flag double-booking | `UNIQUE(shift_id, operator_id)` only (000015:42) — allowed today | RUNTIME: expect no guard |
| TC-SCHED-06 | Handover accepted 2h after shift end | shift closed 06:00, accept at 08:00 | reject (outside window) or require supervisor | accept route has no time check (SCHED-12) | RUNTIME |
| TC-SCHED-07 | Concurrent accepts of one pending handover | one pending row | exactly one succeeds (`WHERE status='pending'` guard) | accept route UPDATE...WHERE status='pending' ✓ | RUNTIME: two parallel POSTs |
| TC-SCHED-08 | Pass valid 18:00–23:59 D; OUT scan at 00:30 D+1 with pass unconsumed | approved pass, no used_at | scan must NOT consume (window closed) | record.ts:626-650 has no window filter (SCHED-08) → consumes today | RUNTIME: boundary case |
| TC-SCHED-09 | Pass window starts tomorrow; OUT scan today | from_date = D+1 09:00 | no consumption / PASS_NOT_YET_VALID at verify | verify-pass POST blocks at `PASS_NOT_YET_VALID` ✓; scan path still consumes (SCHED-08) | RUNTIME |
| TC-SCHED-10 | QR token exp at boundary: `exp` == now (app clock) | token signed, exp within 1s | deterministic verdict regardless of process drift | `claim.exp*1000 < Date.now()` app clock (SCHED-08) | RUNTIME: mock clocks |
| TC-SCHED-11 | Attendance take at 01:00 IST (19:30 UTC D-1), re-take same day | one prior take yesterday | update today's row only, yesterday untouched | take/route.ts:75 UTC `dateKey` collides with yesterday's dedupe (SCHED-06) | RUNTIME: seed + boundary call |
| TC-SCHED-12 | Register-open cron during a 10:00–10:50 period, host UTC | period row TIME 10:00 | prompt at ~10:00 IST | register-open:24-46 local clock → fires ~10:00 UTC instead (SCHED-05) | RUNTIME |
| TC-SCHED-13 | `nextClassSession` when now=09:30 IST and period ends 06:00 IST | class_periods rows | period NOT upcoming (ended) | class-session.ts:118-120 string compare says "upcoming" (SCHED-10) | static proof + RUNTIME confirm |
| TC-SCHED-14 | `nextDateForWeekday` on Sunday 03:00 IST (= Sat 21:30 UTC) | faculty has Saturday sessions | next Saturday date = today IST | context-resolver:190-195 `getUTCDay()` → Friday (SCHED-03/V3) | static + RUNTIME |
| TC-SCHED-15 | Two sections assigned to Room A, same day+period | linter input | publish blocked with `room_clash` | linter:261-275 ✓ | RUNTIME: publish path |
| TC-SCHED-16 | Two subjects of same roll, same exam_date, different halls, 09:00–11:00 both | CSV import | flagged or rejected | no overlap check (SCHED-11) | RUNTIME: import CSV |
| TC-SCHED-17 | Curfew watch for 22:00 curfew created on GATE_OUT | facilities curfew_time=22:00 | due_at = D@22:00 IST | hostel/passes/action:167 builds UTC instant (SCHED-09) → due 03:30 D+1 | RUNTIME: inspect row |
| TC-SCHED-18 | deadline-ticker tick against live schema | one OPEN due watch | flips BREACHED, outbox event correct type | SELECT references missing `tenant_id/assigned_role` (SCHED-02) → errors; plus watch_type enum mismatch | RUNTIME (will fail) |

---

## 6. RUNTIME_REQUIRED backlog

1. Confirm the deployed Postgres `TimeZone` (affects `CURRENT_DATE` in take/lock, duty-instance `date+time` casts, `from_ts::date` in HOD alerts). Static: not pinned anywhere in repo (no `TZ`/`timezone` in compose/env files found).
2. Execute TC-SCHED-01/04/05/07/08/11/17: seed schedules, run boundary calls with mocked or shifted host clock, record actual gate/shift/attendance behavior.
3. Verify whether a second host crontab (outside `scripts/setup-crons.sh`) triggers the unregistered `/api/cron/*` routes (SCH-05); check `system_admin/scheduled-jobs` UI state in prod.
4. Confirm `DEADLINE_TICKER_ENABLED` etc. are unset in prod env (proving SCHED-01 orphan impact) — read-only env inspection.
5. Confirm `worker` service in compose actually runs `worker/index.mjs` (package.json:13-14) and whether any supervisor imports `src/workers/*`.
6. Timezone-boundary soak: run take/session-close/duty generator at 00:00–05:30 IST against a UTC container (Docker `TZ=UTC`) and diff `attendance_records.date` vs IST expectation.

## 7. NOT_INSPECTED within package + why

- `admin/exam-schedule` GET listing internals beyond import/upsert mechanics (date-only semantics verified; read paths are plain queries — no time logic worth auditing further).
- `admin/exams/timetable/route.ts` and `api/exam/{hall-tickets,eligibility-rules}` — hall-ticket eligibility thresholds depend on attendance aggregates (already covered via lock/amend findings), not on schedule math; no scheduling code found in grep.
- `admin/academic-config/{bulk,template}` — catalog/config CRUD; no time-window logic in headers/first-pass grep.
- `admin/holidays/bulk/{commit,validate}` — same date-only semantics as the parent route (`exception_date::date`); bulk path presumed identical validation (line 81 regex) but not read end-to-end.
- `cron/class-reminders`, `cron/faculty-review`, `cron/mess-*` — reminder/mess timing not scheduling-critical for this package; `faculty-review` comment claims "last class end + 30 min" fallback but the body was not read (flag if time-sensitive behavior matters).
- `sysadmin/s5-power-schedule` host-side timer execution (RTC alarm semantics) — out of app scope; config persistence verified only.
- `security/{live,stats,posts,locations,protocols}` read surfaces — no time-window logic in first-pass grep; `presence-ping` liveness covered via `worker/jobs/guard_ping_check.js`.
- RLS policies on `security_shifts` / `shift_post_assignments` / `attendance_register_locks` — authorization posture belongs to the security (not scheduling) package; noted as unverified.
