# Dashboard Structure — Faculty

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