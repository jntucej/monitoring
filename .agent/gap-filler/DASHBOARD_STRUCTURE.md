# Dashboard Structure — Faculty

## People Presence (shared infographic across exec dashboards)
One shared, role-agnostic surface — `PeoplePresencePanel`
(`src/components/shared/PeoplePresencePanel.tsx`) — is mounted on the **main
dashboards** of every executive role so each sees "how many people, in / out,
by branch + hostel block, and who":

```
Principal / Vice-Principal / HOD home dashboards
  └─ "Campus People & Attendance" (PeoplePresencePanel)
       ├─ AT-RISK flags pinned FIRST:
       │    · In hostel, not in class today  (in hostel but not going to academics)
       │    · No check-in today
       ├─ IN / OUT / Unknown total tiles  (clickable → state filter)
       ├─ By-branch stacked bars          (clickable → branch filter)
       ├─ Hostel-block hierarchy          (clickable)
       └─ Filtered, CLICKABLE roster ("who")  (branch + role + state filters)
            └─ click a person → their per-student record (/record/user/:id)
```

- **Data**: `GET /api/admin/presence` (extended this batch) now returns the
  named `people` roster + `atRisk` cohorts in addition to the existing
  `byBranch` / `byHostelBlock` / `totals` aggregates. Roles: sysadmin, admin,
  principal, **vice_principal**, **hod**, supervisor, hostel_manager.
- **Design language**: admin-style P/L/A colours — green IN, rose OUT,
  amber unknown/flag.
- **Mock**: `GET /api/admin/presence` is mocked in `src/lib/mock/fetchShim.ts`
  (derives branch/block/people/at-risk from `HOD_STUDENTS`).
- **Tests**: `tests/gate/routes/admin-presence-route.test.ts` (roster + at-risk
  derivation + roster-for-filter).

## Per-student record (shared surface, all professional roles)
One shared surface (`StudentDetail` + `StudentInfographicPanel`) serves HOD,
Principal, Vice-Principal, Supervisor, Admin, Sysadmin. Each role reaches it
through its own directory; the record data comes from ONE self-scoped BFF:

```
/<role>/students            (directory — shared StudentList, rows deep-link)
  └─ /<role>/students/[id]   (per-student record)
       └─ StudentInfographicPanel
            └─ GET /api/students/:id/overview
                 identity · attendance aggregate · verdict
                 14-day P/A/L timeline · 14-day in/out movement · today state
                 · residential (hostel) · complaints
```
- HOD: `/hod/students` → `/hod/students/[id]`
- Principal: `/principal/students` → `/principal/students/[id]`
- Vice-Principal: `/vice-principal/students` → `/vice-principal/students/[id]`

No per-role copies of the record UI — roles differ only in the directory's
`detailHrefPrefix` and which roles the BFF authorises.

## Gate-staff (operator + worker) — self-schedule
The operator desk and worker home both carry a **My Schedule & Post
Allocation** panel (`MySchedulePanel`), fed by the single self-scoped BFF
`GET /api/operator/my-schedule`. Hierarchy:

```
Operator/Worker Home
└── My Schedule & Post Allocation
    ├── Next post        (next published/active security-shift post assignment)
    ├── Upcoming shifts  (next N of own post assignments)
    ├── Working hours    (recurring weekly duty pattern, public.shifts)
    └── Recent history   (last N own shift days, movement_logs IN/OUT)
```

Scheduling/assignment authoring stays supervisor-side
(`security/shifts` + `/publish` + `/assignments` + `/pending-slots`). Operators
only read their own slice. No new route was created — the panel lives on the
existing home pages (per the "consolidate, don't add a page per role" rule).

## Hierarchy

```
Faculty Workbench (/faculty)
├── Attendance
│   ├── /faculty/attendance (register view, OPEN/LOCKED)
│   ├── /faculty/attendance/take (take attendance dashboard)
│   └── /faculty/attendance/live (live session list + detail)
├── CIE Marks
│   ├── /faculty/marks (CIE grid → student detail)
│   └── /faculty/marks/student/[studentId] (student marks detail)
├── Assignments
│   ├── /faculty/assignments (list + create)
│   └── /faculty/assignments/[assignmentId] (detail + completion workflow)
├── Materials
│   └── /faculty/materials (study materials)
├── Academics (consolidated)
│   ├── ?tab=mentees (cohort + advising drawer)
│   ├── ?tab=bridge (knowledge gaps / private vault / escalations)
│   ├── ?tab=evaluations (CIE & lab marks grid)
│   └── ?tab=internal (exam date proposals)
├── Schedule
│   └── /faculty/schedule (?class= focus)
├── Periods
│   └── /faculty/periods/[periodNo] (?classId=)
├── Profile
│   └── /faculty/profile (what I teach → schedule/assignments)
└── Spatial Map
    └── /faculty/spatial-map
```

## HOD dashboard (department-scoped)

```
HOD Today (/hod/home)
├── Department Workforce (NEW)
│   ├── category chips: Faculty / Staff / Security / Workers (+ All)
│   ├── staff-type chips (teaching / office / support / security / …)
│   ├── KPI strip: Present, On campus, Late, Absent
│   ├── person row → movement-record inspector (every IN/OUT today)
│   └── "Full attendance" → /hod/faculty/attendance
└── existing widgets (pulse, faculty care, impact, scorecard, …)

HOD OS Dashboard (/hod/dashboard → Faculty tab)
└── Department Workforce (NEW) — same card, full list

Faculty Attendance (/hod/faculty/attendance)
├── Department Workforce summary card (same component, full list)
└── FacultyAttendanceView (check-in status, punctuality, exceptions)
```

Scope: every person whose `users.department_id` equals the HOD's department.
Staff are sub-categorised by `employee_details.staff_category`
(teaching / office / support / security / maintenance / …).

## Drill-down chain

```
Profile → Class → Schedule (timetable)
Profile → Class → Assignments
Marks → Student detail
Academics → Mentees → Mentee detail
Academics → Bridge → Reply
Academics → Evaluations → Student marks
Academics → Internal → Proposal status
Attendance → Take attendance (class+period)
Attendance → Live session → Student confirm → Finalize
Period detail → Roster → Take attendance / Marks / Live
```
## Student — infographic layer (Batch 10)

```
/student/dashboard
├─ KPI strip (attendance · due today · next class · campus notice)
├─ Campus pulse (read-only infographics, all drill down)
│   ├─ Attendance RingStat .......... → /student/attendance
│   ├─ Assignments DonutStat ........ → /student/assignments
│   ├─ Gate passes DonutStat ........ → /student/passes
│   └─ Campus movement BarList ...... → /student/history
├─ Academics cards (assignments · next exam · next classes · notices)
├─ Quick actions
└─ DrillDownNav "Keep going" → academics · today-class · history · passes · fees · notices

/student/fees         → RingStat (paid %) + BarList (outstanding by type)
/student/library      → RingStat (returned %) + DonutStat (loan status)
/student/scholarships → DonutStat (status) + BarList (awarded by scheme)
/student/history      → DonutStat (IN/OUT) + BarList (activity by gate)
```

All infographic tiles are presentation-only and consume the same read-only
API payloads already used by the page; no new endpoints, no fabricated data.
