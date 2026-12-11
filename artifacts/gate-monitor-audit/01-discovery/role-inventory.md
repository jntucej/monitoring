# Role Inventory — Gate Monitor (RBAC Discovery)

Evidence-driven inventory of every user role found in actual source. Generated from:
- `src/lib/roles.ts` ROLES registry (canonical identifiers), lines 6-57
- `src/server/policy/roles.ts` TIER groups, lines 3-19
- `src/server/policy/routes.ts` ALL_ROLES + default routes, lines 3-33 / 35+
- `src/config/roles/*.ts` ROLE_CONFIGS (capabilities + dashboard home widgets), index.ts lines 42-71
- `src/app/api/**` requiredRole: / withAuthorization guards (per-endpoint RBAC)
- `database/migrations/20261010000000_role_registry.sql` (DB CHECK constraint + config_roles_registry)
- `database/migrations/20271207000001_add_statutory_committee_roles.sql` (committee roles)
- `database/seeds/seed-21-roles.sql` + `scripts/reset-role-passwords.sql` (seeded identities)

## Role registries (42 canonical roles)

The canonical registry is `src/lib/roles.ts` (ROLES const, lines 6-57, 42 keys incl. warden-removed note):

| # | Role value | Label / source note |
|---|-----------|--------------------|
| 1 | admin | `src/lib/roles.ts:8` |
| 2 | sysadmin | `src/lib/roles.ts:9` — SUPER_ADMIN, is_super=true (migration 20261010000000) |
| 3 | operator | `src/lib/roles.ts:7` — kiosk role, is_kiosk_default (seed-21-roles.sql:74) |
| 4 | supervisor | `src/lib/roles.ts:10` |
| 5 | principal | `src/lib/roles.ts:26` — absorbs legacy warden (20261125000001) |
| 6 | faculty | `src/lib/roles.ts:19` |
| 7 | staff | `src/lib/roles.ts:20` |
| 8 | worker | `src/lib/roles.ts:21` |
| 9 | visitor | `src/lib/roles.ts:22` |
| 10 | student | `src/lib/roles.ts:14` |
| 11 | parent | `src/lib/roles.ts:12` |
| 12 | guardian | `src/lib/roles.ts:11` |
| 13 | hod | `src/lib/roles.ts:13` |
| 14 | vice_principal | `src/lib/roles.ts:27` |
| 15 | exam_branch | `src/lib/roles.ts:29` |
| 16 | oie | `src/lib/roles.ts:28` |
| 17 | hostel_manager | `src/lib/roles.ts:25` |
| 18 | deputy_warden | `src/lib/roles.ts:24` |
| 19 | caretaker | `src/lib/roles.ts:23` |
| 20 | exam_superintendent | `src/lib/roles.ts:30` |
| 21 | mess_incharge | `src/lib/roles.ts:31` |
| 22 | emo | `src/lib/roles.ts:32` |
| 23 | dean | `src/lib/roles.ts:34` |
| 24 | chief_warden | `src/lib/roles.ts:35` |
| 25 | controller_examinations | `src/lib/roles.ts:36` |
| 26 | addl_controller_academic | `src/lib/roles.ts:37` |
| 27 | addl_controller_results | `src/lib/roles.ts:38` |
| 28 | addl_controller_automation | `src/lib/roles.ts:39` |
| 29 | hostel | `src/lib/roles.ts:56` — LEGACY, re-export of hostel_manager config (`src/config/roles/hostel.ts`), kept for approver-surface compat |
| 30 | council | `src/lib/roles.ts:45`, migration 20271207000001 — statutory/advisory committee |
| 31 | senate | `src/lib/roles.ts:46`, same migration |
| 32 | board_of_studies | `src/lib/roles.ts:47` |
| 33 | curricular_advisory | `src/lib/roles.ts:48` |
| 34 | iqac | `src/lib/roles.ts:49` |
| 35 | academic_audit | `src/lib/roles.ts:50` |
| 36 | anti_ragging_committee | `src/lib/roles.ts:51` |
| 37 | grievance_committee | `src/lib/roles.ts:52` |
| 38 | timetable_committee | `src/lib/roles.ts:53` |
| 39 | estate_committee | `src/lib/roles.ts:54` |

### Legacy / non-registry role strings found in code

| String | Status | Evidence |
|--------|--------|---------|
| warden | REMOVED from Role type 2026-11; folded into principal | `src/lib/roles.ts:15-18`; migration 20261125000001; landing route kept at `src/server/policy/routes.ts:50`; still INSERTed by `database/seeds/seed-21-roles.sql:28` and still allowed by DB CHECK until consolidated |
| subject_faculty | routing-only alias, NOT in ROLES/ALL_ROLES | `src/server/policy/routes.ts:52` -> `/faculty/subject` |
| jntuhcej | institution seed, not a user role | `database/migrations/20270203000000_universityos_core.sql:17` (institutions table); login identity JNTUHCJ only referenced in `scripts/reset-role-passwords.sql:23` |
| warden_or_principal / principal_or_vp | workflow stage pseudo-roles, not user roles | `src/lib/permission-workflow.ts:27-48` (ROLE_STAGE_PERMISSIONS / WORKFLOW_STAGES); queried as `current_stage` in `src/app/api/principal/dashboard/route.ts:64` |
| academic_council | governance-matrix approver token, not registered | `database/migrations/20270205000063_hod_os_contract.sql:255` |
## Tier groups + escalation hierarchy (as encoded)

`src/server/policy/roles.ts:3-19` (TIER const):

| Tier | Members | Used by |
|------|---------|---------|
| TIER.PUBLIC | (none) | anonymous access |
| TIER.SELF | (any authenticated role) | self-scoped endpoints |
| TIER.APPROVER | principal, vice_principal, exam_branch, oie, hostel_manager, deputy_warden, caretaker, hod, staff, supervisor, exam_superintendent | `requiredRole: TIER.APPROVER` — 1 endpoint: `src/app/api/exam/superintendent/route.ts` |
| TIER.OPERATOR | operator, principal, admin, sysadmin | ~12 endpoints incl. `src/app/api/gate/scan/route.ts` |
| TIER.ADMIN | admin, sysadmin | `src/app/api/admin/exceptions/route.ts` |
| TIER.SYSADMIN | sysadmin | (reserved) |
| TIER.MESS_INCHARGE | mess_incharge, principal, admin, sysadmin | ~13 `/api/mess/*` endpoints |
| TIER.APP | 19 interactive roles: admin, sysadmin, principal, vice_principal, hod, oie, exam_branch, exam_superintendent, faculty, staff, worker, supervisor, operator, hostel_manager, deputy_warden, caretaker, mess_incharge, student, parent, guardian, visitor | "any authenticated user" surfaces |

Privilege flags: `PRIVILEGED_ROLES = [sysadmin, admin]`, `SUPER_ADMIN_ROLES = [sysadmin]` — `src/lib/roles.ts:63-66`.
DB: `config_roles_registry` marks sysadmin the only `is_super` role (`database/migrations/20261010000000_role_registry.sql:38-39`).

### Escalation ladders encoded in source

1. **Hostel permissions chain (L1->L4)** — `src/lib/permission-workflow-pure.ts:11-15`:
   `caretaker -> deputy_warden -> hostel_manager -> principal` (warden normalizes to hostel_manager, line 41).
   `ROLE_STAGE_PERMISSIONS` (`src/lib/permission-workflow.ts:27-41`): sysadmin/admin hold `"*"` (bypass all stages);
   other roles limited to their stage. `WORKFLOW_STAGES` (lines 43-48):
   - hostel: [caretaker, deputy_warden, hostel_manager, principal]
   - exam: [hod, oie, exam_branch, vice_principal, principal]
   - memo / staff_leave: [hod, vice_principal, principal]
   - lab_access: [faculty, hod, principal]
   DB mirror: `permissions` table escalation columns — `database/migrations/20261201000000_hostel_hierarchy_and_type_selection.sql`.

2. **DR automation escalation** — `database/migrations/20270105000004_dr_automation_controls.sql:50-54`:
   L1 sysadmin @0min (telegram/email) -> L2 sysadmin @15min (+sms) -> L3 principal @60min -> L4 admin @240min.

3. **Gate-scan privilege ladder** — `src/server/policy/gate-access.ts:51-70` (`assertOperatorGateMatch`):
   operator restricted to assigned gate (or default Main Campus Gate `5f2183c9-...` when unassigned, lines 10, 22-32);
   supervisor scoped to `supervisedGates` (`src/server/policy/gate-scope.ts:25-34`); admin/sysadmin/principal exempt (all-gate, gate-scope.ts:11-13,36).

4. **Governance matrix quorum** — `database/migrations/20270131000055_versioned_policy_tables.sql:60+`:
   `governance_matrix.eligible_roles` per action key; e.g. `edit_debarred_status` = 2-person quorum from
   `['principal','oie']` (`20270205000063_hod_os_contract.sql:254`), `publish_regulation` from
   `['principal','academic_council']`. T0 committee roles (council/senate/iqac/...) are registered as approvers but
   "No API route lists them yet" (`src/lib/roles.ts:40-44` comment) — ratify-only, not operational. Quorum hardening for
   committee actions: `20271222000002_committee_admin_only_quorum.sql`.
## Per-role detail

Endpoint counts = number of `src/app/api/**` route files whose guard (`requiredRole:` array or TIER expansion in `withAuthorization`) admits that role. `TIER.APP` (19 interactive roles) and `TIER.SELF` (any authenticated user) grant self-scoped access on many more surfaces. Full per-role endpoint lists in Appendix A (machine-generated).

### `sysadmin` — Privileged (SUPER)

- **Landing route** (`src/server/policy/routes.ts:35+`): `/sysadmin`
- **Dashboard home widgets** (`src/config/roles/sysadmin.ts` `home:[]`): CommandCenter, DockerFleetPanel, HealthScore
- **Declared capabilities** (13): sysadmin, fleet.view, cron.view, drift.view, drift.resolve, users.manage, rbac.manage, audit.view, policy.publish, outbox.view, llm.circuit, emergency.command, retention.manage
- **Direct requiredRole endpoint count**: 225
  - `src/app/api/academic-status/route.ts`
  - `src/app/api/access-requests/[id]/decide/route.ts`
  - `src/app/api/access-requests/route.ts`
  - `src/app/api/analytics/advanced/route.ts`
  - `src/app/api/analytics/campus/route.ts`
  - `src/app/api/analytics/daily-stats/route.ts`
  - `src/app/api/analytics/daily/route.ts`
  - `src/app/api/analytics/enhanced/route.ts`
  - `src/app/api/analytics/export/route.ts`
  - `src/app/api/analytics/occupancy/retrain/route.ts`
  - … 215 more (see Appendix A)

### `admin` — Privileged

- **Landing route** (`src/server/policy/routes.ts:35+`): `/admin`
- **Dashboard home widgets** (`src/config/roles/admin.ts` `home:[]`): CampusStatusBar, GateHealth, UserStats
- **Declared capabilities** (13): admin, campus.view, gates.view, gates.manage, users.manage, classes.manage, attendance.view, attendance.amend, complaints.view, complaints.route, audit.view, policy.view, policy.draft
- **Direct requiredRole endpoint count**: 222
  - `src/app/api/academic-status/route.ts`
  - `src/app/api/access-requests/[id]/decide/route.ts`
  - `src/app/api/access-requests/route.ts`
  - `src/app/api/analytics/advanced/route.ts`
  - `src/app/api/analytics/campus/route.ts`
  - `src/app/api/analytics/daily-stats/route.ts`
  - `src/app/api/analytics/daily/route.ts`
  - `src/app/api/analytics/enhanced/route.ts`
  - `src/app/api/analytics/export/route.ts`
  - `src/app/api/analytics/occupancy/retrain/route.ts`
  - … 212 more (see Appendix A)

### `principal` — Operational & Approver

- **Landing route** (`src/server/policy/routes.ts:35+`): `/principal/approvals`
- **Dashboard home widgets** (`src/config/roles/principal.ts` `home:[]`): ChainImpact, EmergencyPulse, StrategicScorecard
- **Declared capabilities** (5): principal, class.review.view, vp.inbound.view, vp.inbound.respond, dashboard.live-classes.view
- **Direct requiredRole endpoint count**: 98
  - `src/app/api/academic-status/route.ts`
  - `src/app/api/access-requests/[id]/decide/route.ts`
  - `src/app/api/access-requests/route.ts`
  - `src/app/api/analytics/campus/route.ts`
  - `src/app/api/attendance/condonation/[id]/route.ts`
  - `src/app/api/circulars/route.ts`
  - `src/app/api/class/[id]/leaderboard.csv/route.ts`
  - `src/app/api/class/[id]/leaderboard/route.ts`
  - `src/app/api/complaints/monthly-review/route.ts`
  - `src/app/api/exam/access-exceptions/route.ts`
  - … 88 more (see Appendix A)

### `vice_principal` — Operational & Approver

- **Landing route** (`src/server/policy/routes.ts:35+`): `/vice-principal`
- **Dashboard home widgets** (`src/config/roles/vice_principal.ts` `home:[]`): ApprovalsQueue, DepartmentPerformance, PrincipalBridge
- **Declared capabilities** (7): vp.bridge.flag, vp.bridge.view, vp.notes.create, delegation.vp.view, dashboard.live-classes.view, exam.coordination.view, hostel.aggregate.view
- **Direct requiredRole endpoint count**: 18
  - `src/app/api/academic-status/route.ts`
  - `src/app/api/analytics/campus/route.ts`
  - `src/app/api/circulars/route.ts`
  - `src/app/api/exam/access-exceptions/route.ts`
  - `src/app/api/exam/access/route.ts`
  - `src/app/api/exam/candidate-attendance/route.ts`
  - `src/app/api/exam/superintendent/route.ts`
  - `src/app/api/faculty/attendance/confirm/route.ts`
  - `src/app/api/faculty/attendance/export/route.ts`
  - `src/app/api/faculty/attendance/upcoming/route.ts`
  - … 8 more (see Appendix A)

### `dean` — Privileged

- **Landing route** (`src/server/policy/routes.ts:35+`): `/admin`
- **Dashboard home widgets** (`src/config/roles/dean.ts` `home:[]`): ApprovalsInbox, DepartmentPulse, InstitutionalAcademicReport, MorningBrief
- **Declared capabilities** (3): dean, academic.overview.view, academic.approvals.view
- **Direct requiredRole endpoint count**: 9
  - `src/app/api/academic-status/route.ts`
  - `src/app/api/class/[id]/leaderboard.csv/route.ts`
  - `src/app/api/class/[id]/leaderboard/route.ts`
  - `src/app/api/faculty/attendance/export/route.ts`
  - `src/app/api/faculty/study-materials/route.ts`
  - `src/app/api/me/scope/route.ts`
  - `src/app/api/me/sessions/[id]/revoke/route.ts`
  - `src/app/api/me/sessions/revoke-others/route.ts`
  - `src/app/api/me/sessions/route.ts`

### `supervisor` — Operational

- **Landing route** (`src/server/policy/routes.ts:35+`): `/supervisor`
- **Dashboard home widgets** (`src/config/roles/supervisor.ts` `home:[]`): GateWall, ShiftBar, TeamRoster
- **Declared capabilities** (10): supervisor, supervisor.shift.view, supervisor.shift.manage, supervisor.gate.view, supervisor.team.view, supervisor.handover.view, supervisor.handover.log, supervisor.ticket.view, supervisor.ticket.escalate, supervisor.cctv.view
- **Direct requiredRole endpoint count**: 60
  - `src/app/api/access-requests/route.ts`
  - `src/app/api/analytics/campus/route.ts`
  - `src/app/api/exam/superintendent/route.ts`
  - `src/app/api/faculty/attendance/export/route.ts`
  - `src/app/api/gate/stream/route.ts`
  - `src/app/api/gate/verify-leave-chain/route.ts`
  - `src/app/api/gates/route.ts`
  - `src/app/api/operator/claim-gate/route.ts`
  - `src/app/api/operator/entry-type/route.ts`
  - `src/app/api/operator/gate/device-health/route.ts`
  - … 50 more (see Appendix A)

### `operator` — Operational

- **Landing route** (`src/server/policy/routes.ts:35+`): `/operator`
- **Dashboard home widgets** (`src/config/roles/operator.ts` `home:[]`): GateStatusBadge, RecentScans, Scanner
- **Declared capabilities** (8): operator, operator.scan, operator.recent.view, operator.status.view, operator.exception.log, operator.cctv.view, operator.cctv.fault, operator.manual-entry
- **Direct requiredRole endpoint count**: 51
  - `src/app/api/access-requests/route.ts`
  - `src/app/api/analytics/daily/route.ts`
  - `src/app/api/analytics/occupancy/route.ts`
  - `src/app/api/circulars/my-inbox/route.ts`
  - `src/app/api/faculty/attendance/student-disputes/route.ts`
  - `src/app/api/gate/scan/mess/route.ts`
  - `src/app/api/gate/scan/route.ts`
  - `src/app/api/gate/stream/route.ts`
  - `src/app/api/gate/verify-face/route.ts`
  - `src/app/api/gate/verify-leave-chain/route.ts`
  - … 41 more (see Appendix A)

### `staff` — Operational

- **Landing route** (`src/server/policy/routes.ts:35+`): `/staff`
- **Dashboard home widgets** (`src/config/roles/staff.ts` `home:[]`): DutyRoster, MyDay
- **Declared capabilities** (8): staff, staff.duties.view, staff.duties.log, staff.shift.view, staff.request.submit, staff.request.view, staff.mess.view, staff.incident.view
- **Direct requiredRole endpoint count**: 25
  - `src/app/api/access-requests/route.ts`
  - `src/app/api/circulars/my-inbox/route.ts`
  - `src/app/api/circulars/route.ts`
  - `src/app/api/exam/superintendent/route.ts`
  - `src/app/api/faculty/attendance/route.ts`
  - `src/app/api/faculty/attendance/upcoming/route.ts`
  - `src/app/api/faculty/route.ts`
  - `src/app/api/me/scope/route.ts`
  - `src/app/api/me/sessions/[id]/revoke/route.ts`
  - `src/app/api/me/sessions/revoke-others/route.ts`
  - … 15 more (see Appendix A)

### `worker` — Operational

- **Landing route** (`src/server/policy/routes.ts:35+`): `/worker`
- **Dashboard home widgets** (`src/config/roles/worker.ts` `home:[]`): MyDay, TaskQueue
- **Declared capabilities** (7): worker, worker.tasks.view, worker.tasks.complete, worker.shift.view, worker.handover.view, worker.handover.log, worker.ticket.view
- **Direct requiredRole endpoint count**: 12
  - `src/app/api/access-requests/route.ts`
  - `src/app/api/circulars/my-inbox/route.ts`
  - `src/app/api/operator/my-schedule/route.ts`
  - `src/app/api/persons/[uniqueId]/history/route.ts`
  - `src/app/api/persons/[uniqueId]/route.ts`
  - `src/app/api/workers/assignments/route.ts`
  - `src/app/api/workers/attendance/route.ts`
  - `src/app/api/workers/my-shift/route.ts`
  - `src/app/api/workers/my-work-orders/route.ts`
  - `src/app/api/workers/my-work/route.ts`
  - … 2 more (see Appendix A)

### `visitor` — End-user

- **Landing route** (`src/server/policy/routes.ts:35+`): `/visitor`
- **Dashboard home widgets** (`src/config/roles/visitor.ts` `home:[]`): HostInfo, VisitCountdown
- **Declared capabilities** (6): visitor, visitor.pass.view, visitor.visit.countdown, visitor.host.view, visitor.campus.wayfinding.view, visitor.check-in
- **Direct requiredRole endpoint count**: 4
  - `src/app/api/visitors/me/check-in/route.ts`
  - `src/app/api/visitors/me/check-out/route.ts`
  - `src/app/api/visitors/mine/route.ts`
  - `src/app/api/visitors/route.ts`

### `student` — End-user

- **Landing route** (`src/server/policy/routes.ts:35+`): `/student`
- **Dashboard home widgets** (`src/config/roles/student.ts` `home:[]`): ActivePassCard, CampusPulseStrip, ContextCard, TodayStatus
- **Declared capabilities** (23): student, campus.entry, campus.exit, credential.view, movement.view, classes.view, attendance.view, day.out.request, hostel.leave.apply, hostel.leave.view, curfew.view, hostel.occupancy.view, expected-return.view, overstay.view, return-gate.view, mess.off.request, assignment.view, mess.view, marks.view, exams.view, fees.view, scholarships.view, library.view
- **Direct requiredRole endpoint count**: 31
  - `src/app/api/access-requests/route.ts`
  - `src/app/api/circulars/my-inbox/route.ts`
  - `src/app/api/class/[id]/leaderboard.csv/route.ts`
  - `src/app/api/class/[id]/leaderboard/route.ts`
  - `src/app/api/exam/hall-ticket-eligibility/route.ts`
  - `src/app/api/faculty/assignments/route.ts`
  - `src/app/api/faculty/materials/route.ts`
  - `src/app/api/faculty/study-materials/route.ts`
  - `src/app/api/hub/student/route.ts`
  - `src/app/api/me/presence/route.ts`
  - … 21 more (see Appendix A)

### `parent` — End-user (family)

- **Landing route** (`src/server/policy/routes.ts:35+`): `/guardian`
- **Dashboard home widgets** (`src/config/roles/parent.ts` `home:[]`): inherited from GUARDIAN_CONFIG (`parent.ts:13` spreads GUARDIAN_CONFIG); no own home override
- **Declared capabilities** (10): guardian, guardian.child.status.view, guardian.child.movement.view, guardian.child.attendance.view, guardian.child.mess.view, guardian.pass.request, guardian.pass.status.view, guardian.visit.schedule, guardian.alerts.view, guardian.contact.otp (inherited from guardian)
- **Direct requiredRole endpoint count**: 13
  - `src/app/api/faculty/materials/route.ts`
  - `src/app/api/guardian/links/reverify/route.ts`
  - `src/app/api/guardian/verify/route.ts`
  - `src/app/api/parent/child-activity/route.ts`
  - `src/app/api/parent/leave/acknowledge/route.ts`
  - `src/app/api/parent/now/route.ts`
  - `src/app/api/parent/weekly-digest/route.ts`
  - `src/app/api/persons/[uniqueId]/history/route.ts`
  - `src/app/api/persons/[uniqueId]/route.ts`
  - `src/app/api/persons/route.ts`
  - … 3 more (see Appendix A)

### `guardian` — End-user (family)

- **Landing route** (`src/server/policy/routes.ts:35+`): `/guardian`
- **Dashboard home widgets** (`src/config/roles/guardian.ts` `home:[]`): ChildStatusCard, LastSeenCard
- **Declared capabilities** (10): guardian, guardian.child.status.view, guardian.child.movement.view, guardian.child.attendance.view, guardian.child.mess.view, guardian.pass.request, guardian.pass.status.view, guardian.visit.schedule, guardian.alerts.view, guardian.contact.otp
- **Direct requiredRole endpoint count**: 12
  - `src/app/api/circulars/my-inbox/route.ts`
  - `src/app/api/faculty/materials/route.ts`
  - `src/app/api/guardian/links/reverify/route.ts`
  - `src/app/api/guardian/verify/route.ts`
  - `src/app/api/parent/child-activity/route.ts`
  - `src/app/api/parent/leave/acknowledge/route.ts`
  - `src/app/api/parent/now/route.ts`
  - `src/app/api/parent/weekly-digest/route.ts`
  - `src/app/api/persons/[uniqueId]/history/route.ts`
  - `src/app/api/persons/[uniqueId]/route.ts`
  - … 2 more (see Appendix A)

### `faculty` — Academic

- **Landing route** (`src/server/policy/routes.ts:35+`): `/faculty/permissions`
- **Dashboard home widgets** (`src/config/roles/faculty.ts` `home:[]`): AttendanceQuickTake, ClassReviewsWidget, NextClassCard, TodayTimetable
- **Declared capabilities** (6): faculty, class.review.view, class.review.reply, class.confirm, assignment.view, dashboard.live-classes.view
- **Direct requiredRole endpoint count**: 47
  - `src/app/api/access-requests/route.ts`
  - `src/app/api/circulars/my-inbox/route.ts`
  - `src/app/api/circulars/route.ts`
  - `src/app/api/class/[id]/leaderboard.csv/route.ts`
  - `src/app/api/class/[id]/leaderboard/route.ts`
  - `src/app/api/faculty-assignments/route.ts`
  - `src/app/api/faculty/assignments/route.ts`
  - `src/app/api/faculty/attendance/amend/route.ts`
  - `src/app/api/faculty/attendance/confirm/route.ts`
  - `src/app/api/faculty/attendance/export/route.ts`
  - … 37 more (see Appendix A)

### `hod` — Operational & Approver

- **Landing route** (`src/server/policy/routes.ts:35+`): `/hod`
- **Dashboard home widgets** (`src/config/roles/hod.ts` `home:[]`): ApprovalsInbox, DepartmentPulse, DeptClassReviewsCard, MorningBrief
- **Declared capabilities** (3): hod, class.review.view, dashboard.live-classes.view
- **Direct requiredRole endpoint count**: 43
  - `src/app/api/academic-status/route.ts`
  - `src/app/api/access-requests/route.ts`
  - `src/app/api/analytics/campus/route.ts`
  - `src/app/api/attendance/condonation/[id]/route.ts`
  - `src/app/api/circulars/my-inbox/route.ts`
  - `src/app/api/circulars/route.ts`
  - `src/app/api/class/[id]/leaderboard.csv/route.ts`
  - `src/app/api/class/[id]/leaderboard/route.ts`
  - `src/app/api/exam/superintendent/route.ts`
  - `src/app/api/faculty-assignments/[id]/route.ts`
  - … 33 more (see Appendix A)

### `exam_branch` — Academic & Exam

- **Landing route** (`src/server/policy/routes.ts:35+`): `/exam-branch`
- **Dashboard home widgets** (`src/config/roles/exam_branch.ts` `home:[]`): DiscrepancyRadar, ExamCalendar
- **Declared capabilities**: none — RBAC enforced at API boundary via withAuthorization, not capability array (RBAC.md:228-240)
- **Direct requiredRole endpoint count**: 10
  - `src/app/api/exam/access-exceptions/route.ts`
  - `src/app/api/exam/access/route.ts`
  - `src/app/api/exam/eligibility-rules/route.ts`
  - `src/app/api/exam/hall-tickets/generate/route.ts`
  - `src/app/api/exam/superintendent/route.ts`
  - `src/app/api/oie/bridge/reply-or-recall/route.ts`
  - `src/app/api/oie/rcrv/process/route.ts`
  - `src/app/api/oie/regulations/draft-and-lint/route.ts`
  - `src/app/api/oie/results/publish-or-hold/route.ts`
  - `src/app/api/oie/state/route.ts`

### `oie` — Academic & Exam

- **Landing route** (`src/server/policy/routes.ts:35+`): `/oie`
- **Dashboard home widgets** (`src/config/roles/oie.ts` `home:[]`): DecisionHistory, DecisionQueue
- **Declared capabilities** (1): oie
- **Direct requiredRole endpoint count**: 15
  - `src/app/api/analytics/campus/route.ts`
  - `src/app/api/exam/access-exceptions/route.ts`
  - `src/app/api/exam/access/route.ts`
  - `src/app/api/exam/candidate-attendance/route.ts`
  - `src/app/api/exam/eligibility-rules/route.ts`
  - `src/app/api/exam/superintendent/route.ts`
  - `src/app/api/faculty/attendance/export/route.ts`
  - `src/app/api/gate/stream/route.ts`
  - `src/app/api/oie/bridge/reply-or-recall/route.ts`
  - `src/app/api/oie/harness/route.ts`
  - … 5 more (see Appendix A)

### `exam_superintendent` — Academic & Exam

- **Landing route** (`src/server/policy/routes.ts:35+`): `/exam/superintendent`
- **Dashboard home widgets** (`src/config/roles/exam_superintendent.ts` `home:[]`): ExamDayCommand, IncidentFeed
- **Declared capabilities**: none — RBAC enforced at API boundary via withAuthorization, not capability array (RBAC.md:228-240)
- **Direct requiredRole endpoint count**: 10
  - `src/app/api/exam/access-exceptions/route.ts`
  - `src/app/api/exam/access/route.ts`
  - `src/app/api/exam/superintendent/route.ts`
  - `src/app/api/faculty/attendance/export/route.ts`
  - `src/app/api/oie/bridge/reply-or-recall/route.ts`
  - `src/app/api/oie/harness/route.ts`
  - `src/app/api/oie/rcrv/process/route.ts`
  - `src/app/api/oie/regulations/draft-and-lint/route.ts`
  - `src/app/api/oie/results/publish-or-hold/route.ts`
  - `src/app/api/oie/state/route.ts`

### `controller_examinations` — Academic & Exam

- **Landing route** (`src/server/policy/routes.ts:35+`): `/oie`
- **Dashboard home widgets** (`src/config/roles/controller_examinations.ts` `home:[]`): DecisionHistory, DecisionQueue
- **Declared capabilities**: none — RBAC enforced at API boundary via withAuthorization, not capability array (RBAC.md:228-240)
- **Direct requiredRole endpoint count**: 2
  - `src/app/api/exam/eligibility-rules/route.ts`
  - `src/app/api/exam/results/publish/route.ts`

### `addl_controller_academic` — Academic & Exam

- **Landing route** (`src/server/policy/routes.ts:35+`): `/exam-branch`
- **Dashboard home widgets** (`src/config/roles/addl_controller_academic.ts` `home:[]`): DiscrepancyRadar, ExamCalendar
- **Declared capabilities**: none — RBAC enforced at API boundary via withAuthorization, not capability array (RBAC.md:228-240)
- **Direct requiredRole endpoint count**: 1
  - `src/app/api/faculty/marks/correct/route.ts`

### `addl_controller_results` — Academic & Exam

- **Landing route** (`src/server/policy/routes.ts:35+`): `/exam-branch`
- **Dashboard home widgets** (`src/config/roles/addl_controller_results.ts` `home:[]`): DiscrepancyRadar, ExamCalendar
- **Declared capabilities**: none — RBAC enforced at API boundary via withAuthorization, not capability array (RBAC.md:228-240)
- **Direct requiredRole endpoint count**: 1
  - `src/app/api/exam/results/process/route.ts`

### `addl_controller_automation` — Academic & Exam

- **Landing route** (`src/server/policy/routes.ts:35+`): `/exam-branch`
- **Dashboard home widgets** (`src/config/roles/addl_controller_automation.ts` `home:[]`): DiscrepancyRadar, ExamCalendar
- **Declared capabilities**: none — RBAC enforced at API boundary via withAuthorization, not capability array (RBAC.md:228-240)
- **Direct requiredRole endpoint count**: 1
  - `src/app/api/exam/hall-tickets/generate/route.ts`

### `caretaker` — Hostel chain

- **Landing route** (`src/server/policy/routes.ts:35+`): `/hostel/permissions`
- **Dashboard home widgets** (`src/config/roles/caretaker.ts` `home:[]`): SLACountdown, TicketQueue
- **Declared capabilities** (9): caretaker, caretaker.ticket.view, caretaker.ticket.create, caretaker.ticket.assign, caretaker.ticket.close, caretaker.slal.view, caretaker.esc.view, caretaker.evidence.view, caretaker.emergency.view
- **Direct requiredRole endpoint count**: 10
  - `src/app/api/caretaker/mess/check-on/route.ts`
  - `src/app/api/caretaker/mess/presence/route.ts`
  - `src/app/api/caretaker/mess/report/route.ts`
  - `src/app/api/caretaker/mess/route.ts`
  - `src/app/api/caretaker/students/route.ts`
  - `src/app/api/exam/superintendent/route.ts`
  - `src/app/api/mess/live/route.ts`
  - `src/app/api/mess/special-items/route.ts`
  - `src/app/api/mess/violations/route.ts`
  - `src/app/api/workers/shifts/route.ts`

### `deputy_warden` — Hostel chain

- **Landing route** (`src/server/policy/routes.ts:35+`): `/deputy-warden`
- **Dashboard home widgets** (`src/config/roles/deputy_warden.ts` `home:[]`): CurfewCountdown, GateMovement, IncidentFeed
- **Declared capabilities** (8): dw.curfew.view, dw.curfew.manage, dw.gate.view, dw.incident.view, dw.incident.ack, dw.pass.approve, dw.occupancy.view, dw.escalate
- **Direct requiredRole endpoint count**: 5
  - `src/app/api/exam/superintendent/route.ts`
  - `src/app/api/faculty/attendance/export/route.ts`
  - `src/app/api/hostel-manager/incidents/route.ts`
  - `src/app/api/hostel-manager/rooms/allot/route.ts`
  - `src/app/api/mess/violations/route.ts`

### `hostel_manager` — Hostel chain

- **Landing route** (`src/server/policy/routes.ts:35+`): `/hostel-manager`
- **Dashboard home widgets** (`src/config/roles/hostel_manager.ts` `home:[]`): AllocationQueue, RoomOccupancyHeatmap
- **Declared capabilities** (8): hm.occupancy.view, hm.occupancy.manage, hm.leave.view, hm.leave.approve, hm.incident.view, hm.incident.resolve, hm.mess.rebate.view, hm.escalate
- **Direct requiredRole endpoint count**: 17
  - `src/app/api/caretaker/mess/check-on/route.ts`
  - `src/app/api/caretaker/mess/presence/route.ts`
  - `src/app/api/caretaker/mess/report/route.ts`
  - `src/app/api/caretaker/mess/route.ts`
  - `src/app/api/caretaker/students/route.ts`
  - `src/app/api/circulars/route.ts`
  - `src/app/api/exam/superintendent/route.ts`
  - `src/app/api/hostel-manager/incidents/route.ts`
  - `src/app/api/hostel-manager/rooms/allot/route.ts`
  - `src/app/api/mess/interest-polls/[id]/result/route.ts`
  - … 7 more (see Appendix A)

### `chief_warden` — Hostel chain (leadership)

- **Landing route** (`src/server/policy/routes.ts:35+`): `/principal/approvals`
- **Dashboard home widgets** (`src/config/roles/chief_warden.ts`): none of its own — `chief_warden.ts:13` spreads HOSTEL_MANAGER_CONFIG, so RoomOccupancyHeatmap/AllocationQueue widgets
- **Declared capabilities** (8): hm.occupancy.view, hm.occupancy.manage, hm.leave.view, hm.leave.approve, hm.incident.view, hm.incident.resolve, hm.mess.rebate.view, hm.escalate (inherited from hostel_manager)
- **Direct requiredRole endpoint count**: 5
  - `src/app/api/academic-status/route.ts`
  - `src/app/api/hostel-manager/incidents/[id]/escalate/route.ts`
  - `src/app/api/hostel-manager/incidents/route.ts`
  - `src/app/api/hostel-manager/rooms/allot/route.ts`
  - `src/app/api/mess/reconcile/route.ts`

### `hostel` — Hostel chain — legacy alias of hostel_manager

- **Landing route** (`src/server/policy/routes.ts:44`): `hostel -> /hostel-manager`
- **Dashboard home widgets** (`src/config/roles/hostel.ts`): none of its own — legacy re-export of HOSTEL_MANAGER_CONFIG (`hostel.ts:17-19`), inherits hostel_manager widgets
- **Declared capabilities** (8): hm.occupancy.view, hm.occupancy.manage, hm.leave.view, hm.leave.approve, hm.incident.view, hm.incident.resolve, hm.mess.rebate.view, hm.escalate (inherited from hostel_manager)
- **Direct requiredRole endpoint count**: 0

   - **Evidence**: legacy key, `src/lib/roles.ts:56`; `src/config/roles/hostel.ts` = re-export of HOSTEL_MANAGER_CONFIG with id overridden; landing route `hostel -> /hostel-manager` (`routes.ts`); config_roles_registry row `hostel` present in `database/migrations/20261010000000_role_registry.sql`? (insert list: warden row only; hostel registered via 20261201000000 hostel-hierarchy migration).
### `mess_incharge` — Mess

- **Landing route** (`src/server/policy/routes.ts:35+`): `/mess`
- **Dashboard home widgets** (`src/config/roles/mess_incharge.ts` `home:[]`): MealDayBoard, MenuOfDay, TokenScanCounter
- **Declared capabilities** (8): mess.eligibility.view, mess.menu.view, mess.menu.manage, mess.token.view, mess.special.view, mess.special.approve, mess.attendance.view, mess.rebate.view
- **Direct requiredRole endpoint count**: 25
  - `src/app/api/gate/scan/mess/route.ts`
  - `src/app/api/mess/analytics/route.ts`
  - `src/app/api/mess/arrivals/route.ts`
  - `src/app/api/mess/attendance/route.ts`
  - `src/app/api/mess/bills/route.ts`
  - `src/app/api/mess/consumption/route.ts`
  - `src/app/api/mess/days/route.ts`
  - `src/app/api/mess/interest-polls/[id]/close/route.ts`
  - `src/app/api/mess/interest-polls/[id]/result/route.ts`
  - `src/app/api/mess/interest-polls/route.ts`
  - … 15 more (see Appendix A)

### `emo` — Facilities (estate/office)

- **Landing route** (`src/server/policy/routes.ts:40`): `emo -> /emo`
- **Dashboard home widgets** (`src/config/roles/emo.ts` `home:[]`): IncidentRadar, ResolutionStreak (emo.ts:22-25); signature widget IncidentRadar
- **Declared capabilities** (1): emo
- **Direct requiredRole endpoint count**: 0

   - **Note**: EMO has only the self `id` capability (presentation config exists: `src/config/roles/emo.ts`, home widgets IncidentRadar/ResolutionStreak, RBAC.md lists EMO under 'presentation-only' roles at line ~232). No requiredRole endpoint admits `emo` directly.
### `council` — Statutory committee (T0, approval-only)

- **Landing route**: unmapped in `getDefaultRouteForRole` (`src/server/policy/routes.ts:35+`) -> /login fallback
- **Dashboard home widgets** none — no `src/config/roles/council.ts` config file exists (absent from ROLE_CONFIGS, `index.ts:42-71`); graphite baseline
- **Declared capabilities**: none — RBAC enforced at API boundary via withAuthorization, not capability array (RBAC.md:228-240)
- **Direct requiredRole endpoint count**: 0

   - **Evidence**: registered in `src/lib/roles.ts:40-54` (T0 comment) + `database/migrations/20271207000001_add_statutory_committee_roles.sql` (DB CHECK + config_roles_registry, all is_privileged=FALSE, is_active=TRUE). No API route currently admits them; governance_matrix + escalation ladders are the intended wiring ('follow-up', `src/lib/roles.ts:42-44`). Committee quorum hardening: `20271222000002_committee_admin_only_quorum.sql`.
### `senate` — Statutory committee (T0, approval-only)

- **Landing route**: unmapped in `getDefaultRouteForRole` (`src/server/policy/routes.ts:35+`) -> /login fallback
- **Dashboard home widgets** none — no `src/config/roles/senate.ts` config file exists (absent from ROLE_CONFIGS, `index.ts:42-71`); graphite baseline
- **Declared capabilities**: none — RBAC enforced at API boundary via withAuthorization, not capability array (RBAC.md:228-240)
- **Direct requiredRole endpoint count**: 0

   - **Evidence**: registered in `src/lib/roles.ts:40-54` (T0 comment) + `database/migrations/20271207000001_add_statutory_committee_roles.sql` (DB CHECK + config_roles_registry, all is_privileged=FALSE, is_active=TRUE). No API route currently admits them; governance_matrix + escalation ladders are the intended wiring ('follow-up', `src/lib/roles.ts:42-44`). Committee quorum hardening: `20271222000002_committee_admin_only_quorum.sql`.
### `board_of_studies` — Statutory committee (T0, approval-only)

- **Landing route**: unmapped in `getDefaultRouteForRole` (`src/server/policy/routes.ts:35+`) -> /login fallback
- **Dashboard home widgets** none — no `src/config/roles/board_of_studies.ts` config file exists (absent from ROLE_CONFIGS, `index.ts:42-71`); graphite baseline
- **Declared capabilities**: none — RBAC enforced at API boundary via withAuthorization, not capability array (RBAC.md:228-240)
- **Direct requiredRole endpoint count**: 0

   - **Evidence**: registered in `src/lib/roles.ts:40-54` (T0 comment) + `database/migrations/20271207000001_add_statutory_committee_roles.sql` (DB CHECK + config_roles_registry, all is_privileged=FALSE, is_active=TRUE). No API route currently admits them; governance_matrix + escalation ladders are the intended wiring ('follow-up', `src/lib/roles.ts:42-44`). Committee quorum hardening: `20271222000002_committee_admin_only_quorum.sql`.
### `curricular_advisory` — Statutory committee (T0, approval-only)

- **Landing route**: unmapped in `getDefaultRouteForRole` (`src/server/policy/routes.ts:35+`) -> /login fallback
- **Dashboard home widgets** none — no `src/config/roles/curricular_advisory.ts` config file exists (absent from ROLE_CONFIGS, `index.ts:42-71`); graphite baseline
- **Declared capabilities**: none — RBAC enforced at API boundary via withAuthorization, not capability array (RBAC.md:228-240)
- **Direct requiredRole endpoint count**: 0

   - **Evidence**: registered in `src/lib/roles.ts:40-54` (T0 comment) + `database/migrations/20271207000001_add_statutory_committee_roles.sql` (DB CHECK + config_roles_registry, all is_privileged=FALSE, is_active=TRUE). No API route currently admits them; governance_matrix + escalation ladders are the intended wiring ('follow-up', `src/lib/roles.ts:42-44`). Committee quorum hardening: `20271222000002_committee_admin_only_quorum.sql`.
### `iqac` — Statutory committee (T0, approval-only)

- **Landing route**: unmapped in `getDefaultRouteForRole` (`src/server/policy/routes.ts:35+`) -> /login fallback
- **Dashboard home widgets** none — no `src/config/roles/iqac.ts` config file exists (absent from ROLE_CONFIGS, `index.ts:42-71`); graphite baseline
- **Declared capabilities**: none — RBAC enforced at API boundary via withAuthorization, not capability array (RBAC.md:228-240)
- **Direct requiredRole endpoint count**: 0

   - **Evidence**: registered in `src/lib/roles.ts:40-54` (T0 comment) + `database/migrations/20271207000001_add_statutory_committee_roles.sql` (DB CHECK + config_roles_registry, all is_privileged=FALSE, is_active=TRUE). No API route currently admits them; governance_matrix + escalation ladders are the intended wiring ('follow-up', `src/lib/roles.ts:42-44`). Committee quorum hardening: `20271222000002_committee_admin_only_quorum.sql`.
### `academic_audit` — Statutory committee (T0, approval-only)

- **Landing route**: unmapped in `getDefaultRouteForRole` (`src/server/policy/routes.ts:35+`) -> /login fallback
- **Dashboard home widgets** none — no `src/config/roles/academic_audit.ts` config file exists (absent from ROLE_CONFIGS, `index.ts:42-71`); graphite baseline
- **Declared capabilities**: none — RBAC enforced at API boundary via withAuthorization, not capability array (RBAC.md:228-240)
- **Direct requiredRole endpoint count**: 0

   - **Evidence**: registered in `src/lib/roles.ts:40-54` (T0 comment) + `database/migrations/20271207000001_add_statutory_committee_roles.sql` (DB CHECK + config_roles_registry, all is_privileged=FALSE, is_active=TRUE). No API route currently admits them; governance_matrix + escalation ladders are the intended wiring ('follow-up', `src/lib/roles.ts:42-44`). Committee quorum hardening: `20271222000002_committee_admin_only_quorum.sql`.
### `anti_ragging_committee` — Statutory committee (T0, approval-only)

- **Landing route**: unmapped in `getDefaultRouteForRole` (`src/server/policy/routes.ts:35+`) -> /login fallback
- **Dashboard home widgets** none — no `src/config/roles/anti_ragging_committee.ts` config file exists (absent from ROLE_CONFIGS, `index.ts:42-71`); graphite baseline
- **Declared capabilities**: none — RBAC enforced at API boundary via withAuthorization, not capability array (RBAC.md:228-240)
- **Direct requiredRole endpoint count**: 0

   - **Evidence**: registered in `src/lib/roles.ts:40-54` (T0 comment) + `database/migrations/20271207000001_add_statutory_committee_roles.sql` (DB CHECK + config_roles_registry, all is_privileged=FALSE, is_active=TRUE). No API route currently admits them; governance_matrix + escalation ladders are the intended wiring ('follow-up', `src/lib/roles.ts:42-44`). Committee quorum hardening: `20271222000002_committee_admin_only_quorum.sql`.
### `grievance_committee` — Statutory committee (T0, approval-only)

- **Landing route**: unmapped in `getDefaultRouteForRole` (`src/server/policy/routes.ts:35+`) -> /login fallback
- **Dashboard home widgets** none — no `src/config/roles/grievance_committee.ts` config file exists (absent from ROLE_CONFIGS, `index.ts:42-71`); graphite baseline
- **Declared capabilities**: none — RBAC enforced at API boundary via withAuthorization, not capability array (RBAC.md:228-240)
- **Direct requiredRole endpoint count**: 0

   - **Evidence**: registered in `src/lib/roles.ts:40-54` (T0 comment) + `database/migrations/20271207000001_add_statutory_committee_roles.sql` (DB CHECK + config_roles_registry, all is_privileged=FALSE, is_active=TRUE). No API route currently admits them; governance_matrix + escalation ladders are the intended wiring ('follow-up', `src/lib/roles.ts:42-44`). Committee quorum hardening: `20271222000002_committee_admin_only_quorum.sql`.
### `timetable_committee` — Statutory committee (T0, approval-only)

- **Landing route**: unmapped in `getDefaultRouteForRole` (`src/server/policy/routes.ts:35+`) -> /login fallback
- **Dashboard home widgets** none — no `src/config/roles/timetable_committee.ts` config file exists (absent from ROLE_CONFIGS, `index.ts:42-71`); graphite baseline
- **Declared capabilities**: none — RBAC enforced at API boundary via withAuthorization, not capability array (RBAC.md:228-240)
- **Direct requiredRole endpoint count**: 0

   - **Evidence**: registered in `src/lib/roles.ts:40-54` (T0 comment) + `database/migrations/20271207000001_add_statutory_committee_roles.sql` (DB CHECK + config_roles_registry, all is_privileged=FALSE, is_active=TRUE). No API route currently admits them; governance_matrix + escalation ladders are the intended wiring ('follow-up', `src/lib/roles.ts:42-44`). Committee quorum hardening: `20271222000002_committee_admin_only_quorum.sql`.
### `estate_committee` — Statutory committee (T0, approval-only)

- **Landing route**: unmapped in `getDefaultRouteForRole` (`src/server/policy/routes.ts:35+`) -> /login fallback
- **Dashboard home widgets** none — no `src/config/roles/estate_committee.ts` config file exists (absent from ROLE_CONFIGS, `index.ts:42-71`); graphite baseline
- **Declared capabilities**: none — RBAC enforced at API boundary via withAuthorization, not capability array (RBAC.md:228-240)
- **Direct requiredRole endpoint count**: 0

   - **Evidence**: registered in `src/lib/roles.ts:40-54` (T0 comment) + `database/migrations/20271207000001_add_statutory_committee_roles.sql` (DB CHECK + config_roles_registry, all is_privileged=FALSE, is_active=TRUE). No API route currently admits them; governance_matrix + escalation ladders are the intended wiring ('follow-up', `src/lib/roles.ts:42-44`). Committee quorum hardening: `20271222000002_committee_admin_only_quorum.sql`.
### `warden` — LEGACY — removed from Role type 2026-11 (folded into principal)

- **Landing route** (`src/server/policy/routes.ts:50`): `warden -> /principal` (folded legacy role keeps a landing route)
- **Declared capabilities**: none — RBAC enforced at API boundary via withAuthorization, not capability array (RBAC.md:228-240)
- **Direct requiredRole endpoint count**: 0

   - **Evidence**: `src/lib/roles.ts:15-18` (removal note); migration `20261125000001_warden_principal_consolidation.sql` reassigns live rows; `src/server/policy/routes.ts:50` keeps `warden -> /principal` landing; `database/seeds/seed-21-roles.sql:28` still INSERTs a warden account; `src/lib/permission-workflow-pure.ts:41` normalizes warden stage -> hostel_manager; `database/migrations/20261112000001_mess_system_full.sql:110` falls back mess_incharge from warden rows.

## Appendix A — endpoint admission matrix (machine-generated)

Direct `requiredRole:` / TIER expansion per role (27 roles admitted by at least one API guard). Counts reflect route files under `src/app/api/**`. TIER.APP / TIER.SELF surfaces (any authenticated user) are not expanded per role.

| Role | Endpoint count | Sample endpoints |
|------|---------------|------------------|
| `sysadmin` | 225 | `academic-status/route.ts`, `access-requests/[id]/decide/route.ts`, `access-requests/route.ts`, `analytics/advanced/route.ts`  +221 more |
| `admin` | 222 | `academic-status/route.ts`, `access-requests/[id]/decide/route.ts`, `access-requests/route.ts`, `analytics/advanced/route.ts`  +218 more |
| `principal` | 98 | `academic-status/route.ts`, `access-requests/[id]/decide/route.ts`, `access-requests/route.ts`, `analytics/campus/route.ts`  +94 more |
| `supervisor` | 60 | `access-requests/route.ts`, `analytics/campus/route.ts`, `exam/superintendent/route.ts`, `faculty/attendance/export/route.ts`  +56 more |
| `operator` | 51 | `access-requests/route.ts`, `analytics/daily/route.ts`, `analytics/occupancy/route.ts`, `circulars/my-inbox/route.ts`  +47 more |
| `faculty` | 47 | `access-requests/route.ts`, `circulars/my-inbox/route.ts`, `circulars/route.ts`, `class/[id]/leaderboard.csv/route.ts`  +43 more |
| `hod` | 43 | `academic-status/route.ts`, `access-requests/route.ts`, `analytics/campus/route.ts`, `attendance/condonation/[id]/route.ts`  +39 more |
| `student` | 31 | `access-requests/route.ts`, `circulars/my-inbox/route.ts`, `class/[id]/leaderboard.csv/route.ts`, `class/[id]/leaderboard/route.ts`  +27 more |
| `staff` | 25 | `access-requests/route.ts`, `circulars/my-inbox/route.ts`, `circulars/route.ts`, `exam/superintendent/route.ts`  +21 more |
| `mess_incharge` | 25 | `gate/scan/mess/route.ts`, `mess/analytics/route.ts`, `mess/arrivals/route.ts`, `mess/attendance/route.ts`  +21 more |
| `vice_principal` | 18 | `academic-status/route.ts`, `analytics/campus/route.ts`, `circulars/route.ts`, `exam/access-exceptions/route.ts`  +14 more |
| `hostel_manager` | 17 | `caretaker/mess/check-on/route.ts`, `caretaker/mess/presence/route.ts`, `caretaker/mess/report/route.ts`, `caretaker/mess/route.ts`  +13 more |
| `oie` | 15 | `analytics/campus/route.ts`, `exam/access-exceptions/route.ts`, `exam/access/route.ts`, `exam/candidate-attendance/route.ts`  +11 more |
| `parent` | 13 | `faculty/materials/route.ts`, `guardian/links/reverify/route.ts`, `guardian/verify/route.ts`, `parent/child-activity/route.ts`  +9 more |
| `guardian` | 12 | `circulars/my-inbox/route.ts`, `faculty/materials/route.ts`, `guardian/links/reverify/route.ts`, `guardian/verify/route.ts`  +8 more |
| `worker` | 12 | `access-requests/route.ts`, `circulars/my-inbox/route.ts`, `operator/my-schedule/route.ts`, `persons/[uniqueId]/history/route.ts`  +8 more |
| `exam_superintendent` | 10 | `exam/access-exceptions/route.ts`, `exam/access/route.ts`, `exam/superintendent/route.ts`, `faculty/attendance/export/route.ts`  +6 more |
| `caretaker` | 10 | `caretaker/mess/check-on/route.ts`, `caretaker/mess/presence/route.ts`, `caretaker/mess/report/route.ts`, `caretaker/mess/route.ts`  +6 more |
| `exam_branch` | 10 | `exam/access-exceptions/route.ts`, `exam/access/route.ts`, `exam/eligibility-rules/route.ts`, `exam/hall-tickets/generate/route.ts`  +6 more |
| `dean` | 9 | `academic-status/route.ts`, `class/[id]/leaderboard.csv/route.ts`, `class/[id]/leaderboard/route.ts`, `faculty/attendance/export/route.ts`  +5 more |
| `deputy_warden` | 5 | `exam/superintendent/route.ts`, `faculty/attendance/export/route.ts`, `hostel-manager/incidents/route.ts`, `hostel-manager/rooms/allot/route.ts`  +1 more |
| `chief_warden` | 5 | `academic-status/route.ts`, `hostel-manager/incidents/[id]/escalate/route.ts`, `hostel-manager/incidents/route.ts`, `hostel-manager/rooms/allot/route.ts`  +1 more |
| `visitor` | 4 | `visitors/me/check-in/route.ts`, `visitors/me/check-out/route.ts`, `visitors/mine/route.ts`, `visitors/route.ts`  |
| `controller_examinations` | 2 | `exam/eligibility-rules/route.ts`, `exam/results/publish/route.ts`  |
| `addl_controller_academic` | 1 | `faculty/marks/correct/route.ts`  |
| `addl_controller_automation` | 1 | `exam/hall-tickets/generate/route.ts`  |
| `addl_controller_results` | 1 | `exam/results/process/route.ts`  |

**Roles with no direct API-route admission** (presentation/governance-only, or reachable only via TIER.APP/SELF):
emo, hostel, council, senate, board_of_studies, curricular_advisory, iqac, academic_audit,
anti_ragging_committee, grievance_committee, timetable_committee, estate_committee, warden (legacy).
## Seeded test identities

Sources: `database/seeds/seed-21-roles.sql` (21 accounts: 19 new INSERT + 2 in-place UPDATE),
`scripts/reset-role-passwords.sql` (dev-only password rotation, refuses when `app.is_production` GUC is not explicitly 'false'),
`scripts/generate-seed-roles.mjs` (generator that reads per-role passwords from env vars `ROLES_<ROLE>_PASSWORD`,
bcrypt cost 10, ON CONFLICT DO NOTHING → `scripts/seed-roles.sql`),
`scripts/seed_nf16.js` / `scripts/seed_sysadmin.js` (nf16 sysadmin bootstrap),
`database/migrations/20270205000063_hod_os_contract.sql:238-247` (bootstrap sysadmin/principal with dummy bcrypt hashes).

### seed-21-roles.sql — 21 accounts

| unique_id | role | email | password_hash | password_must_change | Notes |
|-----------|------|-------|---------------|---------------------|-------|
| `HOD` | `hod` | hod@college.edu | NULL (seed) | true | seed-21-roles.sql:23 — reset to `Hod@123` by reset-role-passwords.sql:24 |
| `OIE` | `oie` | oie@college.edu | NULL (seed) | true | seed-21-roles.sql:24 |
| `EXAM_BRANCH` | `exam_branch` | exam@college.edu | NULL (seed) | true | seed-21-roles.sql:25 |
| `FACULTY` | `faculty` | faculty@college.edu | NULL (seed) | true | seed-21-roles.sql:26 |
| `STAFF` | `staff` | staff@college.edu | NULL (seed) | true | seed-21-roles.sql:27 |
| `WARDEN` | `warden` | warden@college.edu | NULL (seed) | true | seed-21-roles.sql:28 — legacy role (removed from Role type; DB rows reassignable via 20261125000001) |
| `DEPUTY_WARDEN` | `deputy_warden` | deputywarden@college.edu | NULL (seed) | true | seed-21-roles.sql:29 — reset to `DeputyWarden@123` (reset:27) |
| `HOSTEL_MANAGER` | `hostel_manager` | hostelmanager@college.edu | NULL (seed) | true | seed-21-roles.sql:30 — reset to `HostelManager@123` (reset:25) |
| `MESS_INCHARGE` | `mess_incharge` | messincharge@college.edu | NULL (seed) | true | seed-21-roles.sql:31 — reset to `MessIncharge@123` (reset:26) |
| `CARETAKER` | `caretaker` | caretaker@college.edu | NULL (seed) | true | seed-21-roles.sql:32 |
| `SUPERVISOR` | `supervisor` | supervisor@college.edu | NULL (seed) | true | seed-21-roles.sql:33 |
| `OPERATOR` | `operator` | operator@college.edu | NULL (seed) | true | seed-21-roles.sql:34 — is_kiosk_default=TRUE (seed:74); reset to `operator123` (reset:22) |
| `JOHN.DOE` | `operator` | john.doe@college.edu | NULL (seed) | true | seed-21-roles.sql:35 — desk operator; reset to `operator123` (reset:22) |
| `STUDENT` | `student` | student@college.edu | NULL (seed) | true | seed-21-roles.sql:36 |
| `GUARDIAN` | `guardian` | guardian@college.edu | NULL (seed) | true | seed-21-roles.sql:37 |
| `VISITOR` | `visitor` | visitor@college.edu | NULL (seed) | true | seed-21-roles.sql:38 |
| `WORKER` | `worker` | worker@college.edu | NULL (seed) | true | seed-21-roles.sql:39 |
| `VICE_PRINCIPAL` | `vice_principal` | viceprincipal@college.edu | NULL (seed) | true | seed-21-roles.sql:40 — reset to `VicePrincipal@123` (reset:28) |
| `ADMIN` | `admin` | admin@college.edu | NULL (seed) | true | seed-21-roles.sql:41 |
| `PRINCIPAL` | `principal` | principal@college.edu | NULL (forced) | true | seed-21-roles.sql:52-60 — in-place UPDATE of pre-existing row (was role='admin', unique_id=9908853084); 'keep password_hash NULL so bootstrap is mandatory' (seed line 51) |
| `SYSADMIN` | `sysadmin` | sysadmin@college.edu | NULL (forced) | true | seed-21-roles.sql:62-70 — in-place UPDATE of pre-existing row (unique_id=nf16, see scripts/seed_nf16.js) |

### Password-rotation status

`scripts/reset-role-passwords.sql` (dev-only, guarded by `app.is_production` GUC):

- line 22: `OPERATOR` + `JOHN.DOE` -> `operator123`
- line 23: `JNTUHCJ` -> `jntuhcej123` (**unique_id not defined by seed-21-roles.sql** — refers to an out-of-seed JNTUHCEJ account; the `jntuhcej` string itself is the seeded *institution* code, `database/migrations/20270203000000_universityos_core.sql:17` — not a user role)
- line 24: `HOD` -> `Hod@123`
- line 25: `HOSTEL_MANAGER` -> `HostelManager@123`
- line 26: `MESS_INCHARGE` -> `MessIncharge@123`
- line 27: `DEPUTY_WARDEN` -> `DeputyWarden@123`
- line 28: `VICE_PRINCIPAL` -> `VicePrincipal@123`

**No seeded password (password_hash = NULL, forced first-login / bootstrap)** — cannot log in via password until set:
HOD, OIE, EXAM_BRANCH, FACULTY, STAFF, WARDEN, DEPUTY_WARDEN, HOSTEL_MANAGER, MESS_INCHARGE,
CARETAKER, SUPERVISOR, OPERATOR, JOHN.DOE, STUDENT, GUARDIAN, VISITOR, WORKER, VICE_PRINCIPAL, ADMIN
(all 19 INSERTed accounts seed `password_hash=NULL`, `pin_must_change=false`, `password_must_change=true`),
plus **PRINCIPAL and SYSADMIN** (in-place UPDATE explicitly keeps hash NULL, seed lines 52-70, comment at line 51).
21/21 seeded accounts are hash-NULL at seed time; only the 7 rotation targets above (OPERATOR, JOHN.DOE, HOD,
HOSTEL_MANAGER, MESS_INCHARGE, DEPUTY_WARDEN, VICE_PRINCIPAL) gain a usable password by running reset-role-passwords.sql.

Other seed files: `database/seeds/faculty_gatekeeper_seed.sql` (class-doubt escalations / confirmed knowledge —
no user accounts, `target_role` values only: faculty etc.); `database/seeds/student_demo_seed.sql` (student demo data);
`scripts/seed_nf16.js` + `scripts/seed_sysadmin.js` (SYSADMIN unique_id='SYSADMIN' bootstrap, role='sysadmin');
`database/migrations/20270205000063_hod_os_contract.sql:238-247` (bootstrap sysadmin + principal with dummy
bcrypt hash `$2a$10$000...` placeholders, ON CONFLICT DO NOTHING).

> No credentials are invented here; plaintext values above are quoted verbatim from the reset script (dev-only).
