# Security Architecture

## Authentication
- JWT tokens (httpOnly cookies) — NOT localStorage
- Session middleware validates on each request
- Token refresh endpoint

## Authorization
- Role-based: `withAuthorization(handler, {})` checks `ctx.auth.role` against allowed list
- 19 roles from `rbac_roles` table
- Capabilities from `src/config/roles/*.ts` `capabilities[]`

## Data Protection
- RLS enabled on all tables (deny-by-default)
- No hardcoded secrets — all in env vars
- Parameterized queries only (no SQL concatenation)
- Input validation via Zod schemas

## Audit
- `audit_trail` table: tenantId, actorId, actorRole, actionKey, isNotedAudit, reason, payloadSnapshot
- Every mutation via `withOutboxTransaction` includes audit entry
- `isNotedAudit: true` for quorum-gated actions (muster start/close, anomaly action)

## Secrets
- `.env` not committed
- `.env.example` provides template
- Production secrets in hosting platform (Vercel/Railway)

## Rate Limiting
- Middleware-based on API routes
- Stricter limits on expensive ops (search, muster)
