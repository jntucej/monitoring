# Dashboard Structure — Faculty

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
