# Mock-to-Real Migration — Phase 2 Map

## Classification legend
- A = production UI showing fabricated data (must rewire or remove)
- B = demo/seed/dev-only (flagged, keep)
- C = static taxonomy/config (keep)
- D = test fixtures (keep)
- E = dead/unused generators (delete)

## A-class items (ranked by user visibility, highest first)

### A1 — MockDataGenerator live feed (DONE this session)
- Source: `src/lib/mockData.ts` (deleted)
- Was consumed by: `src/lib/websocket.ts` (`GateMonitorWS.startMockMode`) → `src/context/GlassContext.tsx` gate cards + `LiveActivityFeed`
- Reachability: only via `NEXT_PUBLIC_WS_MOCK=true` or `NEXT_PUBLIC_ALLOW_MOCK_WS=true` (prod guard already blocked by default)
- Fix: moved payload types to `src/lib/gate-realtime-types.ts`; `startMockMode` now emits no fabricated data (stays disconnected, honest empty state). Real source: `/api/gate/stream` SSE (already wired in websocket.ts fallback).
- Status: ✅ DONE (commit pending)

### A2 — Admin analytics synthetic fallbacks (gated, honest)
- Files: `src/lib/{traffic,occupancy,sustainability,webhooks}-analytics.ts` (sample*Dataset), `src/components/admin/{Traffic,Occupancy,Sustainability,Webhooks}Analytics.tsx`
- Endpoints: `/api/admin/analytics/{traffic,occupancy,sustainability,users}` return 501 in prod unless `ALLOW_DEMO_ANALYTICS=true`; `/api/analytics/traffic` same.
- Status: already gated honestly (501 in prod). Remaining work: real data source for traffic/occupancy (movement_logs aggregates) — endpoint exists (`/api/admin/analytics/traffic`), needs rewiring to DB instead of sample. Webhooks/sustainability have no real data source → gap.

### A3 — Sysadmin control plane hardcoded KPIs
- Files: `src/components/sysadmin/agent-command-center/*`, `src/components/sysadmin/mission/MissionControl.tsx`, `src/app/(sysadmin)/sysadmin/agent-command-center/page.tsx`
- Status: needs per-file enumeration (no fetch calls found). Real source: `/api/admin/*` job/audit stats; some gaps.

### A4 — Role dashboards hardcoded arrays
- Files: `src/app/(student)/**`, `src/app/faculty/**`, `src/app/(operator)/**` pages + `components/{dashboard,student,faculty,operator}`
- Status: needs per-file enumeration cross-checked against fetch/useApiResource.

### A5 — Scheduled-jobs dummy fallback
- File: `src/lib/scheduled-jobs-data.ts:280` (seed rows shown instead of empty state)
- Real source: worker-backed jobs API (gap)

## B-class (keep, flag-gated)
- WS mock fallback (now neutered — emits no data)
- `analytics-flags.ts` (MOCK_ANALYTICS) — gates sample data, off in prod
- `lib/mock/mode.ts` — integration target switch (not mock data)
- Env-gated workers (`LDAP_ENABLE_MOCK`)

## C-class (keep — static taxonomy/config)
- Severity/gate taxonomies, form option lists, enum labels

## D-class (keep — test fixtures)
- `tests/gate/helpers/mocks.ts`, `fixtures.ts`

## E-class (delete when safe)
- `src/lib/mockData.ts` — ✅ deleted (A1)
- Analytics seed generators — pending A2

## Migration order (recommended)
1. A1 (done) — remove fabricated live feed
2. A2 — rewire traffic/occupancy analytics to real movement_logs aggregates; keep webhooks/sustainability as 501 (honest gap)
3. A5 — scheduled-jobs empty state
4. A3, A4 — per-file enumeration + rewiring (largest scope)
EOF
echo "written"