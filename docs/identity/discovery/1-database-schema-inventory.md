# 1. Database Schema Inventory

Part of the `docs/identity/discovery/` deliverable set for the
Institutional-DB → Google SSO → Student-Identity integration.
See `phase1-database-and-backend-discovery.md` for the full narrative; this file
is the per-table inventory the directive asked for ("for every discovered
table, document: purpose / PK / columns / FK / unique / relationships / count /
nullability / authoritative-or-derived / reuse-or-extend-or-leave").

All counts read live from `gate_monitor` (container `postgres`) on 2026-12-15.
No PII is printed; only column names + counts.

---

## A. Authoritative identity / account tables

### `users` — THE authoritative account table
| Field | Value |
|---|---|
| Schema | `public` |
| Purpose | Single source of truth for every institutional account (student, faculty, staff, admin). |
| PK | `id uuid` (`gen_random_uuid()`) |
| Rows | **1,588** |
| Key columns | `unique_id` (institutional id, UNIQUE), `handle` (UNIQUE), `name`, `role` (CHECK over 38 keys), `email` (UNIQUE, not null), `login_identifier` (UNIQUE, nullable), `auth_provider` (default `'email'`), `status` (CHECK: ACTIVE/LOCKED/SUSPENDED/DISABLED/DEPROVISIONED), `password_hash`/`pin_hash`, `mfa_required`, `onboarded_at`, `employee_id` |
| FKs | none (this is the parent) |
| Uniques | `users_email_key`, `users_unique_id_key`, `users_handle_key`, `users_login_identifier_key` |
| Relationships | 1:1 → `student_details.user_id`, `staff_profiles.staff_id`, `employee_details.user_id`; 1:N → `sessions`, `audit_logs`, `user_roles`, `onboarding_progress`, `access_requests` |
| Nullability | `email`, `name`, `role`, `status`, `id` NOT NULL; `login_identifier`, `employee_id`, `password_hash` nullable |
| Authoritative? | **YES — authoritative.** All identity logic keys off this. |
| Reuse / extend / leave | **REUSE unchanged.** SSO adds no column here; the external (Google) subject is stored in the new `external_identities` table (see §D). `auth_provider` is reserved for a future `'google'` value. |

**Role distribution (1,588):** student 1532 · faculty 14 · worker 10 · sysadmin 5 · principal 5 · hostel_manager 2 · operator 2 · (exam_branch, exam_superintendent, deputy_warden, guardian, hod, addl_controller_automation, mess_incharge, oie, addl_controller_results, parent, controller_examinations, staff, caretaker — 1 each).
**Status:** ACTIVE 1576 · DISABLED 12 · LOCKED/SUSPENDED 0.

---

## B. Academic / employment extension tables (1:1 to `users`)

### `student_details` — student academic profile
| Field | Value |
|---|---|
| Purpose | 1:1 academic extension of a student `users` row. |
| PK | `user_id uuid` (composite with cascade); FK → `users.id` `ON DELETE CASCADE`. Also has `roll` (varchar, NOT NULL, UNIQUE). |
| Rows | **1,526** (3 `users.role='student'` rows have no `student_details` row; 1,523 emails match `users.email`, **3 drifted**). |
| Key columns | `user_id`, `roll`, `year` (int), `section`, `batch`, `course`, `department`, `branch`, `semester`, `regulation`, `admission_date`, `academic_status` (**entirely NULL — not populated**), `status_reason`, `email` (a *second* email copy — drifted), `gender`, `dob`, `student_name`, `guardian_id`, `hostel_block`, `room_number`, `htno`, `eamcet_htno` |
| Relationships | `user_id` FK→`users.id`; `guardian_id`/`warden_id`/`room_id` are nullable refs (guardian→`users`, warden/room→other tables). |
| Nullability | `user_id`, `roll`, `class_representative` NOT NULL; everything else nullable. `academic_status` = 0/1,526 non-null. |
| Authoritative? | **DERIVED** (academic detail). The authoritative *login* email is `users.email`; `student_details.email` is an academic duplicate and **must not** be used for identity matching. |
| Reuse / extend / leave | **LEAVE UNCHANGED.** Read for directory display; never the matching key. |

### `staff_profiles` / `employee_details` — staff/employee profiles
| Field | Value |
|---|---|
| Purpose | 1:1 staff & employment profiles. |
| PK/FK | `staff_profiles.staff_id` FK→`users.id`; `employee_details.user_id` FK→`users.id`. |
| Rows | `staff_profiles` = **0**; `employee_details` = **1**. |
| Authoritative? | **DERIVED**, currently unpopulated. The 14 faculty `users` have **no** `staff_profiles`/`employee_details` rows and **no** `employee_id` set. |
| Reuse / extend / leave | **LEAVE UNCHANGED.** If staff SSO is later required, these are the extension point (add `employee_id` + a profile row); out of scope now. |

---

## C. Roles, permissions & access (RBAC)

### `config_roles_registry`
| Field | Value |
|---|---|
| Purpose | Role *definitions* (`code`, `display_name`, `is_privileged`, `is_super`, `is_active`). |
| Rows | **10** |
| Authoritative? | Yes for role *metadata*; the per-user role is `users.role` + `user_roles`. |
| Reuse / extend / leave | **REUSE.** |

### `user_roles`
| Field | Value |
|---|---|
| Purpose | Multi-role grants: `user_id, role, granted_at`. |
| Rows | **~1,607** (≈ one per user; sysadmin carries ~6). |
| Relationships | `user_id` FK→`users.id`. |
| Authoritative? | Yes (secondary role source). |
| Reuse / extend / leave | **REUSE.** |

### `role_route_guard`
| Field | Value |
|---|---|
| Purpose | Maps `role → route_prefix` (route-level RBAC enforcement). |
| Rows | **19** |
| Reuse / extend / leave | **REUSE unchanged.** SSO login must resolve to `users.role`/`user_roles` and pass through this guard; nothing auto-promotes. |

### `rbac_roles` / `rbac_capabilities` (unused)
| Field | Value |
|---|---|
| Rows | **0** (both empty). |
| Note | Referenced in a few admin UI files but **not** the live source. |
| Reuse / extend / leave | **LEAVE / do not use.** Live RBAC = `authContext.ts` reading `users.role` + `user_roles` + `config_roles_registry` + `role_route_guard`. |

### `permissions` (NOT an RBAC table)
| Field | Value |
|---|---|
| Rows | **64** |
| Note | Workflow *ticket* grants (gate/hostel passes) — **do not confuse with authorization.** |
| Reuse / extend / leave | **LEAVE unchanged.** |

---

## D. NEW additive SSO tables (this build — see the migration)

Migration `20271230000007_identity_sso_external_tables.sql` (additive, RLS ON,
`gate_app` policies, rollback = `DROP TABLE`):

### `external_identities`
| Field | Value |
|---|---|
| Purpose | "This `users.id` is linked to upstream subject `X` (email `Y`, verified)." |
| PK | `id uuid` default `gen_random_uuid()` |
| Key columns | `user_id` FK→`users.id` `ON DELETE CASCADE`, `provider` CHECK(google/keycloak/oidc), `provider_subject` (stable Google `sub`), `provider_email`, `email_verified`, `status` (linked/unlinked/conflict/pending_approval), `linked_at`, `linked_by` FK→`users.id` |
| Uniques | **`UNIQUE(provider, provider_subject)`** — one Google sub → one account (duplicate rejected); `UNIQUE(user_id, provider, provider_subject)`. |
| Authoritative? | Authoritative *link* store (new). |
| Reuse / extend / leave | **NEW — extend point for the integration.** |

### `sso_providers`
| Field | Value |
|---|---|
| Purpose | Server-side SSO provider config. |
| Key columns | `kind` (UNIQUE), `client_id`, `issuer_url`, `redirect_uri`, `scopes text[]`, `pkce_method`, `enabled`, `config jsonb` (**secrets stay server-side; never serialized to UI**). |
| Reuse / extend / leave | **NEW.** |

### `sso_nonce_store`
| Field | Value |
|---|---|
| Purpose | Short-TTL PKCE `state` + `code_verifier` for cross-origin browser flows. |
| PK | `state` (text) |
| Key columns | `code_verifier`, `user_email_hint`, `expires_at` (~10 min), `created_at`. |
| Reuse / extend / leave | **NEW.** |

---

## E. Authentication / session / audit infrastructure (existing, reused)

| Table | Rows | Purpose | Reuse? |
|---|---|---|---|
| `sessions` | 60 | Refresh-token sessions (`user_id`, `refresh_hash`, `expires_at`, `revoked_at`, `device_hash`, `rotated_at`, `step_up_at`) | REUSE |
| `login_attempts` | — | Lockout tracking (`identifier`, `failed_count`, `locked_until`) | REUSE |
| `password_reset_tokens` | — | Email reset flow | REUSE |
| `mfa_challenges`, `user_passkeys`, `webauthn_credentials`, `webauthn_challenges` | — | MFA / passkeys | REUSE (auth-extensibility) |
| `onboarding_progress` | — | First-login onboarding steps (`user_id, step, completed`) | REUSE |
| `access_requests` | — | Role access requests (`requester_id, requested_role, status, decided_by`) | REUSE |
| `audit_logs` / `audit_chain` / `privileged_login_alerts` / `data_compliance_logs` | — | Append-only audit | REUSE |

**Identity layer (TS):** `src/lib/identity/*` + `src/app/api/v1/identity/*` (53 routes),
`AUTH_MODE=mock` (in-memory). Provider + external-identity records were **not**
persisted in Postgres until this build's `repositories-postgres.ts` + migration.

---

## F. Explicitly NOT part of identity (do not touch)

`gate_*` monitoring tables, `course_*`/attendance/academic modules, `bot_*`
utilities (the 22 `.py` files are standalone utilities, not the backend).
The backend is Next.js/TypeScript + Postgres, not Python.
