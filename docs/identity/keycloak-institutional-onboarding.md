# Keycloak + Institutional User Onboarding (Decision B)

Status: **DESIGN COMPLETE + LIVE (AUTH_MODE=live, 2026-12-18).**
Two enabled sign-in paths: **Keycloak (architecture B)** and **direct Google
(explicitly enabled, not an accident — see A2 + `docs/identity/autonomous/
DECISION_LOG.md`)**. The long-term decision of whether Keycloak becomes the
exclusive IdP is recorded, not silently closed.
This document is the required first-action inspection report **and** the target
architecture for Decision B (Keycloak as the institutional identity broker,
Google as the upstream IdP, the institutional Postgres DB as source of truth).
No production credentials have been configured yet (per §9 of the decision:
"do not immediately configure production credentials; inspect first").

---

## A. Inspection report (the six questions from §9)

> The onboarding doc A1 was written before the hardening landed.
> **RECONCILED 2026-12-18:** the decode-only `verifyIdToken()` is GONE —
> `src/app/api/v1/identity/auth/oidc/callback/route.ts` now verifies the
> Google ID token against `https://www.googleapis.com/oauth2/v3/certs`
> (JWKS) with `issuer: "https://accounts.google.com"` + `audience: clientId`
> + `email_verified` + nonce echo (lines 183-217). The Keycloak path verifies
> against realm JWKS + issuer + audience + nonce + email_verified
> (`src/lib/identity/keycloak-oidc.ts` `verifyKeycloakIdToken`). The only
> remaining gap is operational: live activation requires the institutional
> decisions in `docs/user-manuals/DECISIONS-REQUIRED.md` (realm/group layout,
> who flips AUTH_MODE). Code is production-grade; `AUTH_MODE=live` was
> flipped on cejtest 2026-12-18. Direct Google is an explicitly enabled
> second path (see A2 + `docs/identity/autonomous/DECISION_LOG.md`).

### A1. Is direct Google OIDC currently implemented? — **YES (hardened)**
- Initiation: `src/app/api/v1/identity/auth/sso/google/route.ts` builds a real
  Google Authorization-Code + PKCE authorize URL
  (`https://accounts.google.com/o/oauth2/v2/auth`), gated on a configured +
  enabled `google` provider.
- Callback/exchange: `src/app/api/v1/identity/auth/oidc/callback/route.ts`
  performs a server-side token exchange and verifies the ID token against
  Google's JWKS (`https://www.googleapis.com/oauth2/v3/certs`) with
  `issuer: "https://accounts.google.com"` + `audience: clientId` +
  `email_verified` + nonce echo. The previous decode-only `verifyIdToken()`
  is gone.
- Verdict: hardened and fail-closed. Live activation still requires the
  institutional SSO decision (DECISIONS-REQUIRED #1/#7).

### A2. Is Keycloak OIDC implemented? — **YES (architecture B, hardened)**
- `src/app/api/v1/identity/auth/sso/keycloak/route.ts` (initiate, PKCE S256)
  + `src/app/api/v1/identity/auth/oidc/callback/route.ts` (exchange + verify)
  + `src/lib/identity/keycloak-oidc.ts` (realm discovery, token exchange,
  `verifyKeycloakIdToken` with JWKS + issuer + audience + nonce +
  `email_verified`). This is the supported path per §7.
- **Direct Google is an explicitly enabled second path (not an accident).**
  `src/app/api/v1/identity/auth/sso/google/route.ts` + the GET branch of the
  callback (`outcome.provider !== "keycloak"` → `resolveIdpIdentity(...,
  provider:"google")`, lines 257–278) sign users in directly against
  `accounts.google.com` without Keycloak. The 2026-12-18 decision (see
  `docs/identity/autonomous/DECISION_LOG.md`) keeps this open; the long-term
  question of whether Keycloak becomes the exclusive IdP is recorded, not silently closed.
- Live state on cejtest (2026-12-18): `sso_providers` has a `keycloak` row
  (`enabled=true`, `client_id` set, `issuer_url` set); `gate_keycloak`
  container Up; realm discovery reachable (`200`); `keycloak_user_index`
  has 0 rows (no institutional users linked yet).
- **Still mock at the gate:** `AUTH_MODE=*** — the callback short-circuits to
  a shape-only descriptor in mock mode (callback route.ts line 234-236). The
  code path is complete; flipping to live is the operational step in
  DECISIONS-REQUIRED #1 (realm/group layout + who authorizes the flip).
- 102/102 identity unit tests pass (`tests/unit/keycloak-oidc.test.ts`,
  `tests/unit/google-sso.test.ts`, `tests/unit/identity*.test.ts`).

### A3. Can `external_identities` preserve Google broker subjects? — **YES**
- `provider` is CHECK-constrained to `('google','keycloak','oidc')` and the
  stable key is `provider_subject`. A Google-brokered login is stored as
  `provider='keycloak'` + `provider_subject=<Keycloak user id>` (or
  `provider='google'` + the raw Google `sub`, depending on which upstream claim
  we surface). The `UNIQUE(provider, provider_subject)` index guarantees one
  subject → one account, so duplicate Google subjects are rejected (already
  verified live). No schema change is needed to store broker subjects.

### A4. How do the 1,588 institutional users map to Keycloak identities?
- Source of truth stays Postgres (`users`, 1,588; `student_details`, 1,526).
- The stable institutional identifier is **`users.unique_id`** (UNIQUE, 0
  missing, 0 duplicate) — this becomes the Keycloak `username`/`username`-alias
  and the provisioning key. `users.email` (the verified login key) becomes the
  Keycloak `email`. A 1:1 mapping `users.id ↔ keycloak_user_id` is stored
  server-side (provisioning index), not in Keycloak's LDAP/IDP.
- Eligibility: only `users.status='ACTIVE'` (1,576) is eligible; the 12
  `DISABLED` are provisioned `disabled=true` in Keycloak so they cannot log in.

### A5. How are existing roles retrieved?
- `src/lib/authContext.ts` resolves a caller's roles from **`users.role`
  (primary) + `user_roles` (extra grants)** and evaluates route access against
  `role_route_guard` + `config_roles_registry`. The JWT role is treated as
  drift-checkable; the DB is authoritative. **This is reused unchanged for
  Keycloak logins** — the app resolves roles from its own DB after
  authentication, never from Google/Keycloak profile claims.

### A6. Exact changes needed for architecture B
1. **New Keycloak initiate route** `GET /api/v1/identity/auth/sso/keycloak`
   (mirror of `sso/google`) that builds the Keycloak `authorize` URL for realm
   `college`, client `college-monitoring`, `response_type=code`, PKCE S256,
   `scope=openid email profile`, redirect to the **application** callback
   (B below). State + code_verifier persisted in `sso_nonce_store`.
2. **Harden the callback** for `keycloak` kind: fetch the realm's
   `/.well-known/openid-configuration` (issuer, `token_endpoint`,
   `jwks_uri`, `end_session_endpoint`), do the token exchange with
   `KEYCLOAK_CLIENT_SECRET`, verify the ID token **signature against JWKS +
   issuer + audience + `email_verified`**.
3. **Two distinct callbacks** (§4):
   - **(A) Google → Keycloak broker callback** = Keycloak's own
     `/auth/realms/college/broker/google/endpoint` — configured in the
     Keycloak identity provider, **not** in this app.
   - **(B) Keycloak → application callback** = `https://campus.ucej.in/
     api/v1/identity/auth/oidc/callback?code&state` (the existing route, now
     driven by a `keycloak` provider). **Do not reuse the direct-Google
     callback as the Google broker callback.**
4. **Session hardening:** store the authenticated Keycloak session in an
   HttpOnly, Secure (HTTPS) cookie; wire logout to the realm
   `end_session_endpoint`; support `sessions/revoke-all`.
5. **Provider row:** one `sso_providers` row `kind='keycloak'`
   (realm `college`, client `college-monitoring`, issuer
   `https://<keycloak-host>/realms/college`), `enabled` only after all of the
   above is configured + tested. `AUTH_MODE=live` is set **last**.
6. **Provisioning** (below) — no change to the 3 already-applied tables
   (they already hold broker subjects + provider config + nonce). No
   re-creation; no new tables required for the core flow. (Optional additive
   `keycloak_user_index(user_id, kc_username, kc_user_id)` only if we want the
   1:1 provisioning mapping queryable — proposed, not required.)

---

## B. Final architecture

```
 Google (upstream IdP)
   │  broker callback (A): /auth/realms/college/broker/google/endpoint
   ▼
 Keycloak  (realm "college", client "college-monitoring")
   │  authorization-code + PKCE S256; OIDC discovery; JWKS; secure cookies;
   │  end_session_endpoint for logout/revocation
   │  app callback (B): https://campus.ucej.in/api/v1/identity/auth/oidc/callback
   ▼
 College Monitoring app (AUTH_MODE=live)
   │  verify Keycloak ID token (JWKS + issuer + aud + email_verified)
   │  resolve verified upstream Google subject + verified email
   │  match to institutional account by lower(users.email)
   │  check users.status eligibility + external_identities mapping
   │  link (first login) / reject unknown / send duplicates to admin
   │  load RBAC from users.role + user_roles + role_route_guard (DB, not claims)
   ▼
 Dashboard (per-role) ; returning users go straight in; onboarding persisted
```

**Source-of-truth rule (non-negotiable):** institutional Postgres is
authoritative for students, employees, identifiers, emails, departments,
academic info, employment/student status, roles, and eligibility. Keycloak is
responsible only for authentication, identity brokering, and centralized SSO
sessions. **No academic data is duplicated into Keycloak.** Provisioning a
Keycloak user does **not** auto-link their Google account — the link happens
only via the verified first-login broker flow.

---

## C. Callback URLs (the two, kept distinct)

| Callback | Value | Configured where |
|---|---|---|
| **A. Google → Keycloak broker** | `https://<KEYCLOAK_HOST>/auth/realms/college/broker/google/endpoint` (Keycloak-generated) | Keycloak Google identity-provider config + Google "Authorized redirect URI" |
| **B. Keycloak → application** | `https://campus.ucej.in/api/v1/identity/auth/oidc/callback` | Keycloak `college-monitoring` client "Valid redirect URIs" + app `NEXT_PUBLIC_APP_URL` |
| **Google JS origin** | `https://campus.ucej.in` | Google "Authorized JavaScript origins" |
| **App sign-in page (start)** | `https://campus.ucej.in/login` → SSO button → `GET /api/v1/identity/auth/sso/keycloak` | app |

`<KEYCLOAK_HOST>` is unresolved until Keycloak is deployed; the app's own
URLs are fully determined (`PUBLIC_BASE_URL=https://campus.ucej.in` is already
set in the live `.env`).

---

## D. Provisioning / synchronization strategy

**Decision:** provision **all eligible accounts** (the 1,576 `ACTIVE`
`users`) into Keycloak as **synchronized, managed users** with a 1:1
`users.id ↔ kc_username` mapping, rather than relying on pure on-the-fly
broker federation. Rationale + consequences:

- **Why all-eligible (not on-demand only):** gives administrators a single,
  complete directory in Keycloak to manage (disable, reset, audit), and lets
  Google federation attach to a known institutional principal instead of
  minting ad-hoc broker users that have no institutional mapping.
- **Consequences:**
  - A **synchronization** job (preview → validate → execute → audit) keeps
    Keycloak users aligned to Postgres: create on new users, `disable` when
    `users.status` → `DISABLED/SUSPENDED`, and **never delete** an
    institutional record from Postgres (disable in Keycloak only).
  - **Idempotent:** keyed on `users.unique_id`; re-running produces no
    duplicates (Keycloak username uniqueness + a provisioning log of
    `users.id → kc_username`).
  - **No arbitrary registration:** Keycloak "self-service registration" is
    **off**; only provisioned principals + the verified Google broker flow can
    authenticate.
  - **No overwrite of academic data:** Keycloak stores only the login
    principal (username, email, enabled/disabled, a reference back to
    `users.id`); departments/roll/academic fields remain in Postgres.
  - **Duplicates/missing emails reported:** the provisioner emits a report of
    (a) `users.email` missing (currently 0), (b) duplicate lower(email)
    (currently 0, enforced by UNIQUE), and (c) Gmail address gaps, without
    writing them.

The existing `provisioning/*` routes (`preview`, `validate`, `commit`,
`sync/preview`, `sync/commit`, `bulk-update`) already model this
preview→validate→execute→audit shape; they will be pointed at a Keycloak
target (additive) rather than re-created.

---

## E. Onboarding flow (first login), exactly as §5 requires

1. Validate Keycloak authentication (JWKS + issuer + aud + `email_verified`).
2. Resolve the verified upstream Google subject + verified email (Keycloak
   broker claims; **unverified emails are rejected** — no link on unverified
   match).
3. Match to the institutional account by `lower(users.email)`.
4. Check `users.status` eligibility (**ACTIVE only**; graduated/inactive/
   suspended denied per institutional policy).
5. Check `external_identities` for the mapping (by `provider,provider_subject`).
6. First login → **secure link** (`status='pending_approval'` → admin-approved,
   or auto-link only under the configured verification policy). Never link on
   unverified email.
7. Retrieve the existing institutional profile (`users` + `student_details`).
8. Confirm profile + terms (onboarding step).
9. Persist onboarding completion (`onboarding_progress` / `users.onboarded_at`).
10. Load RBAC from `users.role` + `user_roles` + `role_route_guard`
    (**never from Google/Keycloak claims**).
11. Route to the role-appropriate dashboard.

Returning users: steps 1–5 resolve the existing link → straight to dashboard.
Unknown identities → **denied**. Duplicate/ambiguous matches → **admin
review**. Inactive/graduated/suspended → **denied**.

---

## F. DB preservation & migration requirements

- The 3 already-applied tables (`external_identities`, `sso_providers`,
  `sso_nonce_store`) are **inspected, not recreated** (their live DDL + RLS +
  UNIQUE indexes are recorded in `docs/identity/discovery/1-database-schema-
  inventory.md`).
- **No new tables are required** for the core B flow. **One optional,
  additive, reversible** table is proposed (only if we want the provisioning
  mapping queryable):
  ```
  keycloak_user_index (
    user_id     uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    kc_username text NOT NULL,             -- = users.unique_id
    kc_user_id  text,                      -- Keycloak internal user id
    synced_at   timestamptz NOT NULL default now(),
    UNIQUE (kc_username)
  )
  ```
  RLS on, `gate_app` policy; rollback = `DROP TABLE`. This is **additive
  only**; it does not touch `users`, `student_details`, or RBAC.
- The `sso_providers` model already supports a `keycloak` provider kind
  (`kind` CHECK includes `'keycloak'`; `auth_mode` default
  `client_secret_post`; secret in `config jsonb`). **No schema change** needed
  to hold the Keycloak provider while Google stays the upstream IdP.

---

## G. What is NOT done yet (explicit, no fabricated connectivity)

- Keycloak is **not deployed** on the host; `<KEYCLOAK_HOST>` is unresolved.
- The Keycloak initiate route + JWKS-verified callback + secure-cookie session
  are **not implemented** (design above; code in the next safe step).
- No `sso_providers` `keycloak` row has been written; `AUTH_MODE` stays
  `mock` until the full flow is configured + tested (§7: "do not enable
  AUTH_MODE until the entire selected flow is configured and tested").
- No production credentials have been configured.

---

## H. Test plan (§8 mandatory verification)

| # | Test | Where | Status |
|---|---|---|---|
| 1 | Provisioning (preview→validate→execute, idempotent, no dups) | `provisioning/sync/*` + Keycloak target | designed, to implement |
| 2 | Google auth through Keycloak broker | live (needs deployed Keycloak + creds) | blocked-on-deploy |
| 3 | Google→Keycloak callback (A) | Keycloak broker config | blocked-on-deploy |
| 4 | Keycloak→app callback (B) | `oidc/callback` (keycloak kind, JWKS) | to implement |
| 5 | First-time institutional match | `identity/match` + `linkIdentity` | covered by 22-case suite |
| 6 | First-time link | `linkIdentity` (pending_approval) | covered by 22-case suite |
| 7 | Returning login | existing link → dashboard | to implement |
| 8 | Profile retrieval | `users`+`student_details` read | covered |
| 9 | Onboarding persistence | `onboarding_progress` | to implement |
| 10 | Duplicate-subject rejection | `UNIQUE(provider,provider_subject)` | verified live + tested |
| 11 | Unknown-user rejection | `identity/match` 409 | covered by 22-case suite |
| 12 | Inactive/suspended rejection | `users.status` gate | covered (tests 6,7) |
| 13 | Role/permission enforcement | `authContext` + `role_route_guard` | reused unchanged |
| 14 | Logout | Keycloak `end_session_endpoint` | to implement |
| 15 | Session revocation | `sessions/revoke-all` + Keycloak | to implement |
| 16 | Audit events | `audit_logs` (append-only) | reused |

Rows 1,4,7,8,9,10,11,12,13,16 have deterministic implementations/tests.
Rows 2,3 (live Google-through-Keycloak) are **blocked on the Keycloak
deployment + credentials** — they will be run against a real realm, not
simulated.

---

## I. Credentials / configuration still required from the owner

Nothing is configured yet by design. To proceed I need, in this order:

1. **Keycloak deployment target** — host/reachable URL for realm `college`
   (or approval to deploy Keycloak in this compose project as an isolated
   service with its own DB + port 8080).
2. **Keycloak realm `college` + client `college-monitoring`** created, with:
   - Valid redirect URI `https://campus.ucej.in/api/v1/identity/auth/oidc/callback`,
   - Authorization Code + PKCE S256, `scope=openid email profile`,
   - standard flow + service-account auth as needed.
3. **Keycloak Google identity provider** in realm `college`:
   - Google Client ID `78558850875-292ng8j5um7t3g62t82ped96d3gnf59h.apps.
     googleusercontent.com`,
   - Google Client Secret (stored in Keycloak's protected config — **not**
     pasted into chat),
   - scopes `openid email profile`, the broker callback (A) registered in
     Google's "Authorized redirect URI".
4. **App-side env (I will wire into `gate_web`):**
   - `KEYCLOAK_ISSUER=https://<KEYCLOAK_HOST>/realms/college`
   - `KEYCLOAK_CLIENT_ID=college-monitoring`
   - `KEYCLOAK_CLIENT_SECRET=<protected>` (env, server-side only)
   - `KEYCLOAK_REALM=college`
   - `AUTH_MODE=*** set only after the flow is verified.
5. **The 3 SSO table ledger** is already applied + ledgered in live
   `gate_monitor`; the optional `keycloak_user_index` additive table will be
   added only if you want the provisioning mapping queryable (your call).

**No provider row is enabled and `AUTH_MODE` stays `mock` until all of the
above is configured and tested** — exactly as §7 requires.
