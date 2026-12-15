# 4. Role and Permission Inventory

The live RBAC model the app actually enforces, and what SSO must respect.
Confirmed by reading `src/lib/authContext.ts` + `src/lib/identity/authz.ts`
+ live `gate_monitor` tables — not assumed.

## Roles
- **No `public.roles` table.** Role *definitions* live in
  `config_roles_registry` (**10** rows: `code, display_name, is_privileged,
  is_super, is_active`).
- The **authoritative per-user role** is the `users.role` column (CHECK-constrained
  to **38** keys) **plus** the multi-role grants in `user_roles`
  (**~1,607** rows; a user can hold several, e.g. sysadmin ≈ 6).
- Current distribution (1,588 users): student 1532 · faculty 14 · worker 10 ·
  sysadmin 5 · principal 5 · hostel_manager 2 · operator 2 · and 14 other
  roles at 1 each (guardian, hod, parent, caretaker, mess_incharge, oie,
  exam_branch, exam_superintendent, deputy_warden, addl_controller_automation,
  addl_controller_results, controller_examinations, staff).

## Permissions (route-level RBAC)
- **`role_route_guard` (19 rows: `role, route_prefix, is_primary`)** is the
  live route guard. A role may access a route prefix only if a guard row
  exists. This is what `authContext.ts` evaluates on every request.
- `config_roles_registry` supplies role *metadata* (privileged/super/active).
- **`permissions` (64 rows) is NOT an RBAC grant table** — it is a workflow
  *ticket* table for gate/hostel pass workflows. Do not confuse the two.
- **`rbac_roles` / `rbac_capabilities` are empty (0 rows)** and are **not**
  the live source (referenced only in a few admin UI files).

## Enforcement point
`src/lib/authContext.ts` resolves the caller's roles from `users.role` +
`user_roles`, then checks capabilities against `config_roles_registry` +
`role_route_guard`. The TS identity module wraps this with
`withIamAuth` (`src/lib/identity/authz.ts` + `iam-policy.ts`, route-prefix →
capability map, 25 prefixes). The UI's AuthGuard / hidden nav links are
**UX only**; the server guard is the boundary.

## What SSO must respect (the reuse rule)
1. **A Google sign-in never grants or changes roles.** It authenticates the
   identity, then the user's *existing* `users.role`/`user_roles` apply.
2. SSO login must resolve through `role_route_guard` exactly like an
   email/password login — no new role path.
3. The identity module's IAM capabilities (`withIamAuth`) are reused as-is;
   SSO adds no new permissions.
4. Admin-only actions (approve a pending link, resolve a conflict, revoke a
   session, rotate provider secrets) are gated by the same IAM capabilities
   that gate the rest of the Identity Operations Center.

## Consequences
- No RBAC schema change for SSO. Rollback stays `DROP TABLE` on the 3 new
  SSO tables; `users.role`, `user_roles`, `config_roles_registry` and
  `role_route_guard` are untouched.
