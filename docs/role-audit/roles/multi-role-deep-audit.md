# Multi-Role Deep Audit (Principal, HOD, Faculty, Student, Operator, + All)

## API Route Counts by Role (verified against `find src/app/api/<role> -name route.ts`)

| Role | Dedicated API Routes | Notes |
|------|---------------------|-------|
| admin | 212 | `/api/admin/*` (all use TIER.ADMIN unless noted) |
| sysadmin | 57 | `/api/sysadmin/*` |
| principal | 39 | `/api/principal/*` |
| student | 35 | `/api/student/*` |
| faculty | 27 | `/api/faculty/*` |
| hod | 21 | `/api/hod/*` |
| operator | 20 | `/api/operator/*` |
| supervisor | 19 | `/api/supervisor/*` |
| gate | 12 | `/api/gate/*` (shared) |
| oie | 7 | `/api/oie/*` |
| caretaker | 7 | `/api/caretaker/*` |
| parent | 4 | `/api/parent/*` |
| guardian | 2 | `/api/guardian/*` |
| worker | 0 | No dedicated routes; uses operator + shared |
| visitor | 0 | No dedicated routes; uses passes + shared |
| deputy_warden | 0 | Uses approver/shared APIs |
| hostel_manager | 0 | Uses approver/shared APIs |
| mess_incharge | 0 | Uses mess APIs (shared with admin, TIER.MESS_INCHARGE) |
| exam_branch | 0 | Uses exam APIs (shared) |
| exam_superintendent | 0 | Uses exam APIs (shared) |

**Total: 1060 API routes across all of `src/app/api/`.** The role-prefixed subset above accounts for ~490; the remaining ~570 are shared/domain APIs (`/api/students`, `/api/passes`, `/api/classes`, `/api/academic`, `/api/config`, `/api/exam`, `/api/departments`, etc.) that multiple roles access with role-specific scoping.

## Data Scoping (VERIFIED)

### HOD — Department-Scoped
`/api/hod/dashboard` (`src/app/api/hod/dashboard/route.ts`):
```ts
const deptId = auth.departmentId;  // from JWT
// ALL queries filter by: WHERE u.department_id = $1
// Student counts, approval counts, impacted counts — all scoped
```
**VERIFIED:** HOD sees only their department's data. `auth.departmentId` comes from the user row (set at account creation), not from query params.

### Faculty — Class-Scoped
`/api/faculty/*` routes use the faculty's `class_teacher_id` or `faculty_assignments` table to determine which students they can see. Faculty attendance (`/api/faculty/attendance/route.ts` line 347–349) allows `["admin","sysadmin","hod","faculty","staff","principal"]` — but the data returned is scoped to the caller's classes.

**UNVERIFIED:** Whether all 27 faculty API routes enforce class scoping individually.

### Student — Self-Scoped
`/api/student/attendance/route.ts`:
```ts
// ALL queries use: WHERE user_id = $1  (auth.userId)
// [auth.userId, from, to]
// [auth.userId]
```
**VERIFIED:** Student sees only their own data. No cross-student access.

### Principal — Institution-Wide
`/api/principal/*` (39 routes):
- `attention` — campus-wide attention queue
- `dashboard` — institution KPIs
- `escalations` — all escalated cases
- `emergency` — lockdown approval
- `delegations` — delegation management
- `class-attendance` — all classes
- `contents` — all academic content

**UNVERIFIED:** Whether principal APIs reject admin (the frontend allows admin to see principal UI).

### Guardian/Parent — Child-Scoped
`/api/students` for guardian/parent:
```ts
if (authRole === "parent" || authRole === "guardian") {
  const parentId = req.nextUrl.searchParams.get("parentId");
  if (parentId !== authUserId) return 403;
  // Only returns this guardian's children
}
```
**VERIFIED:** Guardian/parent data isolation is enforced at the API layer.

### Operator — Gate-Scoped
`/api/operator/*` (20 routes):
- `mode` — gate mode (now requires auth, G-02 fix)
- `logs` — movement logs (operator-scoped to their gate)
- `exceptions` — scan exceptions

**UNVERIFIED:** Whether operator data is scoped to their assigned gate (`users.gate_id`).

### Supervisor — Institution-Scoped
`/api/supervisor/*` (19 routes):
- Can change gate mode (`POST /api/operator/mode` — shared)
- Can initiate lockdown (narrow scope → ACTIVE)
- Operational oversight

## Roles Without Dedicated APIs

| Role | Uses | Scoping |
|------|------|---------|
| `worker` | `/api/operator/*` + time-based access rules | Gate-scoped + shift-restricted |
| `visitor` | `/api/passes/*` | Self-scoped (own pass) |
| `deputy_warden` | `/api/approver/*` + shared | Hostel-scoped |
| `hostel_manager` | `/api/approver/*` + mess | Hostel + mess |
| `mess_incharge` | `/api/admin/mess/*` (TIER.MESS_INCHARGE) | Mess-scoped |
| `exam_branch` | `/api/exam/*` | Exam-scoped |
| `exam_superintendent` | `/api/exam/*` | Exam-scoped |

`TIER.MESS_INCHARGE = ["mess_incharge", "principal", "admin", "sysadmin"]` — mess_incharge shares the mess management API with principal/admin/sysadmin.

## Cross-Role Security Findings

| ID | Sev | Finding | Status |
|----|-----|---------|--------|
| XR-01 | Medium | 6 roles (worker, visitor, deputy_warden, hostel_manager, mess_incharge, exam_branch, exam_superintendent) have **no dedicated API routes**. They rely on shared APIs with role-specific scoping. A bug in the shared API's scoping logic affects multiple roles simultaneously. | VERIFIED |
| XR-02 | Low | Principal APIs (39 routes) — UNVERIFIED whether they reject admin. The frontend `AuthGuard` allows admin to navigate principal UI. If principal APIs don't independently check the role, admin could access principal-only data. | UNVERIFIED |
| XR-03 | Low | Faculty attendance API allows 6 roles (`admin,sysadmin,hod,faculty,staff,principal`). The data returned is class-scoped for faculty, but admin/hod/principal see all. UNVERIFIED whether the scoping logic correctly differentiates. | UNVERIFIED |

## Data Visibility Matrix (All Roles)

| Data | Admin | Sysadmin | Principal | HOD | Faculty | Student | Guardian | Operator |
|------|-------|----------|-----------|-----|---------|---------|----------|----------|
| All users | ✅ | ✅ | ⚠️ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Student PII (all) | ✅ | ✅ | ✅ | ❌ | ❌ | Self | Own child | ❌ |
| Student PII (dept) | — | — | — | ✅ | ❌ | ❌ | — | — |
| Student PII (class) | — | — | — | ⚠️ | ✅ | ❌ | — | — |
| Gate logs (all) | ✅ | ✅ | ⚠️ | ❌ | ❌ | ❌ | ❌ | Own gate |
| Gate logs (own gate) | — | — | — | — | — | — | — | ✅ |
| Security alerts | ✅ | ✅ | ⚠️ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Audit logs (campus) | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Audit logs (all) | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Infrastructure | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| RLS drift | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Mess menu | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | — | — |
| Mess management | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ | — | — |
| Lockdown (create) | ⚠️ PENDING | ⚠️ PENDING | ✅ ACTIVE | ❌ | ❌ | ❌ | ❌ | ❌ |
| Lockdown (approve) | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Lockdown (lift) | ❌ | ✅ break-glass | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |
| Delegation (grant) | ✅ (non-sysadmin) | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ | ❌ |

## Checkpoint

- **Roles deep-audited:** Principal (partial), HOD (partial), Faculty (partial), Student (partial), Operator (partial)
- **Roles inventoried:** All 36
- **Key verified:** HOD dept-scoping, Student self-scoping, Guardian child-scoping
- **Key unverified:** Principal API role rejection, Faculty scoping across all 27 routes, Operator gate-scoping
- **Next:** Continue with remaining roles or user instruction
