# STATE — Frontend Deep Drill-Down

**Phase:** Batch 2 complete (faculty period drill-down)
**Last updated:** 2026-12-05

## Done
- Shared `Breadcrumbs` + `useUrlState` primitives.
- Faculty marks → student mark history drill-down.
- Faculty mentees → mentee advising summary drill-down.
- URL-backed filters on assignments (`status`) and materials (`class`).
- Breadcrumbs on marks, assignments, materials, internal-exams, mentees, attendance, live, live detail.
- **Today's periods → period detail** `/faculty/periods/[periodNo]?classId=...` (time, hall, subjects, roster, today present/absent, quick actions).
- Live attendance + marks now honor `classId`/`periodNo` from the URL.

## Verified
- `npm run typecheck` clean (excluding pre-existing unrelated errors).
- ESLint 0 errors on touched files.
- Routes 200 incl. `/faculty/periods/1?classId=...`, live/marks deep links.

## Next action
- Batch 3: assignment detail (blocked on submissions API — see API_GAPS) and student marks subject drill-down.

## Gates
- No backend/API/DB/RBAC changes made in this batch.
- `API_GAPS.md` holds proposals only; all start `Approval status: NOT REQUESTED`.