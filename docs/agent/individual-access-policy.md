# CEJOS — Individual Access Policy (Phase F deliverable #3)

**Date:** 2026-12-28 · **Scope:** per-user restrictions and bounded
exceptions on top of role grants. Built on authoritative server data; the
model and the request body never supply identity or scope.

## Two override kinds

### Restrictions (narrow access)

An administrator suspends or explicitly restricts a user's agent access.
`IndividualRestriction { userId, capabilityId?, reason, authorizedBy, at }`.
- `capabilityId` null = restrict all capabilities.
- Takes effect **immediately at execution** — no stale manifest trusted.
- Stored in `public.agent_individual_restrictions`
  (migration `20290102000000`, authored not executed).

### Exceptions (widen access, bounded)

A limited, additional capability granted to ONE user for ONE capability for
a bounded period. `IndividualException { userId, capabilityId, until,
authorizedBy, reason }`.
- **Bounded:** per-capability, requires a non-empty `authorizedBy`, and must
  be unexpired (`until > now`). An expired or unapproved exception grants
  nothing.
- **Can add a capability the role lacks** (that is its purpose), but it
  cannot override Levels 1-4 (global / institution-domain / lifecycle /
  account) and it is always overridden by an individual **restriction**.
- **No unrestricted user-level grant exists** — this is the only widening
  mechanism and it is deliberately narrow and auditable.

## Resolution (fail closed)

`resolveIndividualPolicy(userId, source)` (in `individual-policy.ts`) reads
both kinds from the authoritative source. **Any resolution error returns an
empty policy + `failed: true`** so the decision engine fails closed — a
failure can only remove overrides, never add them.

Where it is used:
- **Discovery** (`computeEligibleTools`): a restriction removes the tool from
  the exposure set; a valid exception adds it.
- **Execution** (gateway + `evaluatePolicy` Level 5-6): re-checked per call,
  so a revocation between discovery and execution is denied.

## Precedence (from `authorization-precedence.md`)

```
individual restriction  >  (role grant OR valid exception)  >  scope
```
A restriction wins over both the role grant and a valid exception. Scope is
always validated independently at the very end.

## Admin control

`POST /api/sysadmin/agent-governance` actions `restrict` and `exception`
create these records; identity = verified auth context (never the body).
Until the store migration is applied, these actions return
`503 GOVERNANCE_STORE_UNAVAILABLE` (safe: no override exists, so access is
just the role grant).

**Reproduce:** `env -u DATABASE_URL npx vitest run
tests/unit/phase-f-governance.test.ts` (test set C).