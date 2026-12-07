# Design System Audit — UPEE

## In use
- Tailwind CSS + CSS variables (`--action-*`, `--text-muted`, `--bg-elev-1`).
- shadcn/ui primitives: `components/ui/*` (card, button, badge, dialog, etc.).
- Shared components: `components/shared/*` (DrillDownNav, EntityInspector, LoadingStates, EmptyState, WidgetBoundary, HoverPreview, PageHeader).
- Role shells: `components/{admin,student,operator,...}/*`.
- Icons: `lucide-react`.

## Strengths
- Consistent card/badge/button primitives reused across roles.
- Explicit empty/loading/error states on student/admin dashboards.
- `WidgetBoundary` wraps data widgets (R16 flags 40 that don't).

## Weaknesses
- Hardcoded `p-6 space-y-6` layout classes in places (R23, 28).
- Inconsistent `100vh` on mobile (R26, 5) — should be `dvh`.
- `alert()` instead of toast (R5, 12).
- Tab state in `useState` instead of URL (R21, 18) — breaks deep linking.
- Multiple fetch patterns in one file (R6, 7).

## Decision
- Reuse existing tokens and primitives; do not introduce new design libraries.
- Apply existing patterns (WidgetBoundary, EmptyState, PageLoading) consistently rather than inventing new ones.
