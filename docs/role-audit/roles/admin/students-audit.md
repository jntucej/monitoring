# PAGE AUDIT: Admin Students (/admin/students)

## Page Identity

| Field | Value | Evidence |
|-------|-------|----------|
| Route | `/admin/students` | `src/app/(admin)/admin/students/page.tsx` |
| Entry | Gender donut link on `/admin/overview` | `overview/page.tsx` |
| Auth | `GET /api/students` → `requiredRole: [admin,sysadmin,parent,guardian,principal,vice_principal,supervisor,hod,faculty]` | `api/students/route.ts:174` |
| Purpose | Faceted student directory: KPIs, search, filter, row detail | — |

## UI Components

| # | Component | Data Source | API | Interactive? |
|---|-----------|-------------|-----|--------------|
| 1 | **Search box** | `q` param → `searchStudents(q)` | `GET /api/students?q=` | Yes |
| 2 | **Facet filters** (dept, year, status, hostel) | Client-side filter of `StudentRow[]` | `GET /api/students` (full list) | Yes |
| 3 | **KPI cards** (total, by-year, by-dept, checked-in/out) | Derived client-side from `StudentRow[]` | same | No |
| 4 | **Student table** (25/page) | `StudentRow[]` | same | Yes — row click |
| 5 | **Row detail (EntityInspector)** | `StudentRow` + `student_details` | `GET /api/students/{id}` | Yes |
| 6 | **DataFreshness badge** | Polling timestamp | `usePolling` 30 s | No |

## Data Access by Role

`GET /api/students` (`src/app/api/students/route.ts`) — the authorization logic is **role-specific**:

| Role | What They See | Enforcement |
|------|---------------|-------------|
| `admin`, `sysadmin` | **Full roster** (all students, all statuses) | `findAllStudents(status)` — no scope filter (line 153–161) |
| `parent`, `guardian` | **Only their own children** | `parentId` param check: `authUserId === parentId` else 403 (line 92) |
| `principal`, `vice_principal`, `supervisor` | **Scoped active roster** (not checked out, optional hostel block) | `findWardenScopedStudents(scope, hostel)` — Supabase service client, `status='ACTIVE'` + `checked_out_at IS NULL` (line 103–106) |
| `hod` | **Scoped active roster** | Same as principal (in `PRINCIPAL_ROLES` set, line 13) |
| `faculty` | **Only their assigned classes' students** | Postgres query: `class_teacher_id = authUserId` OR `faculty_assignments.faculty_id = authUserId` (line 109–149) |

**Finding STU-01 (VERIFIED):** Admin sees the **full unscoped roster** including suspended and deprovisioned students. All PII (name, email, phone, roll, hostel block, room number, admission category) is returned. There is no field-level restriction for admin.

## PII Fields Exposed

`mPerson()` maps `users` + `student_details` → `Person`:

| Field | Sensitive? |
|-------|-----------|
| `name`, `email`, `phone` | Medium (contact PII) |
| `roll` | Low (academic identifier) |
| `department`, `course`, `year`, `section` | Low |
| `hostel_block`, `room_number` | Medium (physical location) |
| `admission_date`, `admission_category` | Low |
| `eamcet_htno` (entrance exam hall ticket no.) | Low |
| `regulation` | Low |
| `student_type` (HM/HF/DM/DF) | Low |
| `flag_status` | Medium (conduct flag) |

## API Details

| API | Method | Auth | Notes |
|-----|--------|------|-------|
| `/api/students` | GET | `withApiChain` + role-specific scoping | Full list; role determines scope |
| `/api/students/{id}` | GET | admin+sysadmin | Single student detail (all PII) |
| `/api/students/import` | POST | admin+sysadmin | Bulk import |
| `/api/students/stats` | GET | admin+sysadmin+hod+faculty+staff+supervisor | Aggregated stats (gender, year, dept, type) |

**Finding STU-02 (MEDIUM):** `GET /api/students` exposes the full roster to 9 roles. The scoping is correct per role (verified above), but the API is broader than admin-only. The `/admin/students` page is gated to admin+sysadmin at the UI level, but the underlying API is accessible to hod/faculty/principal/guardian. This is by design (those roles have their own student views), but means the API surface is wider than the admin UI suggests.

## Navigation

| From | To | Trigger |
|------|-----|---------|
| `/admin/students` | `/admin/students/{id}` | Row click |
| `/admin/students` | `/admin/students/import` | "Import" button |
| `/admin/overview` | `/admin/students` | Gender donut link |

## Edge Cases

| Case | Behavior |
|------|----------|
| No students | Empty state: "No students found" |
| Search with no results | Empty table + "No matches" |
| API 403 (role mismatch) | Error banner |
| Faculty with no assigned classes | Empty roster (line 128–129) |
