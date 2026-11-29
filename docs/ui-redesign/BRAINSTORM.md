# Brainstorm — problems, ideas, priorities

## UX problems discovered (evidence-based)
1. **Fragmentation**: 525 pages across 12 groups; `(approver)` alone is 14 personas
   sharing one layout. Navigation depth and sibling-route sprawl.
2. **Name-collision widgets**: `WeekBar` ×4, `StatCard` ×2, `SectionCard` ×3,
   `StatusBar` per persona. Mostly persona-specific, **not** safe blind merges.
3. **Raw tables**: 136 total; 7 lacked an `overflow-x-auto` wrapper — **all 7 fixed**.
   (`principal/passes`, `principal/decisions`, `faculty/class/[id]`,
   `sysadmin/access-keys`, `sysadmin/academic-status`,
   `principal/_shared/entityInspectionModels`, `sysadmin/…/DeploymentsContent`.)
4. **Viewport bugs**: `min-h-screen` in `SpatialPeopleMap` and `sysadmin/bot`
   (fixed → `min-h-dvh`).
5. **Keyboard-shortcut hijack**: `useKeyboardShortcuts` ignored `contentEditable` and
   fired unmodified single-char shortcuts while typing (fixed).
6. **Detail flows**: many entities only reachable by full navigation; no consistent
   drawer/inspector with deep links.
7. **Context**: some pages lack a visible identity/scope/freshness bar.

## Ideas (prioritized)
| # | Idea | Value | Effort | Status |
|---|---|---|---|---|
| 1 | Persistent command search per role | high | med | **student done** |
| 2 | Unified campus hub + detail drawer | high | med | **student done** |
| 3 | Shared `DataTable` + mobile scroll pattern everywhere | high | med | started |
| 4 | Unify `WeekBar`/`StatCard`/`SectionCard` | high | low | pending |
| 5 | Generic `StatusBar` driven by config | med | med | pending |
| 6 | Workspace landing pages for admin/sysadmin singletons | high | high | pending |
| 7 | Consistent `ContextSituationBar` on every page | med | med | pending |
| 8 | Drawer-based entity detail + `?item=` deep links app-wide | high | high | pending |
| 9 | Fold student academics routes into one workspace | high | high | pending |
| 10 | Fold student requests/passes into one workspace | high | high | pending |

## Rejected / deferred
- **Flatten `(approver)` into one nav** — rejected: it is 14 real personas.
- **Delete duplicate routes now** — deferred: canonical source unverified.
- **New design language from scratch** — rejected: tokens are coherent; refine, don't
  replace (avoids parallel design system).
- **Decorative dashboards/charts** — rejected: no fake data.

## Open hypotheses to confirm in Phase Two
- Root `campus/chat/mess/exam/settings/profile` vs grouped equivalents overlap.
- `(approver)` sub-role folders may duplicate top-level role folders.
