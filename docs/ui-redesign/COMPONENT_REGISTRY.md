# Component Registry

## UI primitives (`src/components/ui/`) — reuse, do not fork
`alert-dialog`, `badge`, `BlobTabs`, `button`, `card`, `DataTable`, `drawer`,
`help-tip`, `HeroDrawerPrimitive`, `input-otp`, `input`, `meter`, `modal`,
`MotionKit`, `popover`, `select`, `skeleton`, `switch`, `table-hero`, `table`,
`tabs`, `toast`, `toggle`, `tooltip`.

## Shells
| Shell | File | Notes |
|---|---|---|
| Role responsive | `components/shell/RoleResponsiveShell.tsx` | desktop/mobile switch, `h-dvh` |
| Desktop | `components/shell/RoleDesktopShell.tsx` | `h-dvh` |
| Mobile | `components/shell/RoleMobileShell.tsx` | `h-dvh` |
| Sidebar | `components/shell/RoleSidebar.tsx` | — |
| Shared chrome | `components/shared/RoleChrome.tsx` | status strip + palette |
| Safe area | `components/shared/SafeAreaAppShell.tsx` | mobile safe areas |
| App shell | `components/app-shell/AppShell.tsx` | base |
| Role-specific | `AdminStewardShell`, `SysadminShell`, `StudentDashboardShell`, `FacultyDashboardShell`, `PrincipalOsShell`, `HodOsShell`, `HostelShell`, `FamilyShell`, `OpsShell`, `OieShell` | unify patterns |

## Cross-cutting (`src/components/shared/`)
`AuthGuard`, `GuardedPage`, `ContextSituationBar`, `EntityInspector`,
`GlobalEntityInspector`, `ActionablePageShell`, `CommandBar`, `NotificationCenter`,
`EmptyState`, `ErrorRecoveryBanner`, `ConfirmDialog`, `FeedbackModal`, `ChartCard`,
`DataFreshness`, `ApprovalInbox`, `ActiveFilterBar`, `ContextualActionRow`,
`DecisionItemCard`, `EntityLink`/`EntityReference`, `MobileNavDrawer`,
`RoleLoading`/`RoleError`/`RoleEmptyState`/`RoleOnboarding`.

## Duplicates to unify (found in discovery)
> **Resolved (2026-11-29, D14):** `SectionCard` admin copy was byte-identical →
> deleted; all 11 imports repointed to `@/components/shared/SectionCard`.
> 10 near-identical `StatCard` page-local copies removed → shared
> `@/components/shared/StatCard`. Three `WeekBar` persona wrappers now delegate
> to shared `@/components/shared/SessionWeekBar` (stores stay persona-local).
> `admin/StatCard` (glowing+modal) and `principal/StatCard` (linkable) kept —
> different shapes, not safe merges. 16 role `*StatusBar` strips kept — each
> binds to different gate/board data.

| Component | Copies | Status |
|---|---|---|
| `WeekBar` | 3 (principal/VP/HOD) | ✅ wrappers over `SessionWeekBar` |
| `StatCard` | 10 page-local + 2 exported | ✅ page-local removed; admin/principal kept |
| `SectionCard` | 3 → 1 | ✅ admin copy deleted |
| `StatusBar` | 16 (one per approver persona) | ⬜ kept (data-coupled; D14) |

## Domain widgets
`engagement/{Communities,EventsPanel,CampusFeed}`, `retention/UnifiedCampusCalendar`,
`circulars`, `complaints`, `hostel`, `mess`, `gate`, `student`, `governance`,
`security`, `analytics`, `forms`, `inspector`, `data-display`, `nav/level0..level4`.

## New components introduced (student slice)
- `components/student/PersistentStudentSearch.tsx` — modal search + context sync.
- `components/student/CampusHub.tsx` — typed-card campus hub with tabs/URL sync.
- `components/student/CampusItemDetailDrawer.tsx` — detail drawer + real actions.
- `components/app-shell/AppShell.tsx` — slim student hub shell (token-styled).
- `components/context/ContextSituationBar.tsx` — slim context strip for hub.
- `components/data-display/StateGuard.tsx` — loading/error/empty wrapper.
- `components/inspector/GlobalEntityInspector.tsx` — per-page entity drawer
  (distinct from `shared/GlobalEntityInspector` which is shell-level URL-driven).
- `components/shared/StatCard.tsx` — shared KPI card (icon/label/value/sub/accent/loading).
- `components/shared/SessionWeekBar.tsx` — shared session-decisions strip
  (store-agnostic; persona stores pass values in).
- `hooks/useTrackStudentAction.ts`, `lib/studentSearchCatalog.ts`,
  `stores/studentSearchContextStore.ts`.

## Deprecation candidates (verify before removing)
- ~~Duplicate `WeekBar`/`StatCard`/`SectionCard` copies~~ ✅ done.
- Raw `<table>` markup where `DataTable`/`table-hero` fits.
