# Entity / API Mapping (discovered, not invented)

| Capability | Existing source | Required UI op | Gap |
|---|---|---|---|
| Student enrollment | `institution.sections`, `/api/admin/class-sections/route.ts` | read roster | Roster UI exists in `/api/faculty/attendance/roster`; review UI not surfaced |
| Faculty assignment | `/api/admin/timetable/allocate` (bulk allocate allocations→subject/faculty/room) | read + manage allocation | Manage UI thin; allocate API exists |
| RFID event | existing event pipeline; read via `/api/attendance_records/route.ts` | read evidence | Direct "evidence panel" not built |
| Attendance | `/api/attendance_records`, `/api/faculty/attendance/*` | review + submit | UI for faculty review not surfaced |
| Timetable | `institution.timetable_entries` + `/api/admin/timetable/*` | create/publish/revise | UI not built |
| Session | `/api/class-sessions/*` + `20270129000008_class_session_reviews` | start/confirm/cancel/complete | UI not built |
| Correction | `/api/faculty/attendance/student-disputes` + disputes table | request + HOD review | UI not built |

## Governing rule

A timetable entry is a plan. A class session is the dated instance. Attendance is evidence-derived. None is derived from another at the UI level; each has its own server source.
