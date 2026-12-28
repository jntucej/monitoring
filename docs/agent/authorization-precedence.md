# CEJOS — Authorization Precedence (Phase F deliverable #6)

**Date:** 2026-12-28 · **Implementation:** `src/lib/agent/policy-engine.ts
:: evaluatePolicy`. Deterministic, auditable, fails closed.

## The complete precedence algorithm

The decision for `(capability, user, activeRole, scope)` is computed in this
exact order. The **first level that denies is final**; a higher-level denial
is never overridden by a lower-level grant.

```
L1  Global agent control            agentEnabled=false        → AGENT_DISABLED
L2  Institution / domain control    denyAll OR !domainEnabled → INSTITUTION_DENY / DOMAIN_DISABLED
L3  Capability governance lifecycle state != enabled          → NOT_ENABLED
                                    (unknown capability        → UNKNOWN_CAPABILITY, fail closed)
L4  Account status                  accountActive=false       → ACCOUNT_INACTIVE
L5  Access basis                    roleGranted
                                     OR a VALID individual exception
                                        (per-capability + authorizedBy
                                         non-empty + until>now)
                                     neither → ROLE_NOT_GRANTED
L6  Individual explicit denial      restriction matches user+cap → INDIVIDUAL_DENIED
                                        (overrides the L5 basis, even a valid exception)
L8  Resource scope                  scopePermitted(scope, cap.scope)=false → SCOPE_DENIED
                                       (ALWAYS independent — validated last, never skipped)
      ALLOW
```

Each denial returns its reason + a full audit trail of the levels evaluated,
so an administrator can see *why* access was denied and at which level.

## Hard rules (spec §4 precedence)

1. Global / institution denial overrides every lower grant.
2. Unapproved / disabled / rejected / deprecated capabilities are denied
   (L3).
3. Disabled user accounts are denied (L4).
4. An explicit individual denial overrides ordinary role grants (L6).
5. An individual exception grants access **only when every higher level
   (L1-L4 + L6) permits it** and the exception is authorized + unexpired.
6. **Resource scope is always validated independently** (L8), regardless of
   whether the basis was a role grant or an exception.
7. Missing / conflicting / unavailable policy information **fails closed**
   — the engine never defaults to allow.

## What can override what (matrix)

| | can be overridden by a valid exception? |
|---|---|
| L1 global off | **No** |
| L2 institution/domain off | **No** |
| L3 capability not enabled | **No** |
| L4 account inactive | **No** |
| L5 role not granted | **Yes** (the exception is the basis) |
| L6 individual restriction | **No** (restriction always wins) |
| L8 resource scope | **No** (scope is always independent) |

An exception therefore widens access **only** in the one safe dimension:
"giving one user one extra capability the role default does not grant" — and
only within that user's trusted resource scope.

## Role isolation (never merged)

`resolveActiveRole(roles, activeRole)`:
- an explicit `activeRole` the user actually holds → that role,
- no activeRole and exactly one role → that role,
- otherwise (multi-role with no active pick, or an activeRole not held) →
  **null** (fail closed; no merged manifest).

A Faculty+HOD user operating under Faculty gets **only** Faculty grants; the
HOD grants are not silently added.

## Tests

`tests/unit/phase-f-governance.test.ts` sets B (role policy) and C
(individual access) exercise every branch: hard-constraint override of
exceptions, restriction-over-exception, expired/unapproved exception denial,
active-role isolation, and conflict fail-closed.

**Reproduce:** `env -u DATABASE_URL npx vitest run tests/unit/phase-f-governance.test.ts`