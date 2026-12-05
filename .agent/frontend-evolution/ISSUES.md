# ISSUES

| ID | Location | Description | Impact | Priority | Status |
|----|----------|-------------|--------|----------|--------|
| FE-01 | `src/app/faculty/attendance/page.tsx` | `<a>` used for internal nav (full reload) | Perf | Low | **Resolved** — `Link` |
| FE-02 | `src/app/faculty/attendance/live/[id]/page.tsx` | `setLoading` in effect; missing dep warning | Lint | Low | Open (pre-existing) |
| FE-03 | Assignment detail | No per-submission read endpoint | Feature depth | Medium | **Partially resolved** — detail drives completion via `confirm-complete` + `grade/[studentId]`; SUBMITTED marks/feedback need GAP-01 |
| FE-04 | Mentee detail | No note-history endpoint | Feature depth | Low | Blocked — GAP-02 |
| FE-05 | Faculty nav | Catalog + registry double-listed same routes | UX | Medium | **Resolved** — merge dedupes on `key` + `href` |
| FE-06 | Profile assignment history | Rows were static; stored list is class-assignments, not submission records | Discovery | Low | **Resolved** — links class label to `/faculty/assignments?class=` |