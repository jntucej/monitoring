# Canonical Security Chain (the coexistence contract)

The existing Next.js app enforces every authenticated API request through
`withApiChain` (src/lib/api-chain.ts) → `withAuthorization`
(src/middleware/authorization.ts) → `authContext` (src/lib/authContext.ts).

This document is the **frozen contract** the Rust core must reproduce so the
existing React UI can call the Rust backend behind Caddy with **no frontend
change** (migration compatibility rule 19).

## Order of operations (must be preserved exactly)

### Authenticated mode (`auth: "user"`, the default)
1. **JWT verify** — `verifyAccessToken` (src/lib/auth-token.ts). Strip
   `Bearer ` prefix; a raw or malformed token ⇒ 401.
2. **Device binding** — `checkDeviceBinding` (src/lib/device-binding.ts) using
   the `dh` claim (device hash). Mismatch ⇒ 401.
3. **Effective role** — `resolveEffectiveRole` (src/middleware/entityAuthorization.ts).
   Delegation can escalate a principal's role for specific entities.
4. **Role check** — `requiredRole` (single or list). Fail ⇒ 403.
5. **Permission check** — `requirePermission` (permission_state_machine table).
   Fail ⇒ 403.
6. **Resource-operation check** — `validateResourceOperation` for scoped routes.
   Fail ⇒ 403.
7. **Inactive check** — unless `allowInactive`, an inactive user ⇒ 403.
8. **Metrics + audit log** — `metricsMiddleware` + U6 log.
9. **Rate limit** — `withRateLimit` (Redis Lua, user-scoped bucket keyed by the
   verified `x-user-id`). Exceeded ⇒ 429.
10. **CSRF** — `assertCsrf` (header-only, for mutating & `csrf !== false`).
    Fail ⇒ 403.
11. **Body validation** — `validateBody` (single streamed read, Zod schema,
    maxBytes cap ⇒ 413). Fail ⇒ 400/413.
12. **Handler** — runs with `{ auth, body, requestId }`.
13. **Error normalization** — `handleApiError` (U3 canonical shape +
    `x-error-code` header).

### Public / pre-auth mode (`auth: "none"`)
1. **Rate limit** — IP/key-scoped bucket.
2. **CSRF** — only if `csrf === true`.
3. **Body validation** — if `bodySchema` present.
4. **Handler** — with `auth: null`.
5. **Error normalization**.

## Trusted-header signature (post-auth, pre-handler)
`signTrustedHeaders` (src/server/http/trusted-headers.ts) HMAC-signs the
trusted request headers so downstream handlers never re-trust a client-supplied
identity. The Rust core signs with the same key scheme; Caddy strips any
client-forged trusted headers (L3 hardening, CVE-2025-29927).

## Rust mirror
- Steps 4–7, 11 → `gate-rbac::policy::decide` + `gate-domain` rules.
- Steps 1–2 → `gate-infrastructure::auth` (U3).
- Steps 9–10 → `gate-infrastructure` Redis rate-limit + CSRF (U3/U4).
- Step 12–13 → `gate-interfaces::error` (ApiError → x-error-code).

## Invariant
The frontend NEVER enforces RBAC. It may pre-compute UI affordances, but every
authoritative decision is made here, server-side, in Rust.
