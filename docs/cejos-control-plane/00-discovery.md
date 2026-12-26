# CEJ OS Control Plane — Discovery Report (Phase 0)

## Mode
- `NEXT_PUBLIC_CEJOS_MODE` defaults to `mock`. Live mode requires build-time env.
- Rust/Axum autopilot service on 127.0.0.1:8401 was NOT reachable at discovery time (only Postgres on 5432 listening).
- Live adapter throws `CapabilityUnavailableError` for: workers, tools, evidence, event stream (SSE).

## Existing workspaces preserved (sysadmin-only, AuthGuard `["sysadmin","admin"]`)
- `/sysadmin/cejos/*`: universe, missions, mission detail, agents, workers, tools, memory, quality, infrastructure, approvals, settings, studio (overview/brainstorm/architecture/knowledge-graph/control-studio).
- Shell: AppShell + NavigationRail + WorkspaceHeader, theme persisted in localStorage.

## Adapter capability matrix
| Capability | mock | live | Backing endpoint |
|---|---|---|---|
| Universe | fixture-derived | real probes + agents + gate locations | /api/sysadmin/services, /api/agent/manifests, /api/sysadmin/autopilot/universityos |
| Missions list | in-memory | locally remembered ids → GET mission | /api/sysadmin/autopilot |
| Mission create | in-memory | POST create-mission | /api/sysadmin/autopilot |
| Mission transition | state machine | POST transition | /api/sysadmin/autopilot |
| Mission events | fixture | GET mission-events | /api/sysadmin/autopilot |
| Agents | fixture | /api/agent/manifests | /api/agent/manifests |
| Workers | fixture | **unavailable** | none |
| Tools | fixture | **unavailable** | none |
| Evidence | fixture | **unavailable** | none |
| Approvals | fixture | two-person pending | /api/sysadmin/approvals/two-person |
| Event stream (SSE) | in-memory emit | disconnected (honest) | none |

## Authorization
- All `/api/sysadmin/autopilot*` routes require role `sysadmin` (admin excluded from autopilot; layout allows admin for console shell).
- Campus assistant (`/api/campus/assistant`) exposes NO sysadmin capability; only role-scoped campus intents.
- No ordinary role can reach sysadmin agent management via the assistant.

## Dependency chain (User dashboard → assistant response)
User dashboard → Assistant API → auth/context resolution (withApiChain / withMutationGuard) → agent orchestration (CEJOS adapter) → mission/worker → tools/domain services → PostgreSQL → verification → assistant response.

## Missing / gaps
1. Rust autopilot runtime not running locally → live mode cannot be exercised end-to-end without starting it.
2. Workers, tools, evidence, SSE not exposed by backend → live adapter honestly reports unavailable.
3. Assistant is campus-scoped only; no CEJOS mission/agent control exposed to ordinary users (by design).

## Phase 4 — Live CEJOS mode verification (blocked)
- The Rust `autopilot-core` service (expected at 127.0.0.1:8401) is **not present in this repository** and **not running**.
- `rust/` crate here is the university gate infrastructure (`gate-*` crates), not the CEJ OS autopilot control plane. The autopilot service is an external dependency.
- Therefore live-mode (`NEXT_PUBLIC_CEJOS_MODE=live`) cannot be exercised end-to-end in this environment.
- Mock mode (`NEXT_PUBLIC_CEJOS_MODE=mock`, the default) is fully functional and is the verified surface.
- Live adapter remains honest: throws `CapabilityUnavailableError` for workers/tools/evidence/SSE; does not fabricate data; does not fall back to mock.
