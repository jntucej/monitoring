# PHASE 6 — Role-by-Role Verification (top 3 senior roles)

Evidence-driven. All logins + endpoint probes against the **live** local stack
(`next` :3000 → BFF; DB `gate_monitor`). Real tokens, real HTTP responses.

## Test credentials (local, reversible, documented in defect-register D-P1-02)
| role | login | password | status |
|---|---|---|---|
| admin | admin@jntucej.ac.in | GmAdmin@2026Test | ✅ login 200 → JWT |
| sysadmin | sysadmin@jntucej.ac.in | GmSysadmin@2026Test | ✅ login 200 → JWT |
| principal | principal@jntucej.ac.in | GmPrincipal@2026Test | ✅ login 200 → JWT |

All 3 users: `status=ACTIVE`, `password_must_change=false`.

## RBAC verification (gated endpoints, clean non-burst tests)

| Endpoint (requiredRole) | admin | sysadmin | principal | Expected | Result |
|---|---|---|---|---|---|
| `/api/admin/presence` | 200 | 200 | 200 | senior-allow | ✅ |
| `/api/admin/health/overview` (`["sysadmin","admin"]`) | 200 | 200 | **403** | principal denied | ✅ RBAC enforced |
| `/api/admin/audit-logs` | 200 | 200 | **403** | principal denied | ✅ |
| `/api/principal/catch-up` | 200 | 200 | 200 | principal + senior | ✅ |

**Verdict:** Backend authorization is **enforcing correctly**. The `principal` role is
genuinely denied admin endpoints (403 FORBIDDEN), not merely hidden in the UI. This
satisfies the mission rule "Do not confuse hiding a UI element with enforcing backend
authorization."

## KPIs / dashboards (real data)
- `GET /api/admin/presence` → 200, `byBranch` populated from `campus_occupancy`
  (CSE inside=3, unassigned inside=2 …) — proves synthetic data → DB → API → response chain.
- `GET /api/admin/health/overview` → 200, app/database/infra/redis tabs (REAL app+db,
  infra+redis best-effort when Prometheus absent).
- `GET /api/admin/audit-logs` → 200, `items` from `audit_logs` (1041+ rows).

## Defects found during Phase 6
- **D-P2-03 (P2) — rate-limit failures are indistinguishable from auth 403.**
  Burst-hitting gated routes returns HTTP 403 with `code:"FORBIDDEN", message:"Insufficient
  role"` for **rate-limit** rejections, not just authorization failures. Operators cannot
  tell "you're throttled" from "you lack the role" from the response. Repro: 12 rapid
  requests to one gated route → 403 FORBIDDEN (throttle), vs a single clean request → 200/403
  (real). Root cause: `withRateLimit` and `withAuthorization` both emit `FORBIDDEN`/403 with
  role-flavored messages. Suggested fix: give rate-limit its own 429 + distinct error code.

## Not yet covered (pending subagent role-inventory + per-role creds)
- The ~22 other seeded roles (hod, faculty, student, operator, warden, exam_*, etc.) need
  per-credential verification. Their stored hashes may not match `reset-role-passwords.sql`
  values (see D-P1-02). To be completed once `role-inventory.md` (subagent C) lands and the
  per-role passwords are confirmed/reset.
