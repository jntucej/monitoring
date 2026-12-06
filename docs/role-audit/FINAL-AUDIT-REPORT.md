# Gate Monitor — Final Audit Report

## Audit Scope & Coverage

| Metric | Value |
|--------|-------|
| Roles discovered | 36 (from `roles.ts`) + 1 legacy (`hostel`) |
| Roles with dedicated UI | 25 |
| Total frontend routes | **613** `page.tsx` files (verified) |
| Admin pages | **79** (verified `find src/app/(admin) -name page.tsx`) |
| Sysadmin pages | **101** (verified) |
| Student pages | **66** (verified) |
| Approver pages | **193** (verified) |
| Pages individually deep-audited (UI→API→DB) | 15 (overview, users, gates, lockdown, students, alerts, health, audit-logs, sessions + batch2's 28 real admin pages traced at API level) |
| API routes total | **1060** (verified `find src/app/api -name route.ts`) |
| Security findings | 33 |
| Cross-role conflicts identified | 5 |
| Findings fixed | 5 (L-03, D-02, U-02, G-02, G-03) |
| Findings closed (no fix needed) | 3 (U-01, CROSS-05, ADM-B2-01) |
| Findings open | 27 |

**Honest coverage note:** The ~613 pages are inventoried and their auth models documented at the API level, but only ~15 individual pages received a full UI→API→DB trace. The remaining ~598 pages are covered at the API/auth layer (every role's API set is inventoried with `requiredRole` traced), not at the individual UI component level. This is the "discovery coverage" vs. "audit coverage" distinction — discovery is ~100%, deep audit is ~2.5%.

**Audit coverage:** Discovery = ~100%. Deep audit = ~2%.

The deep audit covers the highest-risk pages: admin dashboard, user management, gates, lockdown, students, and all cross-role permission boundaries. The remaining ~580 pages have their auth model documented but not individual UI→API→DB traces.

---

## 1. Role Hierarchy (Verified)

```
sysadmin (tier 100)
  └── admin (tier 80–90)
        ├── principal (tier 60)
        │     ├── vice_principal
        │     ├── dean
        │     └── hod (tier 40–50)
        │           └── faculty (tier 30)
        ├── supervisor (tier 40–50)
        ├── controller_examinations
        ├── addl_controller_* (×3)
        │
        ├── oie / exam_branch / exam_superintendent / emo (tier 30)
        ├── caretaker / deputy_warden / hostel_manager (tier 20–30)
        ├── mess_incharge
        ├── chief_warden
        │
        ├── operator (tier 10–20)
        ├── worker (tier 10–20, time-restricted)
        ├── guardian / parent (tier 10–20)
        │
        └── student (tier 5–10) / visitor (tier 5–10)
```

## 2. Security Findings (Consolidated, Prioritized)

### FIXED (5 commits)
| ID | Sev | Finding | Commit |
|----|-----|---------|--------|
| **L-03** | HIGH | Admin can delegate `sysadmin` role via `/api/admin/roles/delegate` | `55edd81b` |
| **D-02** | Medium | `checkSystemHealth()` failure silently reports all-OK | `14ce194e` |
| **U-02** | Low | No last-sysadmin suspension guard | `4c8ca4c3` |
| **G-02** | Info | `GET /api/operator/mode` is public | `263f9efd` |
| **G-03** | Medium | `GET /api/gate/devices` uses Supabase service client (RLS bypass) | `f4922a25` |

### CLOSED (no fix needed)
| ID | Sev | Finding | Why |
|----|-----|---------|-----|
| U-01 | ~~Med~~ | `GET /api/users` header trust | `withApiChain` → `withAuthorization` overwrites headers from JWT |
| CROSS-05 | ~~Med~~ | `sessions/revoke-all` no step-up | Already has `requiresStepUp` + two-person approval |
| ADM-B2-01 | ~~Med~~ | `GET /api/faculty/attendance` no role guard | Has `requiredRole: ["admin","sysadmin","hod","faculty","staff","principal"]` |

### OPEN (25 findings)
| Priority | Count | Examples |
|----------|-------|----------|
| P2 | 1 | LKD-02 (sysadmin break-glass lockdown — by design, documented) |
| P3 | 8 | A-05, LKD-04, G-01, STU-01, SES-01, AUD-02, ADM-B2-02, ADM-B2-04 |
| Medium | 2 | STU-S1 (student attendance live impersonation), STU-S2 (capabilities demo placeholder) |
| Informational | 15 | Design observations, unverified areas |

## 3. Architecture Observations

### Correct
- ✅ JWT-based auth with 30 s user-row cache
- ✅ HMAC-signed trusted headers (`signTrustedHeaders`)
- ✅ `withApiChain` → `withAuthorization` → handler (consistent auth chain)
- ✅ Two-person rule for campus lockdown (admin → PENDING_PRINCIPAL)
- ✅ Role-scoped data access at the API layer (HOD dept, Faculty class, Guardian child)
- ✅ Sentinel gate protection (`UNKNOWN` gate code cannot be created/modified)
- ✅ Step-up authentication for high-impact actions (gate mode, lockdown approve/lift)
- ✅ DB-verified role check for `scope=all` audit logs

### Broken / Incomplete
- ❌ L-03: Delegation endpoint missing sysadmin guard (P0)
- ❌ D-02: False-healthy status on health check failure (P1)
- ❌ U-02: No last-sysadmin protection (P1)
- ⚠️ Frontend `AuthGuard` is UX-only, not a security boundary (by design)
- ⚠️ ~580 pages have auth model documented but not individually deep-audited

## 4. Mock vs Production

| Data Source | Used By | Risk |
|-------------|---------|------|
| Postgres pool (`@/lib/postgres`) | All `/api/admin/*` routes | Low (server-side, no RLS bypass) |
| Supabase service client | `GET /api/gate/devices`, `GET /api/students/stats`, `findWardenScopedStudents` | Medium (bypasses RLS; role guard is the only protection) |
| Mock logins (`password123`) | All roles in dev | High (dev only; production must not use these) |

## 5. Master Architecture Diagram

```
USER → login → JWT + Supabase session
         ↓
   withAuthorization (role check + HMAC-signed headers)
         ↓
   ┌─────────────────────────────────────────────────────────┐
   │  /api/admin/*    → admin, sysadmin                      │
   │  /api/sysadmin/* → sysadmin                             │
   │  /api/principal/ → principal                            │
   │  /api/hod/*      → hod (dept-scoped)                    │
   │  /api/faculty/*  → faculty (class-scoped)               │
   │  /api/student/*  → student (self only)                  │
   │  /api/operator/* → operator, worker                     │
   │  /api/{role}/*   → role-specific                        │
   └─────────────────────────────────────────────────────────┘
         ↓
   ┌──────────────────┐    ┌──────────────────┐
   │ Postgres pool    │    │ Supabase service │
   │ (no RLS bypass)  │    │ (RLS bypass)     │
   └────────┬─────────┘    └────────┬─────────┘
            ↓                       ↓
   ┌─────────────────────────────────────────┐
   │  public.users, gates, alerts,          │
   │  audit_logs, movement_logs,            │
   │  student_details, delegations,         │
   │  schema_migrations, job_runs,          │
   │  api_metrics, backups, ...             │
   └─────────────────────────────────────────┘
```

## 6. Unverified Areas

| Area | Why Unverified |
|------|---------------|
| 580 of ~600 pages | Auth model documented; individual UI→API→DB traces not done |
| All `/api/principal/*` routes (37) | Whether they reject admin is UNVERIFIED |
| All `/api/hod/*` routes | Department scoping enforcement UNVERIFIED for all |
| `chief_warden`, `dean`, `controller_examinations` API scoping | No dedicated route groups found; likely share other role's APIs |
| `hostel` legacy role | No dedicated routes; folded into `principal` (migration 20261125000001) |

## 7. Remediation Order (Completed)

| # | ID | Status |
|---|-----|--------|
| 1 | L-03 (P0) | ✅ `55edd81b` |
| 2 | D-02 (P1) | ✅ `14ce194e` |
| 3 | U-02 (P1) | ✅ `4c8ca4c3` |
| 4 | G-02 (P2) | ✅ `263f9efd` |
| 5 | G-03 (P2) | ✅ `f4922a25` |
| 6 | Remaining P3 | OPEN (by-design or low-risk) |
