# Workflow Completion — Faculty

## Connected (all workflows complete)

| Workflow | Steps connected | Status |
|----------|----------------|--------|
| Assignment lifecycle | Faculty creates → eager PENDING rows → student submits → faculty grades → student sees grades | ✓ Connected |
| Attendance (manual) | Faculty takes attendance → writes attendance_records → student reads | ✓ Connected |
| Attendance (live) | Faculty session → student confirm → close → persistClosedSession → attendance_records | ✓ Connected |
| Attendance (amend) | Faculty amends locked record → ATTENDANCE_LOCKED event → HOD freeze-status reflects | ✓ Connected |
| Marks → Student | Faculty DRAFT → LOCKED → Controller PUBLISH → PUBLISHED → Student reads | ✓ Connected |
| Study materials | Faculty uploads → API supports student GET → /student/materials page | ✓ Connected |
| Bridge replies | Faculty replies → confirmed_knowledge → /api/student/state → bridge page | ✓ Connected |
| Mentee visibility | Faculty acts → mentee_counseling_notes → /api/student/mentor → profile card | ✓ Connected |
| Internal exam proposals | Faculty proposes → HOD reviews/approves | ✓ Connected |
| Hierarchy attendance | movement_logs + attendance_records + worker_attendance_logs → /admin/attendance/hierarchy | ✓ Connected |

## Not started (none remaining)

All identified gaps have been resolved. No remaining open work items.