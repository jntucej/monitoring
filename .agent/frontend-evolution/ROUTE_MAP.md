# ROUTE MAP — Faculty academic surface (Batch 1)

| Route | Archetype | Parent | Goal | Status |
|-------|-----------|--------|------|--------|
| `/faculty` | overview | — | Workbench | existing |
| `/faculty/marks` | collection | `/faculty` | Enter/lock CIE marks | enhanced (breadcrumbs, row links) |
| `/faculty/marks/student/[studentId]` | detail | `/faculty/marks` | One student's mark history | **new** |
| `/faculty/assignments` | collection | `/faculty` | Publish/track assignments | enhanced (URL filter, breadcrumbs) |
| `/faculty/materials` | collection | `/faculty` | Publish/browse materials | enhanced (URL filter, breadcrumbs) |
| `/faculty/internal-exams` | collection | `/faculty` | Propose exam dates | enhanced (breadcrumbs) |
| `/faculty/mentees` | collection | `/faculty` | Mentee cohort | enhanced (breadcrumbs, row links) |
| `/faculty/mentees/[studentId]` | detail | `/faculty/mentees` | Mentee advising summary | **new** |
| `/faculty/attendance` | collection | `/faculty` | Registers + live entry | enhanced (breadcrumbs) |
| `/faculty/attendance/live` | collection | `/faculty/attendance` | Live session control | enhanced (breadcrumbs) |
| `/faculty/attendance/live/[id]` | detail | `/faculty/attendance/live` | Per-student in/out | enhanced (breadcrumbs) |
| `/faculty/periods/[periodNo]` | detail | `/faculty` (Today's periods) | One period: time, hall, roster, actions | **new** |

Not in scope this batch: admin/approver/student trees (575 routes total).