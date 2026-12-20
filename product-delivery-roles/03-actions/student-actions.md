# Student — step-by-step actions (how + what happens + evidence)

Source: `docs/roles/student.md` (49 routes), `RBAC.md` Student caps,
`src/app/api/passes/route.ts`, `docs/JNTUH_CEJ_ROLE_HIERARCHY.md` control 3.

## 1. First login (MOCK SSO)
- How: login → student home dashboard (`/student`). Day scholar → class attendance % + today's schedule (`MyDayStrip`); hosteller → curfew countdown + active hostel pass (`ActivePassCard`).
- What happens: nav + capabilities resolve from `WorkspaceContext` (residentialStatus + campusStatus + activeAuthorizations).
- Status: SSO is MOCK/PROTOTYPE (docs/identity/README.md); persona-aware landing is VERIFIED in UI.

## 2. Request a gate pass (`day.out.request` / `hostel.leave.apply` / `mess.off.request`)
- How: `/student/permissions/new` → pick pass type (Late Arrival / Early Leave / Outpass / Medical Leave) → destination/reason/dates → `POST /api/passes`.
- What happens (persona rules, docs/roles/student.md §2):
  - Day scholar: Day Out / Early Leave / Late Arrival = **auto-approved (Self)**.
  - Hosteller Outpass: parent consent → hostel chain `caretaker → deputy_warden → hostel_manager → principal`; **4/month quota**.
- Result: `permissions` row `PENDING` at initial stage; `addNotification` to the stage role + the student's linked guardian ("Pass Request Submitted").
- Track: `/student/request-tracking` or `/student/passes/[ticket]` (approval chain + QR display).
- Side effects: audit `PERMISSION_REQUEST_CREATED`; SLA deadline computed (`SLA_HOURS`); stage notification fan-out.
- Evidence: `src/app/api/passes/route.ts` (handlePost), `docs/roles/student.md`.

## 3. File a complaint
- How: `/student/complaints/new` → `POST /api/complaints` (attachments + cosigners).
- What happens: `complaints` row; `complaint_sla_rules` timers + `complaint_escalation_chains`; real-time resolver timeline at `/student/complaints/[id]`.
- Evidence: `20261022000000_complaints_master.sql`, `docs/roles/student.md §5`.

## 4. SOS (`/student/sos`)
- How: `/student/sos` console.
- What happens: immediate alert to on-duty security.
- Evidence: `docs/roles/student.md §5`.

## 5. Mess (`mess.view`, `mess.off.request`)
- How: `/student/mess/qr` dynamic rotating QR token → redemption at mess; opt-out creates rebate records; special feasts via `/student/mess/special`.
- Evidence: `docs/roles/student.md §4`.

## 6. Academics (`marks.view`, `attendance.view`, `assignment.view`, `exams.view`, `fees.view`, `scholarships.view`)
- How: `/student/marks`, `/student/attendance`, `/student/attendance-calendar`, `/student/assignments`, `/student/exams`, `/student/fees`, `/student/scholarships`.
- What happens: read-only academic views; attendance aggregate + per-subject + calendar breakdown.
- Evidence: `docs/roles/student.md §3`.

## 7. Digital ID / QR (`credential.view`)
- How: `/student/id` (digital student ID + live identity tokens), `/student/qr` (multi-tab QR: identity badge + mess tokens).
- Evidence: `docs/roles/student.md §1`.

## Denied
- Other students' data (RLS), approvals, gate config.

## Evidence
- 49-route inventory: `docs/roles/student.md`.
- caps + when-conditions: `RBAC.md` Student section.
