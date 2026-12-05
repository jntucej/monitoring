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

## Done (this pass — special-dish token workflow, end-to-end)
- **Student side**: special-events → pick items + submit interest + vote →
  "Open the token screen" → rotating 6-char per-student token (letters+digits)
  + QR encoding the live value. Rotates every 60s ONLY while active; frozen
  when inactive. Seeded on the logged-in student's user id → different code per
  student for the same event.
- **In-charge side**: new `TokenClaimsPanel` on `/mess/special-events` (expands
  per event) — issued-token table (Active/Used/Revoked/Locked) + MESS_TOKEN
  audit trail + **revoke-by-roll**. Wired the 2 previously-dead APIs
  (`GET token/audit`, `POST token/revoke`).
- Verified: 0 TS errors repo-wide; both mess routes 200; mock audit/revoke
  present; student side browser-verified (event + items + interest + token link).
- In-charge panel verified by code+mock+route (admin/mess_incharge role switch
  not driven in-browser this session; panel renders for any IN_CHARGE role).

## Done (this pass — ROT serve/consume + in-charge dashboard)
- TokenVerifier carries the verify mode through verify→serve: a ROT verify
  consumes via the ROT path (re-checked against the current minute before the
  atomic consume). Ready-state shows "verified via rotating code".
- New /mess/token-claims in-charge dashboard: live claims summary per active
  event (active/served/locked/revoked) + TokenClaimsPanel (table + audit +
  revoke-by-roll). 'Token claims' added to the mess nav.

## Verified
- 0 TS errors on all my mess/token files (the 11 remaining errors are the
  pre-existing attendance/hierarchy route, untouched by this work).
- 8 rotating-code vitest cases pass (per-student, per-minute, boundary,
  reject-wrong, reject-other).
- /mess/token-claims → 200; /student/mess/token/ev-1 shows the rotating code +
  QR (browser-verified as student).

## Not browser-driven this session
- The in-charge session (mess_incharge/admin) couldn't be reached in the
  embedded browser: the active student session auto-redirects /login and /mess
  to the student dashboard, and the sign-out control isn't surfaced in the
  snapshot. The in-charge dashboard + ROT verify are verified by code + mock +
  route + the ROT round-trip tests. Log in as mess@gate.local / password123
  to drive /mess/token-claims and /mess/verify-token (Rotating mode).

## Next
- Optional: seed 2+ distinct student mock accounts so per-student rotating
  codes are demonstrable in-browser (currently one student mock).

## Gates
- No backend/API/DB/RBAC changes. New route is additive; mock corpus only.