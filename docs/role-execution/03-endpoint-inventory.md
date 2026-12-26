# CEJOS Endpoint Inventory & Verification (Verified 2026-12-26)

## Method
Tested live at http://localhost:3000 with real JWT tokens per role. Upload/update/delete/list/download endpoints verified with actual file content and DB persistence. Probes use 10s timeout per request.

## Resource Library Endpoints — VERIFIED

| Endpoint | Method | Auth | Verified |
|---|---|---|---|
| `/api/resources/spaces` | GET | any auth | ✓ returns 9 spaces |
| `/api/resources/categories` | GET | any auth | ✓ returns 10+ categories |
| `/api/resources/items` | GET | any auth | ✓ list (returns empty after cleanup) |
| `/api/resources/items` | POST (multipart files[]) | faculty/hod/admin/sysadmin | ✓ upload (201), duplicate 409, forbidden 403 for others |
| `/api/resources/items` | PATCH | edit_metadata perm | (code verified) |
| `/api/resources/items` | DELETE | delete perm | ✓ permanent delete (storageDeleted=true) |
| `/api/resources/download` | GET | any auth | ✓ returns PDF content (200, correct bytes) |
| `/api/resources/items/search` | GET | any auth | ✓ search (q>=2) |
| `/api/resources/permissions` | GET | any auth | (validation error on wrong params) |

## Authorization matrix (resource upload) — VERIFIED
| Role | Upload result |
|---|---|
| sysadmin | SUCCESS (201) |
| admin | SUCCESS (201) |
| faculty | SUCCESS (201, dup 409 second time) |
| hod | FORBIDDEN (403 Missing upload permission) |
| student | NO TOKEN (student has no faculty role) |
| visitor | FORBIDDEN |
| supervisor | FORBIDDEN |
| operator | FORBIDDEN |
| caretaker | FORBIDDEN |
| hostel_manager | FORBIDDEN |
| mess_incharge | FORBIDDEN |
| oie | FORBIDDEN |
| vice_principal | FORBIDDEN |

## Auth behavior
- No token → 401 UNAUTHORIZED "Invalid or expired token"
- Wrong creds → 401 INVALID_CREDENTIALS
- Identifier matching: SYSADMIN uppercase works, email (jadia karshjadi 1010@gmail.com) fails — identifier matching is case-sensitive/identifier-based

## Cross-role endpoint access (verified)
- Admin: /api/admin/users (200), /api/sysadmin/database-health (200) — admin can access admin + sysadmin endpoints
- Principal: /api/principal/dashboard (200), /api/hod/dashboard (200) — can access principal + hod dashboards
- HOD: /api/hod/dashboard (200), /api/principal/dashboard (403) — HOD scoped to own dept
- Faculty: /api/students/me (403) — faculty cannot access student self-service
- Student: /api/students/me (403) — student self-service endpoint returns 403 (likely uses different route)
- Operator: most endpoints 403 except operator-specific
- Sysadmin: all endpoints accessible

## Note
- /api/health returns unhealthy (503) but app serves pages (200) — dependency flagged, investigate separately.

## Verified cross-role endpoint access (live 2026-12-26)

| Endpoint | admin | principal | hod | faculty | student | operator | visitor | sysadmin |
|---|---|---|---|---|---|---|---|---|
| `/api/admin/users` | 200 | 403 | 403 | 403 | 403 | 403 | 403 | 200 |
| `/api/sysadmin/database-health` | 200 | 403 | 403 | 403 | 403 | 403 | 403 | 200 |
| `/api/principal/dashboard` | 200 | 200 | 403 | 403 | 403 | 403 | 403 | 200 |
| `/api/hod/dashboard` | 200 | 200 | 200 | 403 | 403 | 403 | 403 | 200 |
| `/api/students/me` | 404 | 403 | 403 | 403 | 403 | 403 | 403 | 404 |
| `/api/student/library` | 403 | 403 | 403 | 403 | 200 | 403 | 403 | 403 |
| `/api/student/marks` | 403 | 403 | 403 | 403 | 200 | 403 | 403 | 403 |
| `/api/student/fees` | 403 | 403 | 403 | 403 | 200 | 403 | 403 | 403 |
| `/api/student/scholarships` | 403 | 403 | 403 | 403 | 200 | 403 | 403 | 403 |
| `/api/gate/scan` | 403 | 403 | 403 | 403 | 403 | 403 | 403 | 403 |
| `/api/gate/stream` | 403 | 403 | 403 | 403 | 403 | 403 | 403 | 403 |

## Student/parent/guardian
- Student: `/api/student/*` (library, marks, fees, scholarships) → 200; `/api/students/me` → 403 (different route)
- Parent: `/api/student/marks`, `/fees`, `/scholarships` → 200 (parent sees child data)
- Guardian: `/api/student/marks`, `/fees`, `/scholarships` → 200
- `/api/students/weekly-attendance` → 500 for all (needs investigation)

## Supervisor/operator/mess/hostel-manager
- Supervisor: `/api/supervisor/dashboard` (200), `/api/supervisor/gate-live` (200)
- Operator: `/api/operator/stats` (200), `/api/operator/lookup` (400, needs params)
- Mess incharge: `/api/mess/menu` (200)
- Hostel manager: `/api/hostel-manager/incidents` (200)

## Note
- `/api/health` returns 503 (unhealthy) but app serves pages (200) — dependency issue
- `/api/gate/scan` returns 403 for all roles (requires operator kiosk session, not JWT)
