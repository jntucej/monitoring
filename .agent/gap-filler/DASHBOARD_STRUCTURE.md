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