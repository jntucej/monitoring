# Route Inventory — UPEE

## Role groups & representative routes

| Role group | Entry route | Dashboard route | Notes |
|---|---|---|---|
| public | `/` | (landing) | OrchestratedHomepage |
| admin | `/admin` | `/admin/overview` | KPI cards wired (users/gates/alerts/passes) |
| operator | `/operator` | `/operator` (desk) | Gate desk entry; compact mobile-first |
| supervisor | `/supervisor` | `/supervisor` | — |
| student | `/student` | `/student/dashboard` | KPI strip + campus pulse wired |
| faculty | `/faculty` | `/faculty` | — |
| warden | `/warden` | `/warden` | — |
| mess | `/mess` | `/mess` | — |
| gate | `/gate` | `/gate` | — |
| sysadmin | `/sysadmin` | `/sysadmin` | Sentinel dashboard (mock data) |
| family | `/family` | `/family` | — |
| approver | `/approver` | `/approver` | — |
| person | `/person` | `/person` | — |

## Route counts
- Total routes: ~469 (per docs/ui-page-coverage-matrix.md; 100% browser-inspected).
- Broken pages found & fixed: 2 (per matrix).
- Admin sub-routes alone: ~60+ (`/admin/*`).

## Navigation primitives in use
- `next/link` for route destinations
- `DrillDownNav` shared component
- `EntityInspector` / `HoverPreview` for contextual detail
- `Breadcrumbs` (where present)
- `WidgetBoundary` wrapper for data widgets
- `LoadingStates` (PageLoading/Spinner) for loading states

## Gaps
- 95 components in `src/components/*` have zero importers (UNWIRED-UI.md).
- Some pages still lack `loading.tsx`/`error.tsx` siblings (R10).
