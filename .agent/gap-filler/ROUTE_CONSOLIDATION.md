# Route Consolidation — Faculty

## Current faculty route map

| Route | Type | Purpose | Deep-link preserved? |
|-------|------|---------|---------------------|
| /faculty | page | Faculty home | Yes |
| /faculty/academics | page | Consolidated academics workspace (?tab=mentees\|bridge\|evaluations\|internal) | Yes |
| /faculty/assignments | page | Assignment list + create | Yes |
| /faculty/assignments/[assignmentId] | page | Assignment detail + completion workflow | Yes |
| /faculty/attendance | page | Attendance register (OPEN/LOCKED) | Yes |
| /faculty/attendance/take | page | Take attendance (class+period pick + roster) | Yes |
| /faculty/attendance/live | page | Live session list | Yes |
| /faculty/attendance/live/[id] | page | Live session detail | Yes |
| /faculty/bridge | page | Bridge panel (in academics tab) | Redirects to ?tab=bridge |
| /faculty/evaluations | page | Evaluations panel (in academics tab) | Redirects to ?tab=evaluations |
| /faculty/internal-exams | page | Internal exam proposals panel (in academics tab) | Redirects to ?tab=internal |
| /faculty/marks | page | CIE marks grid → student detail | Yes |
| /faculty/marks/student/[studentId] | page | Student marks detail | Yes |
| /faculty/materials | page | Study materials | Yes |
| /faculty/mentees | page | Mentees panel (in academics tab) | Redirects to ?tab=mentees |
| /faculty/mentees/[studentId] | page | Mentee detail | Yes |
| /faculty/periods/[periodNo] | page | Period detail (time/hall/roster/actions) | Yes |
| /faculty/profile | page | Profile + what I teach + record drill-downs | Yes |
| /faculty/schedule | page | Timetable (?class= focus) | Yes |
| /faculty/spatial-map | page | Spatial map | Yes |

## Legacy routes → redirects (already implemented)

| Old route | New destination | Status |
|-----------|----------------|--------|
| /faculty/mentees | /faculty/academics?tab=mentees | ✓ redirect |
| /faculty/bridge | /faculty/academics?tab=bridge | ✓ redirect |
| /faculty/evaluations | /faculty/academics?tab=evaluations | ✓ redirect |
| /faculty/internal-exams | /faculty/academics?tab=internal | ✓ redirect |

## Routes needing consolidation (recommended)

None remaining for faculty. The four legacy academic routes are already
redirect-only into /faculty/academics. All faculty functionality now lives
under:
- /faculty/academics (consolidated tabs)
- /faculty/assignments (+ detail)
- /faculty/attendance (+ take + live)
- /faculty/marks (+ student detail)
- /faculty/materials
- /faculty/mentees (+ detail)
- /faculty/periods/[periodNo]
- /faculty/profile
- /faculty/schedule
- /faculty/spatial-map

## Navigation

| Nav key | Label | Href |
|---------|-------|------|
| overview | Workbench | /faculty |
| attendance | Attendance | /faculty/attendance |
| attendance-take | Take Attendance | /faculty/attendance/take |
| marks | CIE Marks | /faculty/marks |
| assignments | Assignments | /faculty/assignments |
| materials | Materials | /faculty/materials |
| academics | Academics | /faculty/academics |
| schedule | Schedule | /faculty/schedule |
| profile | Profile | /faculty/profile |

`mergeFacultyNav` dedupes catalog+registry on key+href to prevent double-render.

## HOD — no new routes

The department-workforce view was **wired into existing routes** rather than
adding a page:

| Existing route | Change |
|----------------|--------|
| /hod/home | Added `Department Workforce` widget (categorised staff/faculty/security/workers) |
| /hod/dashboard | Added the same card to the Faculty tab (HOD OS) |
| /hod/faculty/attendance | Added the same categorised summary card above the existing faculty view |

Data comes from the new `GET /api/hod/workforce` (department-scoped). No HOD
route was added, removed, or redirected.
## Student navigation completeness (Batch 10)

No student routes were added or removed. Every non-redirect student page now
ends with a `DrillDownNav` "related pages" grid so no page is a dead end.
Redirect stubs (unchanged): `/student` → dashboard, `/student/gate-pass` →
passes, `/student/leave-requests` → permissions/new, `/student/pass-application`
→ permissions/new, `/student/qr` → id?tab=mess, `/student/request-tracking` →
permissions.
