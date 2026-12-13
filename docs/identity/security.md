# IAM security notes

This document describes what the Identity module actually does today, what it deliberately does
not do, and what must change before it is exposed outside a development environment. It is written
to be read before anyone describes `/identity` as an authentication system.

---

## 1. Current posture in one paragraph

The module is a **management console over a deterministic in-memory dataset**. The identity
*dataset* is mock; the authorization around it is real. Every route except mock login and the OIDC
callback requires a valid Gate Monitor session, and each route then checks an IAM capability against
the caller's institutional role (`src/lib/identity/iam-policy.ts`, enforced by
`withIamAuth` in `src/lib/identity/authz.ts`). The identity *login* itself is still a mock:
`GET /auth/session` returns the session record for `usr-admin-001` and `POST /auth/login/mock`
identifies an account by email alone. So the module is safe to expose to its two administrative
roles, and still unsafe to describe as an authentication system. The security work that is real —
capability authorization, input validation, identity-link rules, masked session identifiers, no
client secret anywhere — is listed below.

## 2. Authentication

| Endpoint | Behaviour | Honest description |
|---|---|---|
| `GET /auth/session` | Returns `{ authenticated: true, mockMode: true, userId: "usr-admin-001", role: "admin" }` | A constant. It is not derived from a cookie, token, or header. |
| `POST /auth/login/mock` | Looks up an account by email, requires `status === "active"`, returns a `mockSession` label | **No password, no MFA, no session.** It only proves the email exists in the dataset. |
| `POST /auth/oidc/callback` | Returns "not implemented in mock mode" | No OIDC code exchange happens anywhere in this module. |
| `POST /auth/logout` | No-op | There is nothing to invalidate. |

The mock login route is closed in a production build unless the deployment explicitly declares
`AUTH_MODE=mock`:

```ts
if (process.env.NODE_ENV === "production" && process.env.AUTH_MODE !== "mock") {
  return forbidden("mock login is disabled in this environment");
}
```

That guard limits accidental exposure. It does **not** make the endpoint an authentication
mechanism.

The `mockSession` value returned to the browser is a label of the form
`mock-session-<userId>`. No route accepts it as a credential, so it grants nothing — but it is
guessable, and it should be replaced by an opaque, server-generated identifier (or removed) as soon
as a real session store exists.

## 3. Authorization (implemented)

The identity module is a **capability of the existing administrative roles**, not an organizational
role. No role was added: the permission table is keyed by the strings already registered in
`src/lib/roles.ts`, and every role not named in the table resolves to an empty grant list.

### 3.1 Enforcement point

`withIamAuth(permission, handler)` in `src/lib/identity/authz.ts` wraps every route handler:

1. resolves the caller with `requireAuthenticatedUser()` from the app's own auth context — bearer
   token or the HttpOnly `access_token` cookie;
2. returns `401 UNAUTHORIZED` when there is no valid session, `403 FORBIDDEN` when the session is
   inactive, and `403 FORBIDDEN` when the role lacks the named capability;
3. passes the resolved `{ userId, role }` to the handler, which forwards it to the services so audit
   events record the person who acted rather than `"system"`.

The client-side `AuthGuard` and the permission-filtered sidebar are **UX**: they decide what an
operator sees. They are not the boundary. A caller who skips the UI and hits the endpoint with
`curl` gets the same 401/403.

### 3.2 Permission matrix

Legend: **F** full, **R** read-only, **—** no access.

| Surface | Capability | Sysadmin | Admin | Everyone else |
|---|---|---|---|---|
| Overview / dashboard | `view_users` | F | F | — |
| User directory | `view_users` | F | F | — |
| Account lifecycle (create, edit, suspend, activate, link) | `manage_users` | F | F | — |
| Provisioning | `provision_users` | F | F | — |
| Imports & sync | `manage_imports` | F | F | — |
| Roles — read | `view_users` | F | F | — |
| Roles — create / edit | `manage_roles` | F | — | — |
| Permissions — edit grants | `manage_permissions` | F | — | — |
| Providers — read | `view_providers` | F | — | — |
| SSO / provider configuration | `manage_sso` | F | — | — |
| Provider diagnostics | `diagnostics` | F | — | — |
| Sessions — read | `view_sessions` | F | R | — |
| Sessions — revoke | `revoke_sessions` | F | — | — |
| Audit — read | `view_audit` | F | R | — |
| Audit — export | `export_audit` | F | — | — |
| IAM settings | `manage_settings` | F | — | — |

Admin's restriction is deliberate and narrow: it runs routine account administration and reads the
audit trail; it cannot author roles or permissions, touch identity providers, revoke sessions, export
the audit log, or change IAM settings. Admin can still *assign* an existing role to an account,
because that is an account operation (`manage_users`) rather than role authoring.

Principal, HOD, Faculty, Staff, Student, Operator, Supervisor, Guardian, Parent and every other
registered role keep exactly the access they had: none, for this module. The policy table asserts
this explicitly so a future role addition fails a test instead of silently inheriting access.

### 3.3 Permission identifiers — reused vs added

The module already shipped a permission catalogue in `mock-data.ts`. The policy reuses it and adds
only the capabilities the UI exposes that had no identifier:

- **Reused:** `view_users`, `manage_users`, `provision_users`, `view_providers`, `manage_sso`,
  `diagnostics`, `view_audit`, `export_audit`, `view_sessions`, `revoke_sessions`.
- **Added:** `manage_imports`, `manage_roles`, `manage_permissions`, `manage_settings`.

No identifier was renamed and none conflicts with an existing one.

### 3.4 Protected endpoints

All 51 route files under `src/app/api/v1/identity/` are wrapped. The mapping lives in one table
(`scripts/wrap-identity-routes.mjs` records the original codemod; the grants themselves are declared
per route in each `route.ts`):

| Route group | Methods | Capability |
|---|---|---|
| `dashboard/{summary,activity,security}` | GET | `view_users` |
| `users`, `users/[id]`, `users/[id]/identities*`, `users/[id]/roles*` | GET | `view_users` |
| `users`, `users/[id]`, `users/[id]/{activate,deactivate,suspend}`, `users/[id]/identities*`, `users/[id]/roles*` | POST/PATCH/DELETE | `manage_users` |
| `provisioning/{imports,sync,bulk-update}/**` (previews, validates, commits) | GET/POST | `view_users` (history) / `manage_imports` (commit, validate) |
| `roles`, `roles/[id]`, `roles/[id]/users` | GET | `view_users` |
| `roles`, `roles/[id]` | POST/PATCH | `manage_roles` |
| `roles/[id]/permissions` | POST/PUT/DELETE | `manage_permissions` |
| `permissions` | GET | `view_users` |
| `providers`, `providers/[id]` | GET | `view_providers` |
| `providers/[id]`, `providers/[id]/{enable,disable}` | PATCH/POST | `manage_sso` |
| `providers/[id]/{validate,test-connection}` | POST | `diagnostics` |
| `auth/providers` | GET | `view_providers` |
| `auth/identity/match` | POST | `manage_sso` |
| `auth/config` | GET | `manage_settings` |
| `sessions`, `users/[id]/sessions` | GET | `view_sessions` |
| `sessions/[id]`, `sessions/revoke-all`, `users/[id]/sessions/revoke` | POST | `revoke_sessions` |
| `audit/events`, `audit/events/[id]` | GET | `view_audit` |
| `audit/export` | GET | `export_audit` |
| `settings` | GET | `manage_settings` |
| `auth/session`, `auth/logout` | GET/POST | authenticated only (no IAM capability) |

**Intentionally unauthenticated:** `POST auth/login/mock` and `GET auth/oidc/callback`. The first is
the way into the mock console and is closed in production unless `AUTH_MODE=mock`; the second has no
exchange to perform in mock mode. Everything else requires a session.

### 3.5 What is still not enforced

- **Self-service.** There is no endpoint where a user reads their own IAM record or revokes their
  own session, so no ownership comparison exists yet. When one is added it must compare the session
  user id, never a client-supplied id.
- **Per-department scoping.** Capabilities are role-wide, not scoped to a department or campus. A
  campus-scoped admin would need a data-level filter, which the mock repositories do not model.
- **The identity session itself** is still a constant (§2). Authorization trusts the Gate Monitor
  session, not the mock identity session.

## 4. Secrets

- No client secret, API key, token, or password is committed in this module.
- `IdentityProvider` has no `clientSecret` field. The migration proposal stores
  `client_secret_env` — the **name** of an environment variable — so the secret lives with the
  platform secret store and never in the database.
- Nothing sensitive is read from a `NEXT_PUBLIC_*` variable. Anything prefixed that way is public by
  definition and must never hold a secret.
- The mock dataset contains no real credentials. Seeded emails use the institutional domain shape
  and are synthetic.

## 5. Token handling rules for the real implementation

These are requirements for the Keycloak / Google flow, not descriptions of current behaviour:

- **PKCE with S256 is mandatory.** `plain` is not acceptable for a public client.
- **`state` and `nonce`** are generated per attempt, stored server-side, single-use, and verified on
  return.
- **Redirect URI is compared exactly** against an allowlist. No prefix matching, no wildcards.
- **Tokens live in HttpOnly, Secure, SameSite=Lax cookies** set by the server. Never in
  `localStorage`, `sessionStorage`, IndexedDB, or a URL.
- **ID tokens are validated** on `iss`, `aud`, `exp`, `iat`, `nonce`, and `email_verified`, using the
  provider's published JWKS. A token is never decoded and trusted without verification.
- **Access tokens are never returned to the browser** by these APIs.
- Refresh rotation invalidates the previous refresh token; reuse is treated as compromise and
  revokes the session family.

## 6. Identity linking (implemented)

Linking an external subject to an institutional account is the highest-risk operation in the module,
because it is how an outside identity acquires access to an internal one. Two rules are enforced
server-side in `userService.linkIdentity`:

1. **Verified email must match the account email.** The submitted `verifiedEmail` is compared
   case-insensitively to the target account's institutional email. A mismatch is rejected with a
   field-level validation error and emits `identity.external_identity.link_rejected` with
   `reason: verified_email_mismatch`.
2. **A subject belongs to one account per provider.** If `(provider, externalSubject)` is already
   linked to a different account, the request fails with HTTP 409 and emits `link_rejected` with
   `reason: subject_already_linked`.

Both outcomes are also written to the audit log. Unlinking is permitted and audited, and a linked
identity can never silently transfer to another account — the uniqueness check runs on every link.

Email is treated as an unverified attribute everywhere else too: no account is created, activated,
or matched from an unverified email claim.

## 7. Input validation

- Every mutating route parses its body with a Zod schema from
  `src/lib/identity/schemas.ts`; failures return `VALIDATION_ERROR` with the issue list.
- Strings are length-bounded (`name` ≤ 80, `description` ≤ 240, `externalSubject` ≤ 256, email ≤ 254).
- Provider is a closed enum (`google | keycloak | oidc`); `roleKey` must match `^[a-z0-9_-]+$`.
- CSV import rows are validated server-side per row — missing id, malformed email, or missing name is
  rejected and counted, not silently accepted. Import commit reports created / rejected counts.
- Error responses carry a code, a human message, and field details. They do not include stack traces,
  SQL, file paths, or environment values.

## 8. Data exposure

- Session identifiers are stored and displayed masked (`••••0004`). The raw session token does not
  exist in the mock dataset, and the proposed schema stores only `session_token_hash`.
- Audit payloads contain ids, field names, and counts. They must not be extended with tokens, PINs,
  password material, or full request bodies.
- The users API returns the fields the UI renders. It does not return anything from the external
  identity table beyond provider, subject, verified email, and link status.

## 9. Transport and CSRF

- Mutating endpoints use `POST` / `PATCH` / `DELETE` with `Content-Type: application/json`. JSON
  bodies force a CORS preflight cross-origin, which blocks simple form-based cross-site writes.
- **State-changing identity routes are CSRF-gated.** `withIamMutation`
  (`src/lib/identity/authz.ts`) runs, after authN + the IAM capability check, `assertCsrf(req)`
  on `POST`/`PUT`/`PATCH`/`DELETE` (GET is exempt). It uses the same header-based origin check as
  the rest of the app (`src/lib/csrf.ts`): a `Sec-Fetch-Site` of `cross-site`/`other` is rejected,
  and `Origin`/`Host` must match (or be on `ALLOWED_ORIGIN(S)`). So a cross-site forger who does
  hold a valid session cookie **and** the IAM grant still gets a 403. Read-only routes and the
  path-exempt `auth/logout` stay on plain `withIamAuth` (no CSRF step).
- **When real Keycloak/OIDC cookie sessions arrive**, keep `SameSite=Lax` or `Strict` on the
  session cookie and retain this origin check. For anything that must support cross-site
  embedding, add an explicit CSRF token on top — do not rely on `SameSite` alone for destructive
  actions.

## 10. Rate limiting, lockout, abuse

There is none. The mock login endpoint should be treated as unauthenticated and unthrottled. A real
implementation needs, at minimum:

- per-IP and per-account throttling on login and on identity match,
- progressive lockout with the same response shape for unknown account and wrong credential
  (no account enumeration),
- a limit on identity-link attempts per account per hour,
- audit-driven alerting on repeated `authentication.failed` and `link_rejected` events.

## 11. Accepted limitations (do not hide these)

| Limitation | Consequence | Owner action before real deployment |
|---|---|---|
| Mock identity login (§2) | The module's own login proves nothing about the caller | Keep it behind the Gate Monitor session (done) and replace with OIDC before real use |
| Audit actor is the Gate Monitor user id | Audit attributes actions to an app user, not to a federated subject | Map to the federated subject when OIDC lands |
| Email-only mock login | Anyone who knows an email can "log in" | Replace with the OIDC flow; keep the route dev-only |
| In-memory state | Data resets on restart; per-process only | Implement `PostgresIdentityRepos` |
| No live event transport | Other browsers do not see changes | Add SSE or a broadcast channel |
| Fixed session response | `/auth/session` is a constant | Derive from a real session store |
| No rate limiting | Login and link endpoints can be hammered | Add the throttles in §10 |

## 12. Reporting

Security issues in this module should be treated as **high severity by default**, because the
module sits in front of institutional account data. Fix and rotate first, then document. If a real
secret is ever found in the tree, rotate it before removing it from history — removing the commit
does not un-leak the value.
