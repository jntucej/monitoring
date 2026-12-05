# API GAPS (proposals only)

## GAP-01 — Assignment submissions
Approval status: NOT REQUESTED
- Need: `GET /api/faculty/assignments/:id/submissions` → per-student submission rows (student, submitted_at, score, status).
- Blocks: assignment detail drill-down (J4).
- Workaround: list shows aggregate count only.

## GAP-02 — Mentee counseling note history
Approval status: NOT REQUESTED
- Need: `GET /api/faculty/mentees/:id/notes` → notes written via `/api/faculty/mentees/act`.
- Blocks: full mentee detail history.
- Workaround: detail states the gap; notes remain write-only from the cohort drawer.

## GAP-03 — Single material read
Approval status: NOT REQUESTED
- Need: `GET /api/faculty/study-materials/:id`.
- Blocks: material detail page.
- Workaround: collection with subject/class filters.