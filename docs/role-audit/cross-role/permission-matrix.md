# Cross-Role Permission & Security Audit

## 1. Role × Capability Matrix

Legend: ✅ = VERIFIED | ❌ = DENIED | ⚠️ = CONDITIONAL | ⬜ = UNVERIFIED

| Capability | Admin | Sysadmin | Principal | HOD | Faculty | Student |
|------------|-------|----------|-----------|-----|---------|---------|
| View all users (roster) | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ |
| Suspend/reactivate user | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Grant non-sysadmin role | ✅ | ✅ | ⚠️ (via delegation) | ❌ | ❌ | ❌ |
| Grant sysadmin role | ❌ | ✅ (2nd approval) | ❌ | ❌ | ❌ | ❌ |
| Delegate time-bound role | ✅ | ✅ | ✅ | ❌ | ❌ | ❌ |
| Delegate sysadmin (L-03) | ⚠️ **VULN** | ✅ | ✅ | ❌ | ❌ | ❌ |
| View gate devices | ✅ | ✅ | ⚠️ | ❌ | ❌ | ❌ |
| Change gate mode | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Broadcast lockdown (campus) | ⚠️ (PENDING) | ⚠️ (PENDING) | ✅ (ACTIVE) | ❌ | ❌ | ❌ |
| Approve lockdown | ❌ | ❌ | ✅ | ❌ | ❌ | ❌ |
| Lift lockdown | ❌ | ✅ (break-glass) | ✅ | ❌ | ❌ | ❌ |
| View audit logs (campus) | ✅ | ✅ | ⚠️ | ❌ | ❌ | ❌ |
| View audit logs (all) | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ |
| View student PII (all) | ✅ | ✅ | ⚠️ | ❌ | ❌ | ❌ |
| View student PII (dept) | ❌ | ❌ | ❌ | ✅ | ⚠️ | ❌ |
| View student PII (class) | ❌ | ❌ | ❌ | ❌ | ✅ | ❌ |
| View student PII (self) | — | — | — | — | — | ✅ |
| View mess menu | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Manage mess items | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| View security alerts | ✅ | ✅ | ⚠️ | ❌ | ❌ | ❌ |
| Resolve security alerts | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| View session list | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Revoke user sessions | ✅ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Infrastructure monitoring | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Deployment management | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ |
| RLS drift detection | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ |
| Quorum co-sign | ❌ | ✅ | ✅ | ❌ | ❌ | ❌ |
| Feature flags | ❌ | ✅ | ❌ | ❌ | ❌ | ❌ |
| View own attendance | — | — | — | — | ⚠️ | ✅ |
| Apply for gate pass | — | — | — | — | ✅ | ✅ |
| Submit complaint | — | — | — | — | ✅ | ✅ |
| View guardian's child | — | — | — | — | — | ❌ (guardian ✅) |

## 2. Route Accessibility Matrix

| Route | Roles with Frontend Access | Roles with API Access |
|-------|---------------------------|----------------------|
| `/admin/*` (79 pages) | admin, sysadmin | admin, sysadmin |
| `/sysadmin/*` (101 pages) | sysadmin | sysadmin |
| `/principal/*` (37 pages) | principal, admin, sysadmin | principal (most APIs), admin/sysadmin (some) |
| `/hod/*` (25 pages) | hod, principal, admin, sysadmin | hod (scoped), principal/admin/sysadmin |
| `/faculty/*` | faculty, admin, sysadmin | faculty (scoped) |
| `/student/*` (60 pages) | student, admin, sysadmin | student (self only) |
| `/operator/*` (25 pages) | operator, worker, admin, sysadmin | operator, worker |
| `/supervisor/*` (20 pages) | supervisor, admin, sysadmin | supervisor |
| `/visitor/*` | visitor | visitor |
| `/mess/*` (18 pages) | mess_incharge, admin, sysadmin | mess_incharge |
| `/guardian/*` (12 pages) | guardian, parent | guardian/parent (child only) |
| `/caretaker/*` (10 pages) | caretaker | caretaker |
| `/deputy-warden/*` (15 pages) | deputy_warden | deputy_warden |
| `/oie/*` (10 pages) | oie | oie |
| `/exam/*` (20 pages) | exam_branch, exam_superintendent, oie, emo | exam roles |
| `/warden/*` (5 pages) | chief_warden | chief_warden |
| `/dean/*` (10 pages) | dean | dean |

## 3. API Authorization Inconsistencies

### Finding CROSS-01 (MEDIUM): `GET /api/students` has 9 roles
`requiredRole: [admin, sysadmin, parent, guardian, principal, vice_principal, supervisor, hod, faculty]`

Each role gets a different data scope (verified):
- admin/sysadmin: full roster
- parent/guardian: own children only
- principal/vice_principal/supervisor: active roster (warden-scoped)
- hod: department-scoped active roster
- faculty: assigned classes only

This is correct but the wide role list means the API is a shared endpoint with role-specific behavior. A bug in the scoping logic for one role could affect others.

### Finding CROSS-02 (MEDIUM): Admin can navigate all role UIs
Frontend `AuthGuard` allows admin+sysadmin on ALL role pages. Admin can see the HOD UI, the Principal UI, the Student UI, etc. The data shown depends on whether the APIs allow admin access to that data. **UNVERIFIED** for all role-specific APIs.

### Finding CROSS-03 (HIGH): L-03 — Privilege escalation via delegation
`POST /api/admin/roles/delegate` allows admin to delegate `sysadmin` role. The guard in `/api/admin/users/{id}/roles` (which correctly blocks admin→sysadmin) is bypassed by this separate endpoint.

**Affected roles:** Admin (can escalate), any delegatee (receives sysadmin)
**Blast radius:** A compromised admin account (password123 in dev) can grant time-bound sysadmin to any user, bypassing the two-person approval for sysadmin grants.

### Finding CROSS-04 (LOW): `GET /api/operator/mode` is public
Any unauthenticated caller can read the current gate mode. Low sensitivity (3-value enum) but inconsistent with all other gate APIs.

### Finding CROSS-05 (MEDIUM): `POST /api/admin/sessions/revoke-all` has no step-up
A destructive action (log out ALL users) with no step-up requirement. Compromised admin token = instant DDoS.

## 4. Hierarchy Enforcement

### Verified
- ✅ Admin cannot grant sysadmin via `/api/admin/users/{id}/roles`
- ✅ Admin campus-wide lockdown → `PENDING_PRINCIPAL` (two-person rule)
- ✅ HOD data scoping to department
- ✅ Faculty data scoping to assigned classes
- ✅ Guardian/parent data scoping to own children
- ✅ Student data isolation (self only)
- ✅ `scope=all` audit logs require DB-verified sysadmin role

### Unverified
- ⬜ Whether all `/api/principal/*` routes reject admin
- ⬜ Whether all `/api/hod/*` routes reject non-HOD roles
- ⬜ Whether all `/api/faculty/*` routes enforce class scoping
- ⬜ Vice-principal delegation for lockdown lift (requires active delegation record)
- ⬜ `chief_warden`, `dean`, `controller_examinations` API scoping

## 5. Security Conflict Report

| Conflict | Roles Involved | Resolution |
|----------|---------------|------------|
| Admin UI shows Principal pages but Principal APIs may reject admin | admin vs principal | API layer wins; UI shows error state |
| Admin can delegate sysadmin (L-03) but cannot grant sysadmin via roles endpoint | admin vs sysadmin | **L-03 is a bug** — the delegate endpoint should have the same guard |
| `supervisor` can change gate mode but has no admin UI for it | supervisor vs admin | By design; supervisor is operational |
| `vice_principal` can lift lockdown only with active delegation | vice_principal vs principal | Correct; prevents unauthorized lift |
| 9 roles share `GET /api/students` with different scoping | all | Correct but fragile; one scoping bug affects all |

## 6. Recommended Corrections (Prioritized)

| Priority | Finding | Fix |
|----------|---------|-----|
| **P0** | L-03 | Add `if (auth.role === "admin" && body.role === "sysadmin") return 403` to `/api/admin/roles/delegate` |
| **P1** | D-02 | `checkSystemHealth()` catch → set `serviceHealth = ["unknown","unknown","unknown","unknown","unknown"]` instead of all-OK |
| **P1** | U-02 | Add last-sysadmin guard to `PATCH /api/admin/users/{id}` (check `COUNT(*) WHERE role='sysadmin' AND status='ACTIVE' AND id != $target`) |
| **P2** | CROSS-05 | Add `requiresStepUp: true` to `POST /api/admin/sessions/revoke-all` |
| **P2** | G-02 | Add `withAuthorization` to `GET /api/operator/mode` |
| **P3** | A-05 | Add frontend route guard to `/admin/*` (redirect non-admin to `/forbidden`) |
| **P3** | LKD-04 | Add nav link to `/admin/lockdown` in admin UI |
