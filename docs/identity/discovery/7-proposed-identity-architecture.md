# 7. Proposed Identity Architecture

The target: connect existing institutional records to Google-authenticated
identities so the College Monitoring app recognizes them — **without** a
second user DB, without manual profile recreation, and with clean,
language-agnostic service boundaries so the identity service can later move to
Rust/Mojo without redesigning the model.

## Design principles (decisions D1–D9)
| D | Decision | Why |
|---|---|---|
| D1 | Authoritative account = `users`; **no new user table.** SSO links map to `users.id`. | One source of truth; no duplicate identity store. |
| D2 | Matching key = `lower(users.email)`. | UNIQUE, fully populated, 0 dup → deterministic. `student_details.email` is a drifted copy, never used. |
| D3 | Permanent external key = Google **`sub`** (stable); email only for initial match. | `sub` never changes; email can be typo'd. |
| D4 | **Additive-only** schema (3 new tables); rollback = `DROP TABLE`. | No existing table altered. |
| D5 | Keycloak not deployed — admin chooses direct-app-OIDC vs. deploy Keycloak. | DB model is identical either way. |
| D6/7 | In-memory repos stay the **test foundation**; Postgres repos are the **deployment layer** (selected when `AUTH_MODE=live`). | "All tests pass on in-memory" must not be misread as "deployment-ready." |
| D8 | First link is **admin-approved** (no auto-registration of unknown Google accounts). | Institutional trust model. |
| D9 | Local commits only; no push; apply the migration on the next normal build. | Per the standing no-redeploy / no-push rule. |

## Layered view
```
Browser / LoginForm.tsx  (SSO button + Google mark, 503-config-gated)
        │
   Authorization-code + PKCE  (state + code_verifier in sso_nonce_store, TTL ~10m)
        │
 Google (or Keycloak)  →  /api/v1/identity/auth/sso/google  →  /oidc/callback
        │
 Identity service  (src/lib/identity/services.ts, AUTH_MODE=live)
        │  userService  authService  linkIdentity  providerService  importService
        │
 Repositories
   ├── user / session / role / audit     (in-memory foundation)
   └── provider + external-identity + nonce  (Postgres, repositories-postgres.ts)
        │
 PostgreSQL  (gate_monitor)
   users ─┐
   student_details ─┤ (read, never the matching key)
   user_roles / config_roles_registry / role_route_guard  (RBAC, reused)
   ┌─────────────── new, additive, RLS ───────────────┐
   │  external_identities   (Google sub → users.id)   │
   │  sso_providers         (server-side config, secrets in config jsonb)
   │  sso_nonce_store       (PKCE state, single-use, TTL)
   └───────────────────────────────────────────────────┘
```

## The matching / eligibility rules (the heart of the flow)
1. **Authenticate** with Google → get `sub` + verified `email`.
2. **Match** `lower(verified email)` to `users.email`.
   - No match → **deny** (unknown user; no auto-registration).
   - Match but `users.status ≠ ACTIVE` → **deny** (reactivation needed).
3. **Link check** on `external_identities`:
   - `sub` already linked to **this** account → return the existing link (idempotent).
   - `sub` already linked to **another** account → **conflict** (UNIQUE violation →
     409; recorded in audit + Conflicts UI; admin resolves).
   - Otherwise → create a **pending** link (admin-approved trust model).
4. **Authorize** via the existing RBAC (`users.role` + `user_roles` +
   `role_route_guard`). Google never grants a role.
5. **Onboard** first login via `onboarding_progress` / `users.onboarded_at`.

## Service boundaries (Rust/Mojo-migration safe)
The identity service is a **pure function layer** over three narrow interfaces:
- `ProviderRepo` (list/get/update/upsert providers),
- `IdentityRepo` (link/unlink/findBySubject/conflict),
- `NonceStore` (store/consume PKCE state).
All domain events (`events.ts`) and audit types are already separated from
transport (no HTTP, no UI inside the service). Moving the implementation to
Rust/Mojo means re-implementing those three interfaces against the same Postgres
schema — the identity model (`InstitutionalUser`, `ExternalIdentity`,
`ProviderKind`, link-status enum) and the matching rules are language-agnostic
and are pinned by the test suite. No redesign required.

## What stays put (harm isolation)
- No second identity DB. No change to `users`, `student_details`, or RBAC.
- The UniversityOS/AUTOPILOT Rust-Tokio project (the *other* `docs/autonomous/`
  tree) is untouched; this harness lives under `docs/identity/autonomous/`.
- Single-host, no Kubernetes.
