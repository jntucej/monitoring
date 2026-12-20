# 07 — Database Ownership

Principle (frozen ADR-004): institutions own their records. UniversityOS Postgres is authoritative
for **its own** domain objects only. **No second authoritative student/attendance DB.**

## Authority matrix
| Data domain | Authoritative owner | UniversityOS role | Isolation |
|---|---|---|---|
| Students / academic records | Gate Monitor `gate_monitor` | read-only consumer | Separate DB; RO role |
| Attendance / eligibility | Gate Monitor `gate_monitor` | read-only consumer; policy derives status | No writes unless approved workflow + institutional auth |
| Gate / occupancy / visitor / passes | Gate Monitor `gate_monitor` | read-only events (`access.event`) | **No write, no migration, no restart** |
| Security incidents | **Sentinel (to be built)** | policy eval + AUTOPILOT + approval | New DB scope `sentinel` (scoped role) |
| Institutional policies | Approved institutional docs/systems | deterministic, not LLM | Tenant-scoped, versioned |
| Agent execution / tasks | UniversityOS / AUTOPILOT | owner | `autopilot_runtime` |
| Mission state / approvals | UniversityOS / AUTOPILOT | owner | `autopilot_runtime` + `universityos` |
| Audit events | each service + central store | central read | `audit.record` event, per-DB + aggregate |
| Memory records (UniversityOS-managed) | UniversityOS Rust memory | owner | `universityos` DB |

## Postgres layout (shared instance, separate databases)
- `gate_monitor` — Gate Monitor/Campus OS (untouched). Role `gate_app` (RLS).
- `autopilot_runtime` — AUTOPILOT. Role `autopilot_runtime_app`.
- `universityos` — control plane (tasks, memory, approvals, agent registry). New scoped role.
- (planned) `sentinel` — when Sentinel is built. Scoped role.
- Keycloak uses its own `postgres:16` instance (independent).

## Isolation controls
- Separate databases + **separate least-privilege roles**; no cross-DB writes by application code.
- Connection limits per role; tenant isolation by `tenant_id` scoping within UniversityOS DB.
- Explicit migration ownership: Gate Monitor migrations owned by its team/`migrate` job; UniversityOS
  migrations owned by control plane. No shared migration runner across DBs.
- Backup/restore per DB (existing Gate backup procedure + new UniversityOS DB).
- Cross-system exchange = API + versioned events (outbox), never direct table access.

Migration plan (Stage 1+): create `universityos` DB + role on shared instance; add read-only role
pointing at `gate_monitor` for the connector; add outbox/DLQ tables in `universityos`; NO changes to
`gate_monitor`. Do not execute during discovery.
