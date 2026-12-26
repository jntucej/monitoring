# UniversityOS — Security Model

Version: 1.0 (frozen)

## Architecture Invariants

1. Tenant isolation applies at API, application, database and memory layers.
2. Authentication and authorization are separate responsibilities.
3. Models are untrusted decision-support components; they cannot authorize anything.
4. Retrieved documents and external content are untrusted input (prompt-injection surface).
5. Tool execution requires explicit capability authorization.
6. High-impact institutional operations require human approval.
7. Secrets never appear in prompts, logs, events or agent manifests.
8. Audit events identify actor, action, tenant, outcome and timestamp; they are append-only.
9. External model use is disabled by default.
10. Cross-tenant access is impossible through normal application interfaces (enforced by design and tested).
11. Institution data ownership remains with the institution.
12. Integration credentials are scoped, revocable and stored only in the secrets layer (never in code, prompts or logs).

## Authentication

- Trusted session-based identity; tenant is derived from the authenticated principal's active membership — never from request JSON.
- Users belong to a tenant via memberships (role + institution). Role examples: `principal`, `vice_principal`, `hod`, `faculty`, `student`, `exam_branch`, `admin`. Warden context reads as "Principal (warden)" in UI/audit.
- MFA/TOTP supported per existing institutional patterns.

## Authorization (RBAC + capability + ABAC)

- Capabilities (e.g., `academic.read`, `attendance.analyze`) are granted to roles; agents declare required capabilities but the policy engine makes the final decision: `allow | deny | require_approval`.
- An agent's effective authority = intersection of agent-granted capabilities and the invoking user's capabilities, always within the user's tenant.
- High-impact actions (sending official circulars, modifying records, financial operations, publishing results) require approval bound to the exact action, target and parameters; approvals expire.
- For JNTUHCEJ, the authoritative source for any academic rule is an approved institutional document or system — never an LLM-generated answer.

## Tenancy Isolation

- Every tenant-owned object carries `tenant_id`; every query filters by it; PostgreSQL Row-Level Security enforces boundaries independently of application filters.
- Memory retrieval is tenant-scoped; cross-tenant context assembly is a design-level impossibility, verified by tests.
- System-level objects use an explicit documented system scope, not a fake institution ID.

## Audit

- All consequential actions produce audit events (actor type/ID, action, resource, tenant, outcome, correlation ID, timestamp).
- Audit storage is append-only; deletion requires explicit authorization and is itself audited.

## Threat Surfaces Handled by Design

- Prompt injection in uploaded documents → retrieved content is data, not instructions; model outputs are validated, never executed as commands.
- Agent capability escalation → capability intersection + deny-by-default policy.
- Approval bypass/expiry → approval bound to exact payload; expired approvals cannot execute.
- Cross-tenant data leakage → tenant-scoped retrieval + RLS + isolation tests.
- Unrestricted shell execution by agents → never; agents call registered tools only.
