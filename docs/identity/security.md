# IAM security notes

This document describes what the Identity module actually does today, what it deliberately does
not do, and what must change before it is exposed outside a development environment. It is written
to be read before anyone describes `/identity` as an authentication system.

---

## 1. Current posture in one paragraph

The module is a **management console over a deterministic in-memory dataset**. There is no real
login. `GET /api/v1/identity/auth/session` returns a fixed admin identity (`usr-admin-001`),
`POST /api/v1/identity/auth/login/mock` identifies an account by email address alone, and no
identity route checks who is calling it. Every screen is therefore a UI shell that is safe to demo
locally and unsafe to expose on a network. The security work that *is* real — input validation,
identity-link rules, masked session identifiers, no client secret anywhere — is listed below.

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

## 3. Authorization — the blocking gap

**No identity route performs an authentication or authorization check.** All 51 handlers under
`src/app/api/v1/identity/` are reachable by anyone who can reach the server. Services also hardcode
the actor (`"system"`) rather than deriving it from a session.

Before this module is deployed anywhere real, each route needs:

1. A session resolution step (HttpOnly cookie → server-side session record).
2. A capability check against the caller's role — the same role vocabulary the module already
   uses (`src/lib/roles.ts`), not a second one.
3. The authenticated `actorId` passed into `services`, so audit events record a person instead of
   `"system"`.

Suggested capability split, matching the existing institutional hierarchy: directory read for
`staff`+, user lifecycle and role assignment for `admin`, provider and SSO configuration for
`sysadmin`, session revocation for `supervisor`+ and self, audit read for `admin`, audit export for
`admin`. Self-service endpoints (a user reading their own profile and revoking their own session)
must compare against the session's user id, never a client-supplied id.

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
- With mock auth there is no cookie, so there is no CSRF surface today. **When cookie sessions
  arrive**, state-changing requests need `SameSite=Lax` or `Strict` plus an explicit origin check,
  and a CSRF token for anything that must support cross-site embedding. Do not rely on `SameSite`
  alone for destructive actions.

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
| No route authorization | Any caller can read and mutate the directory | Add session resolution + capability checks |
| Actor is always `"system"` | Audit cannot attribute actions to a person | Thread the authenticated actor through services |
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
