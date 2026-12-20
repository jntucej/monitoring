# 13 — CEJ OS Integration

CEJ OS = the **human-facing control and oversight surface**. It is **not** another source of
institutional truth. Current status: `/sysadmin` "Sentinel dashboard (mock data)" — so parts are
**MOCK ONLY** today. Goal: bind it to real state, no fake live indicators.

## Data CEJ OS must show (all from live sources, each labeled by origin)
- **Registered institutional services** ← UniversityOS service registry (config-as-data).
- **Service health** ← unified `GET /api/v1/ecosystem/health` (read-only poller; not fabricated).
- **Resource utilization** ← `mon_*` (Grafana/Prometheus) scrape, read-only.
- **Agent status** ← `/api/v1/agents` (5 agents, capabilities, state).
- **Mission state** ← AUTOPILOT `/api/v1/tasks` (state, recovery, approval-pending).
- **Pending approvals** ← `/api/v1/approvals` (bound action, target, `expires_at`).
- **Integration errors** ← event bus DLQ + error codes + correlator output.
- **Event delivery health** ← outbox lag, DLQ depth, consumer dedupe counters.
- **Audit history** ← central `audit.record` store.

## Rules
- No fake "live" indicators: a panel is live only when it reads a real endpoint or scrape;
  otherwise it is labeled MOCK/STATIC explicitly.
- No sensitive records shown without authorization: role-gated views, tenant-scoped, server-side
  re-authorization.
- CEJ OS reads/writes **only** the approval and operator-command surfaces; it never mutates domain
  data directly (no write to `gate_monitor`).
- Operator commands route through UniversityOS/AUTOPILOT policy + approval, then execute — audit
  recorded end-to-end.

## Stages
- Stage 6: replace mock `/sysadmin` panels with real health/agent/mission/approval bindings.
- Keep the surface as oversight: it observes and approves, UniversityOS/AUTOPILOT execute.
