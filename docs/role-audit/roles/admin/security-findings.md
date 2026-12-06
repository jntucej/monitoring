# Security Findings — Admin Role (Investigation Phase 3)

## U-01: `x-user-role` Header Trust — RESOLVED (NOT A VULNERABILITY)

### Original claim
> `GET /api/users` checks `x-user-role` header (set by frontend), not the JWT.

### Investigation result

`GET /api/users` is wrapped in `withApiChain(handleGet, { requiredRole: ['admin','sysadmin'], ... })` (line 574–578 of `src/app/api/users/route.ts`).

`withApiChain` calls `withAuthorization` internally (`src/lib/api-chain.ts` line 134). Before the handler runs, `withAuthorization`:

1. Extracts and verifies the Bearer JWT → `requireAuthUser(bearer(req))` → `AuthContext { userId, role, email }`
2. **Replaces** `x-user-id`, `x-user-role`, `x-user-email` with values from the verified JWT (`src/middleware/authorization.ts` lines 205–208):
   ```ts
   headers.set("x-user-id", auth.userId);
   headers.set("x-user-role", auth.role);
   if (auth.email) headers.set("x-user-email", auth.email);
   else headers.delete("x-user-email");
   ```
3. Signs the identity with HMAC: `headers.set("x-mw-signature", signTrustedHeaders(...))`
4. Forwards the **rewritten** `NextRequest` to the handler

The `x-user-role` read inside `handleGet` (line 38) is therefore reading the **middleware-injected, JWT-derived value** — not a client-controlled header. A client that sends `x-user-role: admin` in the raw request has it **overwritten** before the handler sees it.

**Second guarantee:** `src/server/http/trusted-headers.ts` adds an HMAC signature (`x-mw-signature` + `x-mw-timestamp`, 30 s TTL). Any route that calls `requireTrustedHeaders(req)` rejects the request if the signature is missing, stale, or wrong. `GET /api/users` does **not** call `requireTrustedHeaders` — it relies solely on `withAuthorization` having overwritten the headers. This is safe as long as `withAuthorization` is the entry point, which it is.

**Conclusion:** U-01 is closed. The original audit flagged a non-issue because the `x-user-role` read was misread as client-supplied when it is middleware-injected.

### Residual risk (U-04, now LOW → INFORMATIONAL)

Routes that call `requireTrustedHeaders` get a second HMAC guarantee. `GET /api/users` does not. If a future refactor accidentally removes the `withApiChain` wrapper from `GET /api/users`, the handler would read the raw (client-controlled) `x-user-role` with no HMAC check. This is a **maintainability risk**, not a current vulnerability.

---

## U-02: Last Sysadmin Suspension — VERIFIED, NO GUARD

### Investigation

`PATCH /api/admin/users/{id}` (`src/app/api/admin/users/[id]/route.ts` lines 82–158):

- Loads target user with department scoping: `callerDept = caller.department_id` (admin has `department_id = NULL` → no filter → sees all users)
- Status toggle: `ALLOWED_STATUSES = ["ACTIVE", "SUSPENDED"]`
- **No check on target role** before suspending. The handler does not verify whether the target is a sysadmin, or whether this would be the last active sysadmin.
- `invalidateAllUserSessions(targetUserId)` is called after suspension — immediately kills all sessions for that user.

**Impact:** An admin can suspend the last active sysadmin, locking out all sysadmin capabilities. Recovery requires DB-level intervention (`UPDATE users SET status='ACTIVE' WHERE id=...`).

### Protection requirement (documented, not implemented)

Before suspending a user whose role is `sysadmin`, check:
```sql
SELECT COUNT(*) FROM users WHERE role = 'sysadmin' AND status = 'ACTIVE' AND id != $1;
-- if count = 0 → reject with LAST_SYSADMIN error
```
This guard does not exist in the codebase. **VERIFIED MISSING.**

---

## D-02: False-Healthy Status — VERIFIED

### Investigation

`src/app/api/admin/overview/route.ts` lines 44–64:

```ts
let serviceHealth = ["ok", "ok", "ok", "ok", "ok"];
try {
  const { checkSystemHealth } = await import("@/lib/health");
  const health = await checkSystemHealth();
  // ... map components to 5 health states
} catch {
  // health engine unavailable — leave the nominal stub
}
```

When `checkSystemHealth()` throws (DB down, Redis down, health module not yet initialized), the catch block **silently leaves the all-OK stub**. The KPI dashboard then reports "all services healthy" even though the health check itself failed.

`checkSystemHealth()` in `src/lib/health.ts` does proper individual component checks (Redis ping, DB query, etc.), but the **caller** swallows all errors.

**Expected behavior:** When the health engine is unavailable, the response should distinguish "unknown" (health check failed) from "healthy" (all components confirmed OK). The current implementation conflates them.

**VERIFIED BROKEN** — the dashboard can display false-healthy status.

---

## D-07: TaskContinuity / UnifiedCampusCalendar Data Sources — RESOLVED

`find src/app/api/admin -name route.ts | grep -E "/actions|/events"`:

- `src/app/api/admin/actions/route.ts` ✅ exists
- `src/app/api/admin/events/route.ts` ✅ exists

Both routes exist and are referenced by the overview page. **D-07 closed — no missing APIs.**

---

## New Findings from Phase 1–2

| ID | Severity | Finding | Evidence | Status |
|----|----------|---------|----------|--------|
| L-01 | High | `/admin/lockdown` campus-wide from admin → `PENDING_PRINCIPAL` (two-person rule). But the `LIFT_ROLES` includes `sysadmin` as "break-glass" — sysadmin can lift a campus lockdown without principal sign-off. The comment says "sysadmin is not the campus's accountable Principal" yet the lift path allows sysadmin. This is a deliberate break-glass escape hatch but should be documented. | `src/app/api/admin/lockdown/route.ts` line 33–34, 51 | VERIFIED |
| L-02 | Medium | `PATCH /api/admin/users/{id}` has department scoping via `callerDept`. Admin has `department_id = NULL` so the filter is `IS NOT DISTINCT FROM NULL` → matches all users. This is correct for admin but means the same code path is used for department-scoped roles (hod, faculty) if they ever get access to this endpoint. Currently only admin+sysadmin can call it (`requiredRole: ["admin","sysadmin"]`) so the scoping is a no-op. | `src/app/api/admin/users/[id]/route.ts` lines 93–107 | VERIFIED |
| L-03 | **High** | `POST /api/admin/roles/delegate` has `requiredRole: ["admin","sysadmin"]` but **no check that `body.role !== "sysadmin"` when `auth.role === "admin"`**. An admin can delegate the `sysadmin` role (time-bound) to another user, bypassing the "admin cannot grant sysadmin" guard in `/api/admin/users/{id}/roles`. The delegation is time-bound (requires `expiresAt`) but a 30-day sysadmin delegation is functionally a sysadmin privilege escalation. | `src/app/api/admin/roles/delegate/route.ts` lines 15–52: no role restriction in the INSERT; line 74: `requiredRole: ["admin","sysadmin"]` | **VERIFIED — PRIVILEGE ESCALATION** |
