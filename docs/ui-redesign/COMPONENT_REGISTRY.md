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
> Correction: `StatCard` and `WeekBar` are **name collisions, not true duplicates** —
> `admin/StatCard` vs `principal/_components/StatCard` have different prop APIs &
> behavior; the 4 `WeekBar`s are persona-specific (different stores/subcomponents).
> Leave role-specific; only extract a shared *pattern* if a real reuse emerges.

| Component | Copies | Locations |
|---|---|---|
| `WeekBar` | 4 | supervisor/hod/principal/vice-principal `_shared` (persona-specific) |
| `StatCard` | 2 exported + ~10 inline page-local | role folders (distinct implementations) |
| `SectionCard` | 3 | `shared`, `admin/shared`, `mess/MessOperations` (verify identity) |
| `StatusBar` | many | `approver/*StatusBar.tsx` (one per persona) — generic + config later |

## Domain widgets
`engagement/{Communities,EventsPanel,CampusFeed}`, `retention/UnifiedCampusCalendar`,
`circulars`, `complaints`, `hostel`, `mess`, `gate`, `student`, `governance`,
`security`, `analytics`, `forms`, `inspector`, `data-display`, `nav/level0..level4`.

## New components introduced (student slice)
- `components/student/PersistentStudentSearch.tsx` — modal search + context sync.
- `components/student/CampusHub.tsx` — typed-card campus hub with tabs/URL sync.
- `components/student/CampusItemDetailDrawer.tsx` — detail drawer + real actions.
- `hooks/useTrackStudentAction.ts`, `lib/studentSearchCatalog.ts`,
  `stores/studentSearchContextStore.ts`.

## Deprecation candidates (verify before removing)
- Duplicate `WeekBar`/`StatCard`/`SectionCard` copies (replace with shared).
- Raw `<table>` markup where `DataTable`/`table-hero` fits.
