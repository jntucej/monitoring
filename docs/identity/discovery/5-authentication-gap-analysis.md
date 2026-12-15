# 5. Authentication Gap Analysis

What exists, what is missing, and the exact gaps the SSO build closes.
Read from `src/lib/identity/*`, `src/app/api/v1/identity/*` and live DB
metadata (confirmed, not inferred).

## What exists today
| Component | Status |
|---|---|
| Email/password login | In use (`users.password_hash`, `login_attempts`, `password_reset_tokens`). |
| MFA / passkeys | `mfa_challenges`, `user_passkeys`, `webauthn_credentials`, `webauthn_challenges`, `users.mfa_required`, `users.totp_secret_hash`. |
| Sessions | `sessions` (refresh-token, rotation, `step_up_at`) — 60 rows. |
| Onboarding | `onboarding_progress` + `users.onboarded_at`. |
| Access requests | `access_requests`. |
| Identity service (TS) | `src/lib/identity/*`, 53 API routes, **`AUTH_MODE=mock`** — provider + external-identity records were **in-memory only** (lost on restart). |
| Google/OIDC callback endpoints | Present (`/api/v1/identity/auth/sso/google`, `/oidc/callback`) but return **503 `PROVIDER_NOT_CONFIGURED`** — no stored, enabled provider. |
| RBAC | `users.role` + `user_roles` + `config_roles_registry` + `role_route_guard` via `authContext.ts` (see doc 4). |

## The gaps (and how this build closes each)

### G1 — No persisted external-identity table (CLOSED by design)
The DB had **no** place to store "this `users.id` is linked to Google
subject `X`." The TS module kept links in memory.
→ **New `external_identities` table** (UNIQUE provider+subject, FK→`users`),
Postgres-backed repo (`repositories-postgres.ts`), wired in `services.ts`
when `AUTH_MODE=live`.

### G2 — No SSO provider configuration table (CLOSED by design)
No stored client id / issuer / redirect / scopes.
→ **New `sso_providers` table** with `config jsonb` for server-side secrets
(never serialized to the UI).

### G3 — No durable PKCE state/nonce (CLOSED by design)
`state`/`code_verifier` lived in the browser memory only.
→ **New `sso_nonce_store`** (short-TTL, `FOR UPDATE` + delete = single-use,
replay-safe).

### G4 — No eligibility / conflict rules in code (CLOSED, tested)
SSO must: reject unknown emails, reject non-ACTIVE, reject a duplicate Google
`sub` claiming another account, and make first links admin-approved.
→ `userService.linkIdentity` enforces verified-email match + subject
uniqueness; rules pinned by `tests/unit/identity-sso-matching.test.ts`
(22 cases, all passing).

### G5 — `users.auth_provider` still uniform `'email'` (OPEN, by design)
No `'google'` value yet. This is intentional: the account remains
email-matched; the Google link lives in `external_identities`. Setting
`auth_provider='google'` is a **future** step and is **out of scope** (it
would be a data write to `users`, which this build avoids).

### G6 — Keycloak not deployed on this host (OPEN — admin decision)
The "Google → Keycloak → backend" architecture has no Keycloak broker
today. **Decision D5:** either (a) run the app's own Google OIDC
(authorization-code + PKCE) directly, or (b) deploy Keycloak. The
`external_identities` model is identical for both; the provider record
stores whichever is used. **Left unresolved for the owner** — not a code
blocker.

### G7 — User/session/role/audit repos still in-memory in the TS module (OPEN — milestone)
Only the SSO-critical stores (providers, external links, nonce) moved to
Postgres in this build. The `users`/sessions/roles/audit in-memory repos
remain the deterministic test foundation; their Postgres counterparts are a
later milestone. Recorded explicitly so "tests pass on in-memory" is not
misread as "fully deployment-ready."

## What is NOT a gap (do not "fix")
- RBAC: fully reusable, no change needed (doc 4).
- Institutional data: `users` + `student_details` are clean enough; the 3
  `student_details.email` drifts + 1 department null + empty
  `academic_status` are data-quality notes, not SSO blockers (doc 3).
