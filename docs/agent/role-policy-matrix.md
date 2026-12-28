# CEJOS — Role-Policy Matrix (Phase F deliverable #2)

**Date:** 2026-12-28 · **Authority:** `model-runtime/permission-engine.ts`
(`canInvokeAgentTool`) is the single source of truth for role grants.
Governance layers lifecycle + individual policy on top; it does not replace
the engine.

## Authoritative role list

The real registry (`src/lib/roles.ts` `ROLES`) has **42 roles**. The
capability matrix below reports the 10 the directive calls out; the engine
supports all 42 and the matrix regenerates for any role.

| Role | Granted identities | Governance recommendation |
|---|---|---|
| student | 22 | self-scoped reads; keep writes gated |
| faculty | 50 | assigned-class reads; keep writes gated |
| hod | 65 | department-scoped; keep sensitive reads disabled |
| staff | 24 | assigned reads; keep writes gated |
| principal | 78 | approval-heavy; keep step-up intact |
| vice_principal | 78 | approval-heavy; keep step-up intact |
| admin | 193 | broad; keep system/sensitive disabled by default |
| sysadmin | 197 | broad; keep system/sensitive gated + step-up |
| operator | 27 | narrow; safe_to_approve reads only |
| dean | 68 | department/academic; keep sensitive disabled |

Counts are `canInvokeAgentTool` grants over the 216 identities
(`tests/unit/role-manifest-authority.test.ts` regenerates them).

## Per-role governance stance

**Role grants (Level 4)** come from the engine. Governance adds, per role:

1. **Which capabilities may be enabled** (Level 3). Default: none. An admin
   enables specific capabilities after review; the recommendation in
   `capability-review-report.md` is the starting checklist.
2. **Domain availability** (Level 2, institution). An institution can turn a
   whole domain off; that override beats any role grant.
3. **Individual overrides** (Level 5). Per-user restrictions + bounded
   exceptions — see `individual-access-policy.md`.

## Explicit denials

Where a role must be explicitly denied a capability (not just ungranted),
the `CapabilityRecord.deniedRoles` field records it. Denials are asserted by
`tests/unit/agent-security-invariants.test.ts` (student never sees
admin/sysadmin/prepare tools; faculty never sees HOD-only tools; role packs
never merge).

## Active-role isolation (hard rule)

- `resolveActiveRole` returns **one** role, or null (fail closed). It never
  merges a multi-role user's grants.
- A Faculty+HOD user operating as **Faculty** gets only Faculty grants;
  switching to **HOD** invalidates the prior manifest and rebuilds.
- The model is never asked to "pick a role"; the server resolves it.

**Reproduce:** `env -u DATABASE_URL npx vitest run
tests/unit/role-manifest-authority.test.ts tests/unit/role-tool-gating.test.ts`