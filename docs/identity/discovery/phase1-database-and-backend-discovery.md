# Institutional Database → Google SSO → Student Identity Integration

## Phase 1 — Database & Backend Discovery Report

Generated against the **live** database: `gate_monitor` on the `postgres`
container (`postgres:5432/gate_monitor`). All findings below are from actual
`pg_catalog` / `information_schema` metadata and live row counts — not inferred
from filenames.

> **Scope note (important).** The brief refers to a "Python backend." The
> College Monitoring application is **Next.js (React 19) + PostgreSQL**, and the
> authentication/identity service being built is the TypeScript `src/lib/identity`
> module. The only Python in the repo (`bot_daemon.py`, `model_runtime/ocr.py`,
> `scripts/jira_*`, `scripts/telegram_deploy.py`) are standalone utilities, **not**
> the institutional-data backend. The institutional student/employee data lives
> entirely in PostgreSQL and is read by the Next.js app. The service boundaries
> proposed in §6 are language-agnostic so the identity service can be re-implemented
> in Rust/Mojo without changing the identity model.

---

## A. Database technology & schemas

- **Engine:** PostgreSQL (container `postgres`, single host, single DB `gate_monitor`).
- **Schemas:** one application schema, `public`. (`pg_catalog`, `information_schema` are the only others.)
- **~400 tables** in `public`. All application data is single-tenant; `tenants` exists but the deployment is single-host.
- **Row-level security is ON** for app data; policies grant the `gate_app` role broad DML. The app connects as `gate_app` (DSN `DATABASE_URL`, rebuilt from `POSTGRES_HOST/PORT/DB` + `GATE_APP_PASSWORD`).
- **Migration history:** `schema_migrations` (348 recorded, all applied, 0 drifted as of the last clean run). Migrations are additive + idempotent; a pre-migration (`20271221000099`) seeds two bootstrap sentinel users so spec-shape migrations' FKs resolve.

## B. Authoritative identity/account model (the "user" table)

The **single authoritative account table is `users`** — 1,588 rows.
There is **no separate `students`, `accounts`, or `identities` table**; students,
faculty, staff and admins are all rows of `users`, differentiated by `role` and by
1:1 extension tables.

| Column | Type | Nullable | Notes |
|---|---|---|---|
| `id` | uuid PK | not null | `gen_random_uuid()` |
| `unique_id` | varchar(50) | not null | **UNIQUE** — the institutional id |
| `handle` | text | null | **UNIQUE** |
| `name` | text | not null | full name |
| `role` | text | not null | **UNIQUE CHECK** over 38 role keys (see §D) |
| `email` | text | not null | **UNIQUE** — this is the institutional/Gmail address |
| `login_identifier` | text | null | **UNIQUE** — login alias (many are NULL for students) |
| `auth_provider` | text | not null, default `'email'` | **The SSO extension point** (currently all `'email'`) |
| `status` | text | not null, default `'ACTIVE'` | CHECK: `ACTIVE/LOCKED/SUSPENDED/DISABLED/DEPROVISIONED` |
| `password_hash` / `pin_hash` | text | null | credentials (never for Google) |
| `mfa_required`, `totp_secret_hash`, `onboarded_at` | bool/ts/tstz | — | onboarding/MFA state |
| `employee_id` | varchar(50) | null | for staff/faculty |
| `deleted_at` | tstz | null | soft delete |

**Unique constraints:** `users_email_key` (email), `users_unique_id_key`, `users_handle_key`, `users_login_identifier_key`.
**Triggers:** `trg_audit_on_user_change`, `trg_bump_operator_session_version`, `trg_sync_primary_role`, `trg_validate_user_role`, `trg_users_updated_at`.

**Role distribution (1,588):** student 1532 · faculty 14 · worker 10 · sysadmin 5 · principal 5 · hostel_manager 2 · operator 2 · exam_branch 1 · exam_superintendent 1 · deputy_warden 1 · guardian 1 · hod 1 · addl_controller_automation 1 · mess_incharge 1 · oie 1 · addl_controller_results 1 · parent 1 · controller_examinations 1 · staff 1 · caretaker 1.

**Status distribution:** ACTIVE 1576 · DISABLED 12 · (no LOCKED/SUSPENDED rows currently).

## C. Academic & employment extension tables (1:1 to `users`)

| Table | Rows | PK/FK | Purpose | Key columns |
|---|---|---|---|---|
| `student_details` | **1,526** | `user_id` FK→`users.id` (ON DELETE CASCADE) | Student academic profile | `user_id`, `roll`, `year`, `section`, `batch`, `course`, `department`, `branch`, `semester`, `regulation`, `admission_date`, `academic_status`, `status_reason`, `htno`, `eamcet_htno`, `email` (2nd copy), `gender`, `dob` |
| `staff_profiles` | 0 | `staff_id` FK→`users.id` | Staff/employee profile | `staff_id`, `employee_code`, `full_name`, `staff_category`, `designation`, `system_role_key`, `employment_type`, `primary_department`, `verified_email` |
| `employee_details` | 1 | `user_id` FK→`users.id` | Employment detail | `user_id`, `employee_id`, `designation`, `joining_date`, `is_hod`, `department_id`, `staff_category` |

> `staff_profiles` and `employee_details` are currently **empty/unpopulated**; the
> populated academic dataset is `student_details` (1,526 students). Faculty (14
> `users.role='faculty'`) have no `staff_profiles`/`employee_details` rows yet.

**Email join integrity:** `users.email` ↔ `student_details.email` match on **1,523 of
1,526** student rows; **3 rows** have a `student_details.email` with no matching
`users.email` (orphan / drift). `student_details` carries a *second* email column,
so the authoritative login email is `users.email`; the `student_details.email` copy
is an academic duplicate.

## D. Roles & permissions (RBAC)

- **Roles are not a `roles` table.** There is no `public.roles`. Role *definitions*
  live in `config_roles_registry` (10 rows: `code, display_name, is_privileged,
  is_super, is_active`); the authoritative per-user role is the `users.role`
  CHECK-constrained column (38 allowed keys) **plus** the multi-role table
  `user_roles` (`user_id, role, granted_at`) — 1,607 rows (≈ one row per user; a
  user can carry several roles, e.g. sysadmin=6 rows).
- **Permissions are route-based, not grant tables.** `role_route_guard`
  (19 rows: `role, route_prefix, is_primary`) maps each role to route prefixes.
  `rbac_roles` / `rbac_capabilities` exist but are **empty** and are **not** the
  live source — they are only referenced in a few admin UI files
  (`governance.ts`, `catalog.ts`, `AdminControlPlane.jsx`). The **authoritative**
  RBAC the app enforces is `authContext.ts`: it resolves a user's roles from
  `users.role` + `user_roles` and checks capabilities against
  `config_roles_registry` + `role_route_guard`. `permissions` (64 rows) is a
  **workflow ticket** table (gate/hostel pass workflows), **not** an
  authorization-grant table — do not confuse it with RBAC.
- **Authz enforcement** (app): `withIamAuth` capability wrapper in
  `src/lib/identity/authz.ts` + `iam-policy.ts` (route-prefix → permission map);
  server-side, UI is not the boundary.

## E. Gmail / institutional email data location

- **Primary (authoritative): `users.email`** — UNIQUE, 1,588/1,588 populated.
  Distribution: **1,518 Gmail** (`%@gmail.com`), **3 institutional** (`@jntuhcej.edu.in`/`@ucej.in`), **0 malformed**.
- **Duplicate (academic): `student_details.email`** — 1,523/1,526 populated, 3 missing; matches `users.email` on 1,523 rows.
- **Staff (unused): `staff_profiles.verified_email`** — 0 rows.

## F. Email data-quality counts (authoritative `users.email`)

| Metric | Count |
|---|---|
| Total users | 1,588 |
| With email | 1,588 |
| Missing email | 0 |
| Gmail addresses | 1,518 |
| Institutional (edu) addresses | 3 |
| Malformed | 0 |
| Duplicate emails | 0 (enforced by `users_email_key` UNIQUE) |
| ACTIVE | 1,576 · DISABLED 12 |

Normalization for matching: trim + lower-case (Postgres `lower(email)`); the
UNIQUE constraint already guarantees one user per email, so email-matching is
**deterministic and safe** on `users`. Do **not** rely on `student_details.email`
for identity (3-row drift); treat `users.email` as the matching key.

## G. Existing authentication components

- **Login:** `users.password_hash` (bcrypt) + `users.pin_hash`; `login_attempts`
  (identifier, success, failed_count, locked_until), `password_reset_tokens`,
  `login_identifier` login alias.
- **MFA / passkeys:** `users.mfa_required`, `users.totp_secret_hash`,
  `mfa_challenges`, `user_passkeys`, `webauthn_credentials`, `webauthn_challenges`.
- **Sessions:** `sessions` (`user_id`, `refresh_hash`, `expires_at`, `revoked_at`,
  `device_hash`, `rotated_at`, `successor_hash`, `step_up_at`) — 60 rows.
- **Audit:** `audit_logs` (append-only, GIN-indexed details), `audit_chain`,
  `login_attempts`, `privileged_login_alerts`, `data_compliance_logs`.
- **Identity layer (TS, in-memory/`AUTH_MODE=*** `src/lib/identity/*` +
  `src/app/api/v1/identity/*` (53 routes). Its provider records + external-identity
  links are **not** persisted in Postgres yet (no `sso_providers`, no
  `external_identities` table in the DB — confirmed by metadata search).
- **Onboarding:** `onboarding_progress` (`user_id, step, completed, completed_at`).
- **Access requests:** `access_requests` (`requester_id, requested_role,
  status, decided_by, decision_note`).

## H. Exact missing pieces required for Google SSO

1. **No external-identity table in Postgres.** The DB has no place to store
   "this `users.id` is linked to Google subject `X` (email `Y`, verified)."
   The TS identity module keeps these in memory and loses them on restart.
   → **Add a persisted `external_identities` table** (proposed in §I).
2. **`users.auth_provider` is uniform `'email'`** — no `google`/`keycloak`
   provider value, and no column for the upstream (Google) subject. The external
   subject is what the link table stores, not `users`.
3. **No SSO-provider configuration table** (`sso_providers`/Keycloak realm,
   client id, issuer). Currently mock-seeded in the TS module.
4. **Google OAuth callback / OIDC discovery is present in code**
   (`/api/v1/identity/auth/sso/google`, `/oidc/callback`) **but returns 503
   "provider not configured"** — there is no stored, enabled provider.
5. **No persisted `nonce`/`state` store** for the cross-origin PKCE exchange
   (kept in-memory in the UI); a durable, short-TTL store is needed for a
   real browser flow.
6. **`role_route_guard` has no Google-authenticated role path** — SSO login must
   land on the existing `users.role`/`user_roles` and pass through
   `role_route_guard`; nothing auto-promotes a user (a Google login never grants
   admin).

## I. Proposed additive migrations (smallest, reversible)

All additive; no existing table altered, no data rewritten, no drops.

```
1. external_identities
   id uuid PK default gen_random_uuid()
   user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE
   provider text NOT NULL CHECK (provider IN ('google','keycloak','oidc'))
   provider_subject text NOT NULL          -- stable Google `sub`
   provider_email text
   email_verified boolean NOT NULL default false
   status text NOT NULL default 'linked'    -- linked / unlinked / conflict
   linked_at tstz NOT NULL default now()
   linked_by uuid REFERENCES users(id)      -- admin who linked
   created_at tstz NOT NULL default now()
   updated_at tstz
   UNIQUE (provider, provider_subject)      -- one Google sub -> one account
   UNIQUE (user_id, provider, provider_subject)
   -- index: (user_id), (lower(provider_email))

2. sso_providers
   id uuid PK
   kind text NOT NULL                        -- google / keycloak / oidc
   name text
   client_id text
   issuer_url text
   redirect_uri text
   scopes text[]
   pkce_method text default 'S256'
   enabled boolean default false
   config jsonb                               -- secrets stay server-side only
   created_at / updated_at
   UNIQUE (kind)

3. sso_nonce_store   (short-TTL, for cross-origin PKCE)
   id text PK                                 -- the `state`
   code_verifier text NOT NULL
   user_email_hint text
   expires_at tstz NOT NULL                  -- ~10 min
   created_at tstz
```

- **No new role system.** SSO maps to existing `users.role`/`user_roles`;
  `role_route_guard` unchanged.
- Matching key is **`lower(users.email)`** (authoritative); Google `sub` is the
  permanent external key stored in `external_identities`.
- Uniqueness is enforced by the `UNIQUE (provider, provider_subject)` constraint;
  a second account claiming the same Google `sub` fails → audited conflict
  (recorded in `audit_logs`, surfaced in the Conflicts UI), never silent auto-link.
- **Rollback:** each migration is a single `CREATE TABLE`; revert = `DROP TABLE`
  (no data loss, no schema change to `users`).

## J. Risks & unresolved decisions

| # | Item | Severity | Notes |
|---|---|---|---|
| 1 | `users.email` is UNIQUE — email matching is deterministic, but a **typo in one Gmail** means the Google sign-in won't match. | Med | Data-quality: 3 `student_details.email` orphans + any future typos. Recommend a reconciliation pass, **not** auto-merge. |
| 2 | The authoritative login email is `users.email`, but the academic email lives in `student_details.email` (drifted on 3 rows). | Low | Match on `users.email` only; flag the 3 drifted rows. |
| 3 | **Keycloak is not deployed on this host.** The architecture "Google → Keycloak → backend" assumes a Keycloak broker; today there is none. | High | Unresolved: deploy Keycloak (separate DB, `:8080`) OR run the app's own Google OIDC (PKCE) directly. §I works for both; the provider record stores whichever. |
| 4 | 12 `users` are `DISABLED`. | Low | Eligibility gate must reject `DISABLED`/non-ACTIVE on SSO sign-in. |
| 5 | `rbac_roles`/`rbac_capabilities` are empty; real RBAC = `config_roles_registry` + `role_route_guard`. | Low | Confirm which the app actually reads before wiring SSO role resolution. |
| 6 | Identity layer is in-memory (`AUTH_MODE=*** Persisting `external_identities` + `sso_providers` is the bridge to durability. | Med | Required before a real browser flow. |
| 7 | `student_details.email` duplicates `users.email`; do not let Google overwrite institutional names/departments. | Med | Google supplies only auth + basic profile claims; institutional fields stay authoritative. |
| 8 | No push to `origin` (repo policy). All integration work stays local commits. | Info | Per standing instruction. |

**Decisions I need from you (cannot be discovered safely):**
1. **Keycloak vs. direct Google OIDC in the app** — do you want Keycloak deployed on this host, or should the Next.js backend complete Google OIDC (authorization-code + PKCE) directly and store the external link? (The DB model in §I is identical either way.)
2. **Confirm the matching key = `lower(users.email)`** (authoritative) — I will NOT use `student_details.email`.
3. **First-link trust model** — should first-time Google linking be **admin-approved** (recommended for a college) or **auto-link on verified email match**? I will default to admin-approved with a conflict/audit trail unless you say otherwise.
