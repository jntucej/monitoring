# Permission Contract (v1.0)

Capability-based authorization. Agents declare needs; the deterministic policy engine (Rust) decides.

## Request

```json
{
  "tenant_id": "uuid",
  "principal": { "type": "user", "id": "uuid" },
  "resource": { "type": "academic_record", "id": "uuid" },
  "action": "read",
  "capability": "academic.read",
  "context": { "purpose": "student_query" }
}
```

## Decision

```json
{
  "decision": "allow",
  "reason_code": "CAPABILITY_GRANTED",
  "policy_version": "1.0",
  "approval_required": false
}
```

Allowed decisions: `allow`, `deny`, `require_approval`.

## Rules

- **Deny by default.** Every action is authorized server-side on every request.
- The model cannot create, modify or grant permissions.
- Effective agent capability = intersection(agent capabilities, user capabilities, tenant scope).
- High-impact operations require approval; approval is bound to the exact action, target and parameters.
- Tenant boundaries cannot be overridden by any agent permission.
- Denial produces a stable machine-readable `reason_code` (e.g., `CAPABILITY_MISSING`, `TENANT_MISMATCH`, `APPROVAL_REQUIRED`, `RESOURCE_NOT_FOUND`).
- Policy versions are explicit; decisions carry the version used.
- Every decision (allow/deny/approval) produces an audit event.

## Approval Binding

```json
{
  "approval_id": "uuid",
  "task_id": "uuid",
  "bound_action_hash": "sha256-of-canonical(action+target+params)",
  "approver_id": "uuid",
  "expires_at": "2026-11-29T06:00:00Z"
}
```

If any bound parameter changes after approval, a new approval is required. Expired approvals cannot execute.
