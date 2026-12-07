# Product Audit — UPEE (Universal Product Evolution Engine)

## Scope & context
- Repository: `/Users/akarsh/monitoring` (mycampus)
- Framework: Next.js 16 (App Router), TypeScript, Tailwind
- Routes: ~469 across 12 role groups (admin, operator, supervisor, student, faculty, hostel, mess, gate, warden, sysadmin, family, approver, person)
- Dashboard root: `/` → OrchestratedHomepage (public landing)
- Role dashboards: `/admin/overview`, `/operator`, `/supervisor`, `/student/dashboard`, `/sysadmin`, etc.
- Auth: `AuthGuard` / `useAuthStore`; per-route `allowedRoles`

## State of the product (Phase A discovery snapshot)
- Every role dashboard renders; no route is completely blank.
- Core dashboards (admin/overview, student/dashboard, operator) already wire KPI cards as `next/link` destinations with real data.
- A large body of **dead/unwired interactive UI** exists: 95 components reported with zero importers in `docs/UNWIRED-UI.md` (dashboard bento, KPI strips, profile panels, student/admin/sysadmin widgets, etc.).
- `dashboard-doctor` reports 960 files with issues; notable classes: missing `loading.tsx`/`error.tsx` siblings (R10, 1221), widgets rendered without `WidgetBoundary` (R16, 40), unused imports (R27, 740).
- Backend: Postgres-backed API under `src/app/api/...`, SQL migrations in root, RLS policies, role registry.

## Deficiencies to address (Phase B / Phase C candidates)
1. Dead clicks: KPI cards / stat strips rendered as inert containers with no `href`, no `onClick`, and no `onInspect` consumer.
2. Placeholder/dummy data: hardcoded "3,641", "78%", etc. in unwired bento components (e.g. `CampusAnalyticsBento.tsx`) — violates "prefer real backend data".
3. Missing loading/error/empty states on some route pages (R10).
4. Navigation: breadcrumbs / DrillDownNav present on most dashboards but not every page.
5. Incomplete journeys: no consistent Students→Directory→Profile→Attendance→Academic chain exposed from a single dashboard entry.

## Operating policy
- Autonomous by default; no approvals for routine implementation.
- Preserve working functionality; reuse existing design system (`components/ui/*`, `components/shared/*`).
- Do not create pages to inflate route count.
- Prefer real backend data over hardcoded values; never fabricate production data.
- Never bypass authorization; never perform destructive DB changes.

## Focused execution slice (this session)
- Wire one representative unwired dashboard KPI journey end-to-end with navigation + destination page + loading/empty/error states.
- Verify via `typecheck` + `build`.
- Document in `implementation-progress.md` and `verification-report.md`.
