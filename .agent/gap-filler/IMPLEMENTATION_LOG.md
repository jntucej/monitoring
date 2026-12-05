# Implementation Log — Gap Filler

## All gaps resolved ✅

| # | Gap | Resolution | Status | File(s) |
|---|-----|-----------|--------|---------|
| 1 | Marks locked but never published | `/oie/marks-publish` page calls `/api/exam/results/publish` | ✅ RESOLVED | `src/app/(approver)/oie/marks-publish/page.tsx` |
| 2 | Live attendance not persisted | `persistClosedSession` already writes to `attendance_records` on close | ✅ RESOLVED | `src/app/api/faculty/attendance/session/route.ts` |
| 3 | Study materials no student UI | `/student/materials` page calls `/api/faculty/study-materials` | ✅ RESOLVED | `src/app/(student)/student/materials/page.tsx` |
| 4 | Bridge replies not surfaced | `/api/student/state` reads `confirmed_knowledge` → StudentAuthorityBridge | ✅ RESOLVED | Already existed |
| 5 | Mentee actions invisible to students | `/api/student/mentor` + StudentMentorCard in profile page | ✅ RESOLVED | Already existed |

## New cross-cutting additions (this pass)

| Item | Description | Status | File(s) |
|------|-------------|--------|---------|
| Hierarchy attendance | `/admin/attendance/hierarchy` — unified attendance across staff, faculty, students, security, workers via `/api/attendance/hierarchy` aggregating movement_logs + attendance_records + worker_attendance_logs | ✅ Implemented | `src/app/(admin)/admin/attendance/hierarchy/page.tsx`, `src/app/api/attendance/hierarchy/route.ts` |

## Verified connections (no gaps)

| Workflow | Status |
|----------|--------|
| Assignment lifecycle (create → submit → grade → student sees grades) | ✓ Connected |
| Attendance manual take → attendance_records → student reads | ✓ Connected |
| Live attendance close → attendance_records (persisted) | ✓ Connected |
| Attendance amend → ATTENDANCE_LOCKED event → HOD freeze-status | ✓ Connected |
| Internal exam proposals → HOD exam review | ✓ Connected |
| Bridge replies → confirmed_knowledge → student state feed | ✓ Connected |
| Marks publish → controller → student reads PUBLISHED | ✓ Connected |
| Study materials → student materials page | ✓ Connected |
| Mentee visibility → student mentor card in profile | ✓ Connected |
| Hierarchy attendance → all roles unified | ✓ Connected |

No remaining open gaps.