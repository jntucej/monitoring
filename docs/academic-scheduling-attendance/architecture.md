# Academic Scheduling & Attendance — Architecture

Source: repository inspection (`src/app/api`, `src/lib/attendance`, `src/server/services/autonomous/timetable-studio.ts`, `database/migrations`).

## Domain ownership (discovered)

| Domain | Existing source | Authority |
|---|---|---|
| Timetable entries | `institution.timetable_entries` (table), `/api/admin/timetable/entries` | POST gated by `canManageTimetable`; validated by `checkEntryConflicts`; persisted via `withOutboxTransaction` + event `timetable_entry_created` |
| Timetable publish | `/api/admin/timetable/publish` → `publishTimetable()` | Atomic promotion of DRAFT entries + template in one outbox transaction; conflicts → HTTP 409 diagnostics |
| Timetable lint/conflicts | `checkEntryConflicts(tenantId, EntryCandidate)` in `timetable-studio.ts` | server-side faculty/room/section/span clash detection |
| Timetable entry lifecycle | `entries/[id]/route.ts` | per-entry PATCH/DELETE |
| Attendance roster/summary | `src/lib/attendance/types.ts`, `/api/attendance_records/route.ts` | read-only projection over authoritative DB |
| Live sessions | `src/lib/attendance/session-store.ts` | **in-memory demo store with hardcoded fictional roster** — does NOT persist across restarts, does not use the DB; violates the no-fabrication rule |
| Attendance statuses | `AttendanceStatus` in `types.ts` | present/absent/late/partial/excused/pending/not_scheduled |
| Attendance disputes | `20270116000002_attendance_disputes.sql`, `20270131000050_attendance_condonations_and_policy.sql`, `/api/faculty/attendance/student-disputes` | student correction requests + HOD review |
| Session reviews | `20270129000008_class_session_reviews.sql`, `/api/class-sessions/[sessionId]/review` | post-class review records |
| Class sessions | `/api/class-sessions/[sessionId]`, `/confirm`, `/confirm-bulk`, `/live`, `/confirmations` | session lifecycle + confirmations |
| Faculty attendance | `/api/faculty/attendance/session`, `/roster`, `/take`, `/confirm`, `/export`, `/lock`, `/upcoming`, `/amend` | faculty attendance operations |
| Timetable roles | `src/lib/timetable-roles.ts` | `TIMETABLE_VIEW_ROLES`, `TIMETABLE_MANAGE_ROLES`, `TIMETABLE_TENANT_ID` |
| Audit | generic `addAudit` + outbox transaction | `timetable_entry_created` event emitted on entry create |

## Decision: no new backend invented

The timetable create → validate → publish path already exists server-side. The frontend UI to drive it does not. The attendance live-session store is an in-memory demo with fabricated data — it must not be used as a second source of truth; any real attendance work must read from `/api/attendance_records`, `/api/class-sessions`, and `/api/faculty/attendance/*`.

## Roles

- `TIMETABLE_VIEW_ROLES` / `TIMETABLE_MANAGE_ROLES` (see `src/lib/timetable-roles.ts`) gate timetable read/write.
- Faculty attendance routes use `/api/faculty/attendance/*`.
- HOD review uses `/api/faculty/attendance/student-disputes`.
