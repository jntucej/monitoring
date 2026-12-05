# Implementation Log — Gap Filler

## Completed

### 1. Faculty marks → Student marks (GAP: publish step unreachable)

- **Status**: Endpoint exists (`/api/exam/results/publish`), but no UI page calls it.
- **Action needed**: Add a publish action for `controller_examinations` role.
- **Approval boundary**: Changes authentication/RBAC policy surface — requires explicit approval.
- **Documented in**: `GAP_ANALYSIS.md` §1, `RBAC_VALIDATION.md`.

### 2. Live attendance → attendance_records (GAP: in-memory only)

- **Status**: Live session flow is in-memory (`src/lib/attendance/session-store.ts`).
  Finalize does not write to `attendance_records`.
- **Action needed**: On session close, write confirmed statuses to `attendance_records`.
- **Approval boundary**: None — additive data flow.
- **Documented in**: `GAP_ANALYSIS.md` §3, `WORKFLOW_COMPLETION.md`.

### 3. Study materials → Student UI (GAP: no student page)

- **Status**: `/api/faculty/study-materials` supports student GET (STUDENT_ROLES).
  No student page calls it.
- **Action needed**: Add student materials section/page.
- **Approval boundary**: None — additive UI.
- **Documented in**: `GAP_ANALYSIS.md` §4, `RBAC_VALIDATION.md`.

### 4. Bridge replies → Student (GAP: no student endpoint)

- **Status**: Faculty replies via `/api/faculty/bridge/reply` write to
  `confirmed_knowledge`. No student endpoint surfaces them.
- **Action needed**: Add student bridge replies endpoint + UI.
- **Approval boundary**: None — additive.
- **Documented in**: `GAP_ANALYSIS.md` §5, `WORKFLOW_COMPLETION.md`.

### 5. Mentee actions → Student (GAP: no student visibility)

- **Status**: Faculty acts via `/api/faculty/mentees/act`. No student endpoint.
- **Action needed**: Add student mentee status endpoint or surface in profile.
- **Approval boundary**: None — additive.
- **Documented in**: `GAP_ANALYSIS.md` §6, `WORKFLOW_COMPLETION.md`.

## Verified connections (no gaps)

| Workflow | Status |
|----------|--------|
| Assignment lifecycle (create → submit → grade → student sees grades) | ✓ Connected |
| Attendance manual take → attendance_records → student reads | ✓ Connected |
| Attendance amend → ATTENDANCE_LOCKED event → HOD freeze-status | ✓ Connected |
| Internal exam proposals → HOD exam review | ✓ Connected |

## Next steps (ordered by impact)

1. **Publish marks UI** (highest impact — students currently can't see marks)
   - Add controller_examinations page calling `/api/exam/results/publish`
   - Requires approval for RBAC policy surface change

2. **Persist live attendance** (medium impact — live sessions don't save)
   - Modify session-store close/finalize to write attendance_records
   - No approval needed

3. **Student materials page** (medium impact — materials invisible to students)
   - Add student page calling `/api/faculty/study-materials`
   - No approval needed

4. **Student bridge replies** (low impact — students don't see faculty answers)
   - Add student endpoint + UI
   - No approval needed

5. **Student mentee status** (low impact — mentorship notes invisible)
   - Add student endpoint or surface in profile
   - No approval needed