# STATE — Frontend Deep Drill-Down

**Phase:** Batch 3 (student drill-down + cross-record connectivity)
**Last updated:** 2026-12-05

## Done (Batch 3)
- **Connected student record nodes**: today-class session cards now link
  `subjectCode` → `/student/subject/[code]` and `facultyId` → `/student/faculty/[id]`
  (dead ends fixed; only render when the id is present, so no fake affordances).
- **Created `/student/faculty/[id]`** (new route): student faculty profile node —
  contact / my-attendance / their subjects / next actions. Fixes the provably-dead
  link at `subject/[code]/page.tsx:130` (`/student/faculty/[id]` had no route).
- **Mocked `/api/student/subject-detail` + `/api/student/faculty-profile`** in
  `studentData.ts` (spread into MOCK_DATA) so both drill-downs render real data
  in mock mode (subject page previously fell to the catch-all → error state).
- Chain verified 200: today-class → subject(DBMS/CSE/Maths) → faculty(f-2) → back.

## Verified
- `npx tsc --noEmit` clean on all touched files.
- Routes 200: `/student/faculty/f-2`, `/student/subject/{DBMS,CSE,Maths}`, `/student/today-class`.
- Single `next-server` (CPU-capped) on 3000.

## Next action
- Batch 4: connect the next highest-value student record — e.g. attendance
  session record → subject/faculty, and guardian/parent view of the same nodes.

## Gates
- No backend/API/DB/RBAC changes. New route is additive; mock corpus only.