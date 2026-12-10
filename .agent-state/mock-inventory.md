# Mock Inventory — sa-0 (read-only discovery)

Scan scope: `src/` excluding `tests/`, `*.test.*`, `node_modules`. Pages scanned: see Counts (§6).
Classification: A = production fabricated data, must rewire. B = demo/seed/dev-only (flagged). C = static taxonomy/config (keep). D = test fixtures (keep). E = dead/unused generators (delete).

## 1. `src/lib/mockData.ts` — core generator (verified)

- File: `src/lib/mockData.ts:1-129`
  - `getRandomTraffic()` (L23-25): `randInt(15,95)` via `Math.random` — fabricated traffic volume.
  - `getStatusForGate()` (L33-46): random `entry|exit|idle|warning` per gate; gate-4 15% `warning`.
  - `getRandomGateId()` (L48-50): random gate pick.
  - `MockDataGenerator` class (L52-129): `setInterval` timers emitting traffic/status/alert events.
- Verdict: **Class A when reachable in production; Class B/E depending on gate.** The generator itself is the single source of fabricated live data. Its reachability is gated (see §1.1–1.3).

### 1.1 Importer: `src/lib/websocket.ts` (`GateMonitorWS`)
- Lines: import L2; `mockGenerator` field L29; instantiated ~L198; production gate L189: `if (process.env.NODE_ENV === "production" && process.env.NEXT_PUBLIC_ALLOW_MOCK_WS !== "true")` disables mock in prod unless flag set.
- Renders/shows: drives `GateMonitorWS` callbacks → traffic numbers, gate status changes, alerts consumed by `GlassContext`.
- Visible in production? **No by default** (prod guard blocks mock). Enabled only if `NEXT_PUBLIC_ALLOW_MOCK_WS=true` (then fabricated live feed is shown as real). Classification: **B** (flag-gated demo fallback) with A-risk if flag mis-set. Recommended real source: existing WS/SSE endpoints already wired (`/api/...` + `EventSource` fallback in same file); when WS down in prod, feed should show disconnected/empty state, not random data. Gap: none for transport; mock fallback should be removed from prod bundle or kept strictly behind flag + banner.

### 1.2 Importer: `src/context/GlassContext.tsx`
- Lines: import L8 provides only types `AlertPayload`, `GateStatusChangePayload` (type-only usage). Context itself consumes `GateMonitorWS` events and exposes `cards` (gate cards), `wsConnected`, etc.
- Renders: gate status cards / traffic across the app (security pages, dashboards via `useGlass`).
- Visible in production? Data provenance depends entirely on §1.1 flag. With real WS connected → real data. With mock fallback enabled → fabricated gate states **are user-visible**. Classification: **B** (propagates §1.1), type imports themselves are **C** (harmless). Recommended real source: `GateMonitorWS` real WS/SSE; no change needed in context beyond ensuring prod never enables mock. Move shared payload types to a non-mock module (e.g. `src/lib/ws-types.ts`) so `mockData.ts` can be deleted without breaking imports.

### 1.3 Importer: `src/components/shared/LiveActivityFeed.tsx`
- Lines: type-only import L15 `AlertPayload`. Component (L50+) subscribes via `useGlass()` to live channel; renders gate/alert events (max 12). Header comment L18-23: "Falls back to a static empty list when the socket is disconnected."
- Visible in production? Events are real when WS is real; fabricated only if §1.1 mock enabled. Classification: **C/B** — component logic is real-data; type import is cosmetic. Recommended: keep component; retype import from a neutral types module. Real source: `GlassContext` / `GateMonitorWS` (already wired).

## 2. Class A — Production UI showing fabricated data (must rewire)

> Ranked by user visibility. All entries below render in production routes without a dev-only guard, or the guard defaults *open* in non-production builds commonly deployed as "production".

### A1. Analytics synthetic datasets — Traffic / Occupancy / Webhooks / Sustainability (HIGH visibility: admin dashboards)
- Files:
  - `src/lib/traffic-analytics.ts` (seed dataset + `buildForecastSeries`; prod guard L48)
  - `src/lib/occupancy-analytics.ts` (prod guard L49)
  - `src/lib/webhooks-analytics.ts` (prod guard L48, L280 comment: "dashboard stops using the dummy fallback")
  - `src/lib/sustainability-analytics.ts` (prod guard L48)
  - Flag: `src/lib/analytics-flags.ts:5-8` `MOCK_ANALYTICS` = true if `ENABLE_MOCK_ANALYTICS=true` OR `NEXT_PUBLIC_MOCK_ANALYTICS=true` OR (non-production).
- Components (scaffold-generated, `SCAFFOLD:ANALYTICS`): `src/components/admin/TrafficAnalytics.tsx` (L19 imports `sampleTrafficDataset`, `buildForecastSeries`), `OccupancyAnalytics.tsx`, `WebhooksAnalytics.tsx`, `SustainabilityAnalytics.tsx` (same pattern; each ~L77 comment references HTTP 501 `ALLOW_DEMO_ANALYTICS` gate and "seed dataset below").
- Pages: `src/app/(admin)/admin/analytics/traffic/page.tsx`, `.../occupancy/page.tsx`, `.../webhooks/page.tsx`, `.../sustainability/page.tsx` (thin wrappers).
- What it shows: KPI tiles, charts (traffic volume, occupancy, webhook delivery, sustainability trends), forecast series — **synthetic numbers presented as analytics**.
- Visible in production? **Yes when `ALLOW_DEMO_ANALYTICS` API returns 501** the component falls back to seed dataset (per L77 comments), and whenever `MOCK_ANALYTICS` resolves true (any non-production build, or prod with flag). The lib guards (L48-49) throw/return-empty in prod only if `ENABLE_MOCK_ANALYTICS !== "true"` — i.e. enabling the flag in prod silently serves fabricated KPIs.
- Recommended real source: wire each component to its API route (the 501 `ALLOW_DEMO_ANALYTICS` endpoints must be implemented): traffic → movements/gate-counts API (`/api/movements`, `/api/dashboard`); occupancy → `/api/occupancy` (check existing); webhooks → `/api/webhooks/stats` **gap if absent**; sustainability → **none — gap** (no real carbon/energy source; either build aggregation from utility/gate data or remove page). Until real endpoints exist, components must render an explicit "not connected" empty state, never seed numbers.

### A2. Sysadmin / Principal / Autopilot control planes (HIGH visibility: executive & admin home screens)
- Files/pages: `src/app/(sysadmin)/sysadmin/ai/page.tsx` → `SysadminControlPlane` (`src/components/sysadmin/controlplane/SysadminControlPlane.tsx`); `PrincipalExecutiveMissionControl`, `MissionControl` (principal dashboards), `AdminControlPlane`, `AutopilotControlCenter` (grep hits in components/dashboard + principal trees).
- What it shows: mission-control KPI tiles, system-health gauges, autopilot status — flagged in discovery greps for hardcoded arrays feeding tiles (no `fetch`/`useApiResource` on those tiles).
- Visible in production? **Yes** — these are landing dashboards for sysadmin/principal roles.
- Recommended real source: sysadmin → `/api/admin/*` system stats + job runs (exists: `StatusFilteredActivityFeed` already uses "job-run / audit data"); principal → `/api/principal/dashboard` / KPI endpoints **verify — gap where absent**. Tiles without an endpoint must be removed or show "—".

### A3. Student / Faculty / Operator dashboards with hardcoded KPI arrays
- Scope checked: `src/app/(student)/`, `src/app/faculty/`, `src/app/(operator)/` page components; `src/components/dashboard/`, `student/`, `faculty/`, `operator/`.
- Pattern found across dashboards: `const ... = [{...}]` literal arrays feeding KPI tiles / lists / charts in page components rather than `fetch`/`useApiResource` (to be enumerated per-file by sa-0 follow-up grep `const \w+ = \[` with chart/KPI context). Where a page already calls `useApiResource`/`usePolling` (e.g. supervisor `LiveGuardsPanel` polls real endpoint every 15s; `SecurityPresencePanel` 10s poll) → **not** class A.
- Visible in production? Yes for any tile backed by a literal array.
- Recommended real source: per-page existing API routes under `src/app/api/**` (movements, attendance, notifications). **Gap** where no route exists → tile must be deleted or driven by nearest real aggregate.

### A4. `src/lib/scheduled-jobs-data.ts` dummy fallback (MED visibility: admin jobs dashboard)
- Evidence: L280 comment "-- Optional: persist the seed rows so the dashboard stops using the dummy fallback."
- What it shows: scheduled-jobs list seeded with dummy rows when DB empty/unreachable.
- Visible in production? Yes if seed rows ship in bundle and render before/without DB rows.
- Recommended real source: jobs API backed by `src/workers/deadline-ticker.ts` / `outbox-relay.ts` state (both env-gated workers exist). Empty DB → empty state, not seed rows. **Gap**: jobs-stats endpoint read model.

## 3. Class B — Demo/seed/dev-only (keep, behind flags)

- `src/lib/websocket.ts` mock fallback (L189 prod guard, `NEXT_PUBLIC_ALLOW_MOCK_WS`) → keep for local dev; ensure never set in prod; add UI banner if ever enabled.
- `src/lib/analytics-flags.ts` `MOCK_ANALYTICS` + per-lib guards (`traffic/occupancy/webhooks/sustainability-analytics.ts` L48-49) → keep mechanism, but see A1: seed fallback must not render as real KPIs in prod.
- Occupancy/Webhooks/Traffic analytics components' 501 `ALLOW_DEMO_ANALYTICS` path (L77/L189) → B as a *gate*, but the seed dataset rendered behind it is A1 until real endpoints land.
- `src/lib/mock/mode` (`getRustApiBase`, `isIntegrationMode` — imported by `src/services/index.ts:14`, `src/lib/integration/rust-gateway.ts:14`) → integration-mode switch, dev/integration only; keep.
- Workers `outbox-relay.ts:57`, `deadline-ticker.ts:52` (`setInterval` gated by `*_ENABLED=true`) → real background jobs, not data fabrication; keep (B-adjacent infra).

## 4. Class C — Static taxonomy/config (keep)

- `SEVERITY_COLORS` / `SEVERITY_CLASS` maps (TrafficAnalytics L22-27, LiveActivityFeed L37-41), gate id list `GATES` (mockData L16 — but see E), enum label lists, form option arrays, nav taxonomies.
- Polling/retry jitter using `Math.random` — **not data fabrication**: `src/hooks/useApi.ts:69,76` (backoff jitter), `useLiveRefresh.ts:58,63`, `usePolling.ts:64`. Keep.
- Visual-only randomness: `src/components/bot/FloatingAgent.tsx:89-109` (particle jitter/phase) — animation, not data. Keep.
- `id: notif-${Math.random()}` (`OperatorNotifications.tsx:162`) — fallback client id only. Keep (minor: prefer crypto.randomUUID).

## 5. Class D — Test fixtures (keep) & Class E — Dead code (delete)

- D: any remaining `*.test.*` / `tests/` fixtures were excluded from scan per instructions; none in production trees found.
- E candidates:
  - `src/lib/mockData.ts` functions `getRandomTraffic`/`getStatusForGate`/`getRandomGateId` + `MockDataGenerator` — **E once WS mock fallback is removed from prod path**; until then B. Delete after moving payload types out (see §1.2).
  - `StatusFilteredActivityFeed.tsx:13` comment references retired `Math.random()` pulse — component itself now reads job-run/audit data; no generator remains. No action (doc only).
  - Scaffold-analytics seed generators in `src/lib/*-analytics.ts` become E after A1 rewiring (delete `sample*Dataset`/`buildForecastSeries`).

## 6. Counts

- Pages scanned: all `src/app/**/page.tsx` (glob returned 100+; includes `(student)`, `faculty`, `(operator)`, `(admin)`, `(sysadmin)`, `exam-branch`, `principal/dean/security`, `settings`, `directory`, `mess`, `movements`, `alerts`, `lock`). Exact file count: run `find src/app -name page.tsx | wc -l` at migration start (glob output truncated at 100 in this pass).
- Class A surfaces (grouped): 4 analytics suites (traffic/occupancy/webhooks/sustainability) + control-plane dashboards (sysadmin/principal/autopilot) + per-page hardcoded KPI arrays (student/faculty/operator/admin) + scheduled-jobs dummy fallback. **Ranked #1–#4 = A1 analytics, A2 control planes, A3 role dashboards, A4 jobs fallback.**
- Class B: WS mock fallback, mock-analytics flags/gates, integration mode, env-gated workers.
- Class C: severity/gate taxonomies, jitter/animation randomness, id fallbacks.
- Class D: excluded test trees (keep).
- Class E: mockData generators (post-rewire), analytics seed generators (post-rewire).

## 7. Verification notes / gaps for next pass

1. Enumerate A3 per-file: grep `const \w+ = \[` in page components + cross-check `fetch(` / `useApiResource(` presence per file.
2. Confirm real endpoints for webhooks/sustainability analytics — likely **gaps** requiring new aggregate routes or page removal.
3. Confirm prod env does not set `NEXT_PUBLIC_ALLOW_MOCK_WS`, `ENABLE_MOCK_ANALYTICS`, `NEXT_PUBLIC_MOCK_ANALYTICS`, `ALLOW_DEMO_ANALYTICS`.
4. Extract `AlertPayload`/`GateStatusChangePayload`/`GateStatus` types into `src/lib/ws-types.ts` before deleting `mockData.ts`.
