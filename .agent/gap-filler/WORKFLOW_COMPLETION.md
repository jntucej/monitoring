# Workflow Completion — Faculty

## Fully connected (vertical slice complete)

| Workflow | Steps | Status |
|----------|-------|--------|
| Assignment lifecycle | Faculty creates → eager PENDING rows → student submits → faculty grades → student sees grades | ✓ Connected |
| Attendance (manual) | Faculty takes attendance → writes attendance_records → student reads | ✓ Connected |
| Attendance (amend) | Faculty amends locked record → ATTENDANCE_LOCKED event → HOD freeze-status reflects | ✓ Connected |
| Internal exam proposals | Faculty proposes → HOD reviews/approves | ✓ Connected |
| Mentees list | Faculty sees cohort + advising drawer | ✓ Connected |
| Marks entry | Faculty enters DRAFT → submits → LOCKED | ✓ Connected (faculty side) |

## Partially connected (gaps remain)

| Workflow | Steps connected | Gap |
|----------|----------------|-----|
| Marks → Student | Faculty DRAFT → LOCKED. Student reads PUBLISHED. | No publish UI (controller_examinations only, endpoint exists) |
| Live attendance | Faculty session → student confirm (in-memory) → finalize | Not persisted to attendance_records |
| Study materials | Faculty uploads → API supports student GET | No student UI calls the endpoint |
| Bridge replies | Faculty replies → confirmed_knowledge | No student endpoint surfaces replies |
| Mentee actions | Faculty acts → mentee_counseling_notes | No student visibility of notes |

## Not started

| Workflow | Reason |
|----------|--------|
| Live attendance → attendance_records | In-memory session store doesn't write to DB |
| Student materials page | No student page calls /api/faculty/study-materials |