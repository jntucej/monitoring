# Gate Monitor — Current Task

UNIT: U1 — COMPLETE
EVIDENCE: 15 tests (unit+integration); live TCP smoke of /api/health + /metrics + 404.
  build/clippy/fmt clean; git diff = additive rust/ only.

## Next safe unit
U2 — RBAC policy engine backed by real role_registry/permission_state_machine
  via a Postgres SQLx PermissionSource; security test suite: privilege
  escalation, horizontal authorization bypass, expired session, invalid
  token, unauthorized event subscription, malformed/duplicate/replay device
  events (rule 16).
