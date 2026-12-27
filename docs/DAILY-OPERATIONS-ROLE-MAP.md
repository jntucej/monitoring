# CEJOS Daily Operations — Role × Endpoint Map

**Purpose:** planning input for daily-UX UI edits. Every role gate below was read
from the actual route code (`requiredRole` / `TIER` / ownership guards), not
assumed. Endpoints marked *(internal guard)* have no `requiredRole` option but
enforce ownership inside the handler.

**The four daily flows:** attendance marking · gate entry/exit · timetable clock ·
class-session confirmation.

---

## 1. Who touches what (flow → roles)

| Daily flow | Primary actor | Supporting roles |
|---|---|---|
| Mark attendance per class session | **faculty** | hod, principal, vp, admin (view/approve), student (view/dispute) |
| Gate entry/exit logs | **operator** | supervisor (wall), staff (self check-in/out), visitor (self), student (QR/pass), admin/sysadmin |
| Timetable clock (`classes.is_active`) | **hod / admin** | faculty (view own), student (view today) |
| Class session confirmation | **faculty** (`class.confirm`) | hod/vp/principal/admin (on-behalf), student (view strip) |

---

## 2. Faculty — the daily heavy user

**Daily jobs:** confirm upcoming sessions → take attendance per period → review
disputes → amend/lock registers. Home widgets: `TodayTimetable` (lg),
`AttendanceQuickTake` (md), `NextClassCard` (sm), `ClassReviewsWidget` (md).

| Endpoint | Method | Purpose | Role gate |
|---|---|---|---|
| `/api/faculty/my-classes` | GET | My classes (class_teacher / subject_faculty scope, always self) | faculty (scope internal) |
| `/api/faculty/attendance/upcoming` | GET | Upcoming slots to confirm/take | faculty, staff, hod, principal, vp, admin, sysadmin |
| `/api/faculty/attendance/confirm` | POST | Pre-class YES (confirm + notify students) / NO (cancel + reason → HOD notified) | faculty, hod, principal, vp, admin, sysadmin |
| `/api/faculty/attendance/take` | POST | Bulk-record today's register for a class | *(internal guard:* class_teacher or active faculty_assignment, else 403*)* |
| `/api/faculty/attendance/roster` (+`/[studentId]`) | GET | Class roster view | *(internal guard:* self-scoped*)* |
| `/api/faculty/attendance/session` | POST | Close a live session → persist roster to `attendance_records` | *(internal guard:* faculty mismatch vs `class_periods` → reject*)* |
| `/api/faculty/attendance/student-disputes` | GET | Disputes for a student | *(internal guard:* must be assigned to student's class*)* |
| `/api/faculty/attendance/amend` | POST | Post-lock amendment (self-healing, recalculates aggregate, auto-unlocks hall ticket) | faculty |
| `/api/faculty/attendance/lock` | POST | Seal fortnightly register | faculty |
| `/api/faculty/attendance/export` | GET | Self-scoped CSV export (never other faculty) | faculty |
| `/api/faculty/attendance/import` (+`/template`) | POST | CSV bulk import for one of caller's classes | faculty |
| `/api/faculty/ai/attendance/prepare` | POST | AI prepares attendance (mission + roster match) — faculty confirms | **faculty only** |
| `/api/faculty/ai/attendance/execute` | POST | Execute confirmed change-set (after `/api/faculty/ai/confirm`) | **faculty only** |
| `/api/faculty/state/gatekeeper` | GET | Register locks, CIE grid, gap cards, dispute SLAs, delegation pill | faculty, hod, admin, sysadmin |
| `/api/class-sessions/[sessionId]/confirm` | POST | Confirm own slot / request substitute / cancel | faculty (own slot) or AUTHORITY on-behalf |
| `/api/class-sessions/confirm-bulk` | POST | Bulk-confirm the day | faculty or authority |
| `/api/class-sessions/confirmations/today` | GET | Today's sessions with confirmation state | faculty (own) / authority (all) |

**Faculty UI surfaces (daily):** `src/app/faculty/attendance/{take,live,pre-class,period-review,command-center,import}`,
`src/app/faculty/periods/[periodNo]`, `src/app/class-sessions/[sessionId]`.

---

## 3. Student — view + remedy, never marks

Home widgets: `TodayStatus` (lg), `ActivePassCard` (md), `ContextCard` (md),
`CampusPulseStrip` (sm). Capabilities: `campus.entry`, `campus.exit`,
`credential.view`, `movement.view`, `classes.view`, `attendance.view`.

| Endpoint | Method | Purpose | Role gate |
|---|---|---|---|
| `/api/student/attendance` | GET | My attendance summary | student |
| `/api/student/attendance/threshold` | GET | Eligibility threshold status | student |
| `/api/student/attendance/logs` | GET | Per-period attendance log | student |
| `/api/student/attendance/live` | GET | Live session view (acknowledge / confirm self) | student |
| `/api/student/attendance/overview` · `/heatmap` · `/attendance-calendar` | GET | Attendance visualisations | student |
| `/api/student/attendance/condonation` | POST/GET | Apply / view condonation (in condonation band) | student |
| `/api/student/attendance/dispute` | POST | Raise attendance dispute | student |
| `/api/student/class-confirmations/today` | GET | Today's CONFIRMED / CANCELLED / SUBSTITUTE_REQ / PENDING strip | student |
| `/api/student/timetable` | GET | My timetable | student |
| `/api/security/locations` | GET | Campus locations (map/presence) | student, worker, operator, supervisor, hostel_manager, principal, admin, sysadmin |

**Student UI surfaces:** `src/app/(student)/student/today-class` (live period
status + rate-session), `attendance/*`, `gate-pass` → redirects `/student/passes`
(QR), `/movements/[id]` (one gate scan in full: who/way/gate/time/operator/manual).

---

## 4. Operator / Supervisor — gate entry & exit

Operator home widgets: `Scanner` (lg), `RecentScans` (md), `GateStatusBadge` (sm).
Supervisor home widgets: `ShiftBar` (lg), `GateWall` (md), `TeamRoster` (md).
`TIER.OPERATOR = [operator, principal, admin, sysadmin]`.

| Endpoint | Method | Purpose | Role gate |
|---|---|---|---|
| `/api/gate/scan` | POST | Record an IN/OUT scan (lockdown, gate-hold, idempotency, audit-on-reject via `recordScan`) | TIER.OPERATOR |
| `/api/operator/manual-entry` | GET/POST | Manual entry for valid pass (no scanner) | TIER.OPERATOR |
| `/api/operator/lookup` | GET | Find person by unique id | TIER.OPERATOR |
| `/api/operator/last-scan` · `/recent-scans/summary` | GET | Recent scan feeds | operator, supervisor, admin, sysadmin |
| `/api/operator/scans/[id]/category` · `/edits` | POST | Categorise / correct a scan (audit-trailed) | TIER.OPERATOR |
| `/api/operator/claim-gate` | POST | Claim a gate kiosk | operator, supervisor, sysadmin |
| `/api/operator/mode` | POST | Set gate mode (step-up MFA) | admin, sysadmin, supervisor |
| `/api/operator/gate/device-health` | POST | Report scanner device health | operator, supervisor, admin, sysadmin |
| `/api/operator/security-presence` · `/emergency-dispatch` | POST | Security presence / SOS dispatch | operator, supervisor, admin, sysadmin |
| `/api/operator/kiosk-session` | POST | Kiosk PIN auth (kiosk login) | *(kiosk PIN path)* |
| `/api/gate/logs` | GET | Gate log list | admin, sysadmin, operator |
| `/api/gate/device-push` | POST | **Biometric terminal push (ADMS/ZKTeco)** — device token, no user session | `X-Device-Token` / `DEVICE_PUSH_SECRET` |
| `/api/visitors` | GET/POST/PUT | Visitor register | operator, admin, sysadmin |
| `/api/visitors/me/check-in` · `/check-out` | POST | Visitor self check-in/out | visitor |
| `/api/visitors/freeze` | POST | Freeze visitor | admin, sysadmin, principal, supervisor |
| `/api/gates` · `/api/gates/schedule/current` | GET/POST | Gate registry + today's gate schedule | GET live list; mutations admin-gated |
| `/api/admin/gates` | GET/POST | Gate CRUD | admin, sysadmin |

**Operator UI:** `src/app/(operator)/gate`, `gate/[gateId]`, `gate/visitor-scan`,
`operator/kiosk-pin`, `operator/gate-records`.
**Supervisor UI:** `src/app/(supervisor)/supervisor/gates/{live,wall,activity,cejos}`.

---

## 5. Staff — self attendance + duty

Staff home widgets: `MyDay` (lg), `DutyRoster` (md).

| Endpoint | Method | Purpose | Role gate |
|---|---|---|---|
| `/api/staff/attendance/check-in` · `/check-out` | POST | Self check-in/out at gate | staff, admin, sysadmin |
| `/api/staff/attendance/movement` | GET/POST | My movement log | staff, admin, sysadmin |
| `/api/staff/attendance/missed-scan` | POST | Report a missed scan | staff, admin, sysadmin |
| `/api/staff/tasks/list` · `/[taskId]/action` | GET/POST | Duty tasks | staff, admin, sysadmin |
| `/api/staff/circulars` · `/[announcementId]/acknowledge` | GET/POST | Circulars + ack | staff, admin, sysadmin |
| `/api/staff/workplace` · `/requests` · `/requests-status` | GET/POST | Workplace, leave/maintenance requests | staff, admin, sysadmin |
| `/api/staff/roster` | GET | Duty roster | principal, vp, admin, sysadmin |

**Staff UI:** `src/app/(approver)/staff`, `src/app/learning-center/staff`.

---

## 6. HOD / Principal / VP — department daily oversight

HOD home widgets: `MorningBrief` (lg), `DepartmentPulse` (md),
`ApprovalsInbox` (md), `DeptClassReviewsCard` (md). HOD capability:
`class.confirm.on_behalf`.

| Endpoint | Method | Purpose | Role gate |
|---|---|---|---|
| `/api/hod/classes` · `/[id]` | GET | Department classes | hod, dean, principal, vp, supervisor, admin, sysadmin |
| `/api/hod/classes/[id]/attendance` | GET | Class attendance drill-down | hod, dean, principal, vp, supervisor, admin, sysadmin |
| `/api/hod/students/attendance` | GET | Student attendance (dept) | hod, dean, principal, vp, supervisor, admin, sysadmin |
| `/api/hod/attendance-sessions` | GET/POST | Attendance sessions | hod, admin, sysadmin |
| `/api/hod/faculty/[id]/classes` | GET | A faculty member's classes | hod, admin, sysadmin, principal, vp |
| `/api/hod/schedule` | GET/POST | Dept timetable (holiday-aware) | GET: hod, faculty, admin, sysadmin · POST: hod, admin, sysadmin |
| `/api/classes` · `/generate` | GET/POST | Class registry + generation | hod, admin, sysadmin |
| `/api/classes/[id]` | GET/PATCH/DELETE | Class CRUD | GET: hod, faculty, admin, sysadmin · mutations: hod, admin |
| `/api/classes/[id]/students` | GET | Class roster | hod, faculty, admin, sysadmin |
| `/api/classes/[id]/attendance` | GET/POST | Today's class attendance | faculty, hod, admin, sysadmin |
| `/api/attendance/condonation/[id]` | GET/POST/PATCH | Approve/reject condonation | hod, principal, admin, sysadmin |

---

## 7. Timetable clock (the "no manual re-config" flow)

- `classes.is_active` stays **true** while the semester is active — the clock is
  the published timetable + `class_periods`, not a manual switch.
- Timetable studio (`src/server/services/autonomous/timetable-studio.ts`) reads
  `institution.sections.is_active`, `class_sections.is_active`,
  `section_memberships.membership_status = 'ACTIVE'`.
- Faculty see their day via `/api/faculty/my-classes` +
  `/api/faculty/attendance/upcoming`; students via `/api/student/timetable` +
  `today-class` (LIVE / UPCOMING / ENDED / MISSED / SUBSTITUTED).
- Crons: `/api/cron/class-confirmation-prompts` (≈1h before start),
  `/api/cron/class-review-prompt`.

---

## 8. Attendance policy engine (tiered rules — DB-driven, zero code)

Source: `src/lib/policy-engine.ts` + `src/server/policy/attendance-verdict.ts`.
Config row: `public.config_exam_eligibility_rules`.

| Tier | Rule | Default |
|---|---|---|
| Eligible (hall ticket) | `aggregatePct >= eligibleMinPct` | 75% |
| Condonation band | `condonationMinPct <= pct < eligibleMinPct` → condonation is the remedy | floor 65% |
| Detention | `pct < condonationMinPct` → detention; `detentionForfeitsCieMarks` (default true) | — |

Changing a threshold = a DB row change, no deploy. The verdict resolver reads
**real data only** (no fabricated mid-term bonus; `bonusEvents = 0` until a
source exists).

---

## 9. Class-session confirmation (the `class.confirm` flow)

1. Cron prompts faculty ≈1h before the slot (`/api/cron/class-confirmation-prompts`).
2. Faculty answers YES/NO via `/api/faculty/attendance/confirm` (or
   `/api/class-sessions/[sessionId]/confirm` for confirm / request-substitute).
   Ownership is verified — nobody confirms someone else's session. HOD/VP/
   principal/admin/sysadmin may confirm **on behalf** (`class.confirm.on_behalf`).
3. YES → students get a "class confirmed" notification (MyDayStrip).
   NO → cancellation recorded with reason; class-in-charge + HOD notified; no
   false zero-attendance gap.
4. Student reads state via `/api/student/class-confirmations/today`:
   CONFIRMED / CANCELLED / SUBSTITUTE_REQ / PENDING (never fabricated).

---

## 10. UI-edit starting points (daily UX)

| Role | Highest-leverage daily screens | Current widgets |
|---|---|---|
| Faculty | `attendance/take`, `attendance/pre-class` (confirm), `attendance/live` | TodayTimetable, AttendanceQuickTake, NextClassCard |
| Student | `today-class`, `attendance`, `/student/passes` (QR), `/movements/[id]` | TodayStatus, ActivePassCard |
| Operator | `(operator)/gate`, `gate/[gateId]`, `gate-records` | Scanner, RecentScans, GateStatusBadge |
| Supervisor | `supervisor/gates/live`, `gates/wall` | ShiftBar, GateWall, TeamRoster |
| Staff | `(approver)/staff`, check-in/out | MyDay, DutyRoster |
| HOD | `hierarchy`, ApprovalsInbox | MorningBrief, DepartmentPulse, ApprovalsInbox |

Role configs live in `src/config/roles/<role>.ts` (identity, vocabulary, home
widgets, capabilities, onboarding). Capability ids are the gate for "view ≠ act
≠ approve" — edit capabilities there, not by hardcoding in pages.
