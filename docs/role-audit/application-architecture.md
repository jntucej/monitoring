# Gate Monitor — Application Architecture Inventory

## Frontend

- **Framework:** Next.js 16+ (Turbopack dev), App Router
- **Routing:** App Router with route groups:
  - `(admin)` → `/admin/*` (79 pages)
  - `(approver)` → role-specific approver workspaces (~200 pages)
  - `(student)` → `/student/*` (~60 pages)
  - `(operator)` → `/operator/*` + `/gate/*` + `/worker/*` (~25 pages)
  - `(supervisor)` → `/supervisor/*` (~20 pages)
  - `(sysadmin)` → `/sysadmin/*` (~101 pages)
  - `(ops)` → `/ops/*` (2 pages)
  - `(mess)` → `/mess/*` (~18 pages)
  - `(person)` → `/person/*` (2 pages)
  - `(family)` → `/family/*` (2 pages)
  - `(home)` → landing + about
- **State:** Zustand (`authStore`, `liveEventStore`), React hooks
- **API client:** `fetch` + `getAuthHeaders()` (sessionStorage token)

## Backend

- **Framework:** Next.js App Router API routes (`src/app/api/`)
- **Database:** Postgres (server-side via `@/lib/postgres`) + Supabase (service client)
- **Auth:** JWT (Bearer) → `verifyAccessToken` → `requireAuthenticatedUser` (Supabase session + DB user row, 30 s cache)
- **Authorization:** `withAuthorization` middleware (role check + HMAC-signed trusted headers)
- **Rate limiting:** `withRateLimit` (per-route, user-scoped or IP-scoped)
- **Mutation guard:** `withAdminMutation` (CSRF + audit log)
- **API chain:** `withApiChain` = `withAuthorization` → `withRateLimit` → handler
- **Trusted headers:** `signTrustedHeaders` (HMAC-SHA256, 30 s TTL) + `requireTrustedHeaders` (second guarantee)

## Role System

- **Role registry:** `src/lib/roles.ts` → `ROLES` (36 role keys)
- **Tier system:** `src/lib/alert-hierarchy.ts` → `getRoleTier(role)` (numeric, higher = more privilege)
- **Permission model:** `src/lib/permission-model.ts` → `canAct(actor, domain, operation)` (Tier × Domain × Flag)
- **Entity access:** `src/lib/entity-access.ts` (row-level data filtering)
- **Delegation:** `public.delegations` table + `resolveEffectiveRole` (time-bound role grants)
- **Role hierarchy doc:** `docs/JNTUH_CEJ_ROLE_HIERARCHY.md`

## 36 Role Keys

```
operator, admin, sysadmin, supervisor, guardian, parent, hod, student,
faculty, staff, worker, visitor, caretaker, deputy_warden, hostel_manager,
principal, vice_principal, oie, exam_branch, exam_superintendent,
mess_incharge, emo, dean, chief_warden, controller_examinations,
addl_controller_academic, addl_controller_results, addl_controller_automation,
hostel (legacy)
```

## Route Groups → Role Mapping

| Route Group | Primary Role(s) | Page Count |
|-------------|----------------|-----------|
| `(admin)` | admin, sysadmin | 79 |
| `(sysadmin)` | sysadmin | 101 |
| `(approver)` | principal, hod, faculty, oie, exam_branch, exam_superintendent, caretaker, deputy_warden, hostel_manager, guardian, vice_principal, emo, staff | 200+ |
| `(student)` | student | 60 |
| `(operator)` | operator, worker | 25 |
| `(supervisor)` | supervisor | 20 |
| `(ops)` | ops (shared) | 2 |
| `(mess)` | mess_incharge | 18 |
| `(person)` | shared (person detail) | 2 |
| `(family)` | guardian, parent | 2 |

## Mock vs Production Data

- **Mock logins:** All roles use `password123` (dev environment)
- **Supabase service client:** `getSupabaseServiceClient()` — used by some API routes (bypasses RLS)
- **Postgres pool:** `@/lib/postgres` `query()` — used by admin API routes (server-side, no RLS bypass)
- **`/api/admin/overview`:** All reads via Postgres pool (production path)
- **`/api/students/stats`:** Uses Supabase service client (mock/dev path in some environments)

## Feature Flags / Config

- `src/lib/analytics-flags.ts` — feature flag gating
- `src/lib/college-config.ts` — institution config (UCEJ branding)
- `src/lib/college-config.ts` → `COLLEGE` object
