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
- `npx tsc --noEmit` → **0 errors** repo-wide.
- Routes 200: `/student/faculty/f-2`, `/student/subject/{DBMS,CSE,Maths}`, `/student/today-class`, `/student/attendance`, `/student/attendance-calendar` + all core student pages.
- Mock keys confirmed in `MOCK_DATA` (tsx import check): subject-detail + faculty-profile PRESENT, `facultyId` `f-2` matches the link target.
- **Browser-verified** `/student/faculty/f-2` after mock sign-in: renders Dr. K. Rao / Associate Professor / CSE+DBMS, no error/empty state.
- Single CPU-capped `next-server` on 3000.

## Next action
- Batch 5: connect the mess record graph (done above) — token↔menu↔bill↔reviews↔special-event.
- Open: mess-bill line-item table was verified in source + mock; a final visual pass
  on the bill page after the next dev-server restart is pending (page data fetch
  returned null mid-session due to a stale Turbopack module; re-verify on reload).

## Gates
- No backend/API/DB/RBAC changes. New route is additive; mock corpus only.