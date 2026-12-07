# Interaction Audit — UPEE

## Method
- Source: `docs/UNWIRED-UI.md` (95 components with zero importers) + `dashboard-doctor` dead-component scan.
- Focus: dashboard KPI / stat / profile / chart components that render interactive affordances (cursor-pointer, onClick, hover states) without a real destination.

## Findings (representative)
1. `components/dashboard/CampusAnalyticsBento.tsx` — KPI tiles call `onInspect?.("kpi", k)` only; no `href`/router destination. Uses hardcoded default `kpis`/`peaks`/`mapNodes` when props are empty → fabricates numbers. **Not mounted anywhere.**
2. `components/admin/AdminDashboard.tsx` — dead (0 importers); likely a legacy dashboard shell.
3. `components/admin/CampusStatusCards.tsx` — dead; status cards with no consumer.
4. `components/admin/GateCardsGrid.tsx` — dead.
5. `components/admin/StaffCounterShell.tsx`, `StudentList.tsx`, `WebhooksAnalytics.tsx` — dead.
6. `components/dashboard/HostelDashboard.tsx` — dead.
7. `components/operator/OperatorStats.tsx`, `OperatorWeeklyStats.tsx` — dead.
8. `components/student/*` widgets — many (widgets/) are mounted; some dead.

## Wired (for contrast, no change needed)
- `student/dashboard/page.tsx` KPI strip: every card links to `/student/attendance`, `/student/today-class`, `/student/notifications`.
- `admin/overview/page.tsx`: KPI cards link to `/admin/users`, `/admin/gates`, `/admin/alerts`, `/admin/passes`.
- `operator/page.tsx`: gate desk entry is the primary action.

## Dead-click inventory summary
- Total unwired components: 95 (per UNWIRED-UI.md).
- Inert KPI tiles (no destination): concentrated in `CampusAnalyticsBento`, `CampusStatusCards`, `AdminDashboard`, `HostelDashboard`, `OperatorStats`.
- Hardcoded/fabricated numbers: present in unwired bento components (e.g. `INITIAL_INCIDENTS` in `SentinelSysAdminDashboard` is mock data).

## Decision
- Do not mount unwired mock dashboards wholesale (they fabricate data and bypass real APIs).
- Instead, reuse their visual patterns only where a real data source + destination exists, and delete or quarantine pure-mock components.
