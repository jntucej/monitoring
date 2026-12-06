# PAGE AUDIT: Admin User Management (/admin/users)

## Page Identity

| Field | Value | Evidence |
|-------|-------|----------|
| Route | `/admin/users` | `src/app/(admin)/admin/users/page.tsx` |
| Entry | KPI card on `/admin/overview` ("Users" card → `/admin/users`) | `overview/page.tsx` KPI array |
| Layout | `(admin)` → `AdminShell` (bare, no sidebar) | same as dashboard |
| Auth | `GET /api/users` → admin/sysadmin only | `src/app/api/users/route.ts` lines 44–48 |
| Purpose | Full user roster: search, filter, suspend/reactivate, reset password, bulk import | — |

## UI Structure

```
/admin/users
├── DepartmentData (from /api/admin/departments or /api/users)
│   └── 2 tabs: "roles" | "heatmap"
│       ├── roles tab: UserManagementPanel (all users, filterable)
│       └── heatmap tab: DepartmentData cards (per-dept KPIs)
│
└── UserManagementPanel (src/components/admin/UserManagementPanel.tsx)
    ├── Search box (q param)
    ├── Filter dropdowns: role, status, department
    ├── User table (25/page)
    │   Columns: name, role, status, email, actions
    │   Row actions:
    │     • Suspend / Reactivate  → PATCH /api/admin/users/{id} { status }
    │     • Reset Password        → POST /api/admin/users/{id}/reset-password
    │     • View (EntityInspector)→ drawer with user details
    ├── Bulk import (validate + commit)
    │   • POST /api/admin/users/bulk/validate
    │   • POST /api/admin/users/bulk/commit
    └── Flash messages (success/error)
```

## APIs Used by This Page

| API | Method | Auth | Purpose |
|-----|--------|------|---------|
| `/api/users` | GET | admin/sysadmin only | List all users (with `q`, `role`, `status`, `departmentId` filters) |
| `/api/admin/users/{id}` | GET | `requiredRole: ["admin","sysadmin"]` | Single user detail |
| `/api/admin/users/{id}` | PATCH | `requiredRole: ["admin","sysadmin"]` | Update status, assignedHostel, etc. |
| `/api/admin/users/{id}/reset-password` | POST | admin/sysadmin (via `withAdminMutation`) | Set new password, invalidate sessions |
| `/api/admin/users/{id}/roles` | GET/POST | admin/sysadmin (POST: only sysadmin can grant sysadmin) | Multi-role management |
| `/api/admin/users/bulk/validate` | POST | admin/sysadmin | Dry-run bulk import validation |
| `/api/admin/users/bulk/commit` | POST | admin/sysadmin | Commit validated bulk import |

## User Capabilities (Admin)

| Capability | API | Role Check | Admin Can? |
|------------|-----|------------|------------|
| List all users | `GET /api/users` | `userRole === 'admin' \|\| 'sysadmin'` | ✅ |
| Search users | `GET /api/users?q=` | same | ✅ |
| Filter by role/status/dept | query params | same | ✅ |
| Suspend user | `PATCH /api/admin/users/{id}` | `requiredRole: ["admin","sysadmin"]` | ✅ |
| Reactivate user | same | same | ✅ |
| Reset user password | `POST /api/admin/users/{id}/reset-password` | `withAdminMutation` (admin+sysadmin) | ✅ |
| View user detail | `GET /api/admin/users/{id}` | `requiredRole: ["admin","sysadmin"]` | ✅ |
| Grant/revoke roles (non-sysadmin) | `POST /api/admin/users/{id}/roles` | admin OK; sysadmin grant blocked for admin | ✅ (except sysadmin) |
| Grant sysadmin role | `POST /api/admin/users/{id}/roles` | **403 if `ctx.auth.role !== "sysadmin"`** | ❌ |
| Bulk import users | `POST /api/admin/users/bulk/validate` + `/commit` | admin/sysadmin | ✅ |

## Privilege Escalation Guard (VERIFIED)

`src/app/api/users/route.ts` lines 179 and 448:

```ts
// Rule: An admin cannot promote another user to sysadmin.
if (actorRole === 'admin' && role === 'sysadmin') {
  return NextResponse.json({ success: false, error: { code: "FORBIDDEN", ... } }, 403);
}
```

`src/app/api/admin/users/[id]/roles/route.ts`:

```ts
if (role === "sysadmin" && ctx.auth.role !== "sysadmin") {
  return 403 "Only sysadmin can grant sysadmin."
}
// Additionally: even for sysadmin, granting sysadmin creates a pending
// operator_action that requires a SECOND sysadmin to approve.
```

**Finding:** Admin cannot self-escalate to sysadmin via any code path. The guard is enforced at two independent layers (the role-check in `/api/users` PATCH + the `operator_actions` approval flow in `/api/admin/users/[id]/roles`).

## Forbidden Fields on `/api/admin/users/{id}` PATCH

`src/app/api/admin/users/[id]/route.ts` line 279:

```ts
const forbidden = ["role", "password", "initialPinHash", "pin", "pinHash", "flagStatus", "flag_status", "flags"];
// → 400 FIELD_NOT_ALLOWED
```

Role changes must go through the dedicated `/api/admin/users/{id}/roles` endpoint. Password resets must go through `/api/admin/users/{id}/reset-password`. This prevents field-smuggling via the general PATCH.

## Data Visibility

| Data | Admin Scope | Evidence |
|------|-------------|----------|
| All users (all roles, all statuses) | Institution-wide | `findAllUsers()` — no scope filter in `GET /api/users` |
| User PII (email, phone, unique_id) | Full | `User` interface includes these fields |
| Multi-role assignments | Full | `GET /api/admin/users/{id}/roles` → `user_roles` table |
| Department data | Full | No department scoping for admin |

## Navigation Map

```mermaid
graph TD
    A[/admin/overview] -->|KPI: Users| B[/admin/users]
    B -->|Row: Suspend| C[/api/admin/users/:id PATCH]
    B -->|Row: Reset PW| D[/api/admin/users/:id/reset-password POST]
    B -->|Row: Roles| E[/api/admin/users/:id/roles GET/POST]
    B -->|Bulk Validate| F[/api/admin/users/bulk/validate]
    B -->|Bulk Commit| G[/api/admin/users/bulk/commit]
    B -->|Dept card| H[/admin/departments]
```

## Security Findings

| ID | Severity | Finding | Evidence | Status |
|----|----------|---------|----------|--------|
| U-01 | Medium | `GET /api/users` does NOT use `withAuthorization` — it manually checks `x-user-id` + `x-user-role` headers (lines 38–48). These headers are set by the frontend, not by the backend. If an attacker can craft a request with `x-user-role: admin` (e.g., via a proxy bypass or misconfigured gateway), they bypass the guard. The `/api/admin/users/*` routes use `withAuthorization` (JWT-verified), but `GET /api/users` uses the weaker header check. | `src/app/api/users/route.ts` lines 38–48 vs `src/app/api/admin/users/[id]/route.ts` line 309 | VERIFIED |
| U-02 | Low | Admin can suspend/reactivate any user including sysadmin accounts. No guard prevents admin from suspending the last sysadmin. | `PATCH /api/admin/users/{id}` — no target-role check on status change | VERIFIED |
| U-03 | Informational | `GET /api/users` has no `withRateLimit` wrapper. An authenticated admin can flood the endpoint. The `/api/admin/users/*` routes have rate limits (`maxRequests: 300`). | `src/app/api/users/route.ts` — no rate limit export | VERIFIED |
| U-04 | Low | The `x-user-role` header is read from the raw request header (line 38), NOT from the authenticated JWT. This is a TOCTOU risk: if the JWT and header disagree, the header wins. `withAuthorization` (used by `/api/admin/users/*`) derives role from the JWT + DB, which is correct. | `src/app/api/users/route.ts` line 38 | VERIFIED |

## Edge Cases

| Case | Behavior | Evidence |
|------|----------|----------|
| Empty user list | Table shows "No users found" empty state | `UserManagementPanel.tsx` |
| Suspend error (e.g., last admin) | Flash error shown; user list re-fetched | `UserManagementPanel.tsx` `setStatus` |
| Bulk validation fails | Flash shows validation errors per row | `UserManagementPanel.tsx` bulk section |
| API 401 (token expired) | `loadUsers` catches → error state | `UserManagementPanel.tsx` `loadUsers` |

## Checkpoint

- **Page:** `/admin/users`
- **UI:** ✅ Complete
- **Backend:** ✅ (6 APIs mapped, privilege escalation guard verified)
- **RBAC:** ⚠️ `GET /api/users` uses weak header check (U-01/U-04); `/api/admin/users/*` uses strong JWT check
- **Navigation:** ✅
- **Files inspected:** `admin/users/page.tsx`, `UserManagementPanel.tsx`, `api/users/route.ts`, `api/admin/users/[id]/route.ts`, `api/admin/users/[id]/roles/route.ts`, `api/admin/users/[id]/reset-password/route.ts`
- **Critical finding:** U-01 — `GET /api/users` auth check is header-based, not JWT-based. Needs `withAuthorization` like all other admin routes.
- **Next:** (stop — wait for user instruction per audit protocol)
