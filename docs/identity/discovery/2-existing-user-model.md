# 2. Existing User Model

How a "user" is represented today, and how SSO slots onto it without a
duplicate identity store. All facts from live `gate_monitor` metadata +
`src/lib/identity` source (read, not inferred).

## The account is a single table: `users`
There is **no** `students`, `accounts`, or `identities` table. A student, a
faculty member, and an admin are all rows of `users`, differentiated by
`users.role` and by 1:1 extension tables (`student_details`,
`staff_profiles`, `employee_details`).

```
users (authoritative, 1,588 rows)
 ├── role = 'student'   → student_details (1:1, 1,526 rows: roll, year, dept…)
 ├── role = 'faculty'  → staff_profiles (1:1, 0 rows — not yet populated)
 │                       + employee_details (1:1, 1 row)
 └── role in (sysadmin, principal, worker, operator, …) → no extension table
```

## Key fields the SSO flow consumes
| Field | Value | Role in SSO |
|---|---|---|
| `users.email` | UNIQUE, 1,588/1,588 populated, 0 dup | **Matching key** (`lower(email)`). The Google-verified email is matched against this. |
| `users.status` | ACTIVE 1576 / DISABLED 12 | **Eligibility gate.** SSO sign-in rejects non-ACTIVE. |
| `users.role` / `user_roles` | 38 role keys / ~1,607 grants | **Authorization.** Google login never grants admin; the user's existing roles apply. |
| `users.auth_provider` | default `'email'` | Reserved extension point; a Google-authenticated account is still matched by email, then linked via `external_identities`. |
| `users.onboarded_at` | ts | Marks first-login onboarding complete. |
| `users.employee_id` | nullable, set on staff only | Staff SSO identity (out of scope now). |

## What SSO adds (and does NOT add)
- **Adds:** `external_identities` (the Google `sub` → `users.id` link, with the
  verified email + a conflict/linked/unlinked status), `sso_providers` (server-side
  config), `sso_nonce_store` (PKCE state). All new, all additive.
- **Does NOT add:** a second account table, a new role system, or any change to
  `users`. No Google claim writes back to institutional fields (name,
  department, roll) — those stay authoritative from `users`/`student_details`.

## The identity-service view (in the TS module)
`src/lib/identity/types.ts` models an `InstitutionalUser` (the in-app shape:
`id`, `institutionalId`, `email`, `fullName`, `role`, `status`, …) distinct from
the raw `users` row, and an `ExternalIdentity` (the upstream link). The
`userService`/`authService`/`providerService`/`linkIdentity` services operate on
these; in `AUTH_MODE=live` the provider + external-identity repos are
Postgres-backed (`repositories-postgres.ts`), user/session/role/audit remain
in-memory (a later milestone). The matching rule is pinned by
`tests/unit/identity-sso-matching.test.ts` (22 cases).

## Trust model (decision D3)
- **First link is admin-approved**, not auto-created. A Google sign-in whose
  verified email matches a `users.email` produces a *pending* link; an admin
  approves it (or a conflict is raised if the same Google `sub` is already
  linked to a different account). No unknown Google account is auto-provisioned.
