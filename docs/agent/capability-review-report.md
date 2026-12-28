# CEJOS — Capability Review Report (Phase F deliverable #5)

**Date:** 2026-12-28 · **Method:** offline classification of all 216 capability
identities from the authoritative permission engine + tool semantics. **No
capability is enabled by default.** This report tells an administrator exactly
what is safe to approve and what must stay disabled/gated.

## Source of truth

- **216** `AgentToolIdentity` entries, all present in `ToolAuthorizations`,
  no duplicates (verified: `tests/unit/permission-engine-fail-closed.test.ts`).
- Risk/scope/recommendation derived by `buildCapabilityRecord`
  (`src/lib/agent/capability-registry.ts`). Every capability starts in
  lifecycle state **`review_required`**.

## Classification distribution

| Dimension | Count |
|---|---|
| **Risk** read | 182 |
| Risk write (prepare_*/draft_action) | 28 |
| Risk sensitive_read | 6 |
| **Scope** own | 19 |
| Scope assigned | 190 |
| Scope institution | 3 |
| Scope system | 4 |
| **Recommendation safe_to_approve** | **179** |
| Recommendation needs_explicit_approval | 9 |
| Recommendation keep_gated | 28 |

## What is SAFE to approve (179)

Low-risk, self/assigned/institution-scoped reads (`get_*` except the 6
sensitive). Examples: `get_faculty_attendance`, `get_student_context`,
`get_hod_dashboard`, `get_staff_announcements`. These:

- are read-only (no writes, no data mutation),
- resolve their resource scope server-side from the active user's
  authoritative assignments (the tools already re-validate against
  `resolveFacultyAssignmentContext` / HOD department scope),
- are granted to a specific role by the permission engine,
- are not sensitive (no audit/credentials/security/token/ueba/compliance
  content).

Approving these = `review_required → approved → enabled`. Once enabled, they
are the first capabilities the gateway (in enforced mode) will actually
execute and the discovery layer will expose when relevant.

## What must stay gated (28 — write/proposal)

All `prepare_*` + `draft_action`. These are **proposals**, not direct writes:
they must continue to flow through the existing `draft_action` approval
workflow (emit draft → human approval → execute). They are
`approvalRequired: true`. Enabling the capability only makes it
*discoverable*; execution still requires approval + revalidation. Never
enable these in a way that bypasses the approval gate.

## What needs explicit approval (9 — sensitive)

`needs_explicit_approval`: `risk=sensitive_read` (6: audit, compliance,
security, retention, credentials/tokens, ueba) plus the 3 `system`-scoped
reads that reach across the institution. These require:

- a named business owner (not just `agent-governance`),
- step-up authorization (`stepUpRequired: true`),
- explicit approval + audit events,
- and should remain **disabled** unless an administrator documents why a
  specific role needs them.

**Default posture: keep these disabled.** They are the highest-leakage,
highest-risk capabilities and the least likely to be needed by a small routing
model.

## What must remain disabled

Anything `system`-scoped or `sensitive_read` stays disabled by default. The
4 `system`-scoped capabilities (`get_sysadmin_*` / audit surface) are not for
a general assistant; they belong to a sysadmin-only, step-up-gated surface.

## Governance controls (not in this file, see sibling docs)

- **Lifecycle:** candidate → review_required → approved → enabled / disabled /
  rejected / deprecated. Transitions are validated
  (`assertValidTransition`). `approved` ≠ `enabled`.
- **Precedence:** global > institution/domain > lifecycle > account >
  (role-grant OR bounded-exception) > individual-denial > resource-scope.
  Missing/conflicting policy fails closed.
- **Role isolation:** active-role-only; multiple roles never merge; a
  student can never see another role's tools.
- **Individual access:** audited restrictions + bounded exceptions, from
  authoritative server data; a failed resolution fails closed.

## Reproduce

```bash
# per-role grant counts (authoritative, real canInvokeAgentTool):
env -u DATABASE_URL npx vitest run tests/unit/role-manifest-authority.test.ts
# recommendation distribution (this report's numbers):
node scripts/regen-tool-identities.mjs   # keep tool-identities.ts in sync
```

Per-role authoritative counts: student=22, faculty=50, hod=65, staff=24,
principal=78, vp=78, admin=193, sysadmin=197, operator=27, dean=68.