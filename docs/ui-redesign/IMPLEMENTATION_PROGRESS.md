# Implementation Progress

Legend: ✅ done · 🟡 in progress · ⬜ pending · ⛔ blocked

## Verification (current)
- `npx tsc --noEmit` → **exit 0**
- `npx next build` → **exit 0** (`.next/BUILD_ID` written)
- `npx eslint <touched files>` → **0 errors**, pre-existing warnings only

## Completed
| Item | Files | Notes |
|---|---|---|
| ✅ Student persistent search | `components/student/PersistentStudentSearch.tsx`, `components/shared/RoleSearchBar.tsx`, `stores/studentSearchContextStore.ts`, `hooks/useTrackStudentAction.ts`, `lib/studentSearchCatalog.ts` | HeroUI v3, context from `usePersona`+`/api/student/state` |
| ✅ Campus hub + drawer | `components/student/CampusHub.tsx`, `components/student/CampusItemDetailDrawer.tsx`, `app/(student)/student/campus/page.tsx` | tabs, URL sync, real actions |
| ✅ Keyboard shortcut guard | `hooks/useKeyboardShortcuts.ts` | ignores `contentEditable` + unmodified single-char keys while typing |
| ✅ Viewport fixes | `components/dashboard/SpatialPeopleMap.tsx`, `app/(sysadmin)/sysadmin/bot/page.tsx` | `min-h-screen` → `min-h-dvh` |
| ✅ Student table overflow | `StudentFeesPage.tsx`, `StudentLibraryPage.tsx`, `StudentMarksPage.tsx` | `overflow-x-auto` + `min-w` |
| ✅ Build unblock | `api/sysadmin/drills/route.ts`, `lib/document-signature.ts`, `lib/schema-drift-guard.ts` | `path.join` → imported `join` (3 type errors) |
| ✅ Discovery docs | `docs/ui-redesign/*` | supersedes repo-root `UI_*.md` census |
| ✅ Student hub (BFF-driven) | `app/(student)/student/hub/page.tsx`, `api/hub/student/route.ts` | `/api/hub/student` one-fetch BFF: profile/attendance/passes/assignments/lockdowns; `?tab=` deep links; pass drawer opens from live data; dead `/student/academics` link fixed → `/student/marks` |
| ✅ AppShell + inspector hardening | `components/app-shell/AppShell.tsx`, `components/inspector/GlobalEntityInspector.tsx` | AppShell content max-w, token canvas bg, sidebar section nav; inspector: no `alert()`/fabricated timeline, read-only footer link for student view, keyed state reset (no effect-sync setState), a11y labels |
| 🟡 Prior untracked work | `components/{context,data-display}/` (ContextSituationBar, StateGuard) | `components/context/` + `components/data-display/` + `components/inspector/` now all have real consumers via the student hub; build green |

| ✅ Chat / agent surfaces audit | `app/chat/page.tsx`, `sysadmin/agent-command-center`, `FloatingBot` | `/chat` gains load-error + retry, empty-thread + no-groups states, thread-header role line, ≥44px filter button; agent-command-center + FloatingBot verified real (no mocks) |
| ✅ Student SOS + ID/QR merge | `student/_shell/nav.ts`, `student/id/page.tsx`, `student/qr/page.tsx` | SOS now first item in Support nav group; `/student/id` has `?tab=identity\|mess` (ID card + rotating meal QR); `/student/qr` → redirect |
| ✅ Chat states (above) | `app/chat/page.tsx` | error/empty/role-aware, no fabricated data |

## In progress
- ⬜ Shared-foundations slice **#2 done**: table-overflow sweep (all 136 raw tables now
  have `overflow-x-auto`/`overflow-auto` within 12 lines; 7 previously missing, all
  fixed) + `min-h-screen`→`min-h-dvh` (none remain).
- ✅ Shared-widget dedupe (option 3):
  - `SectionCard`: `admin/shared/SectionCard.tsx` was a byte-identical copy of
    `shared/SectionCard.tsx` (md5 match). All 11 imports repointed to
    `@/components/shared/SectionCard`; the admin copy deleted.
  - `StatCard`: 10 near-identical local `StatCard` definitions (approver personas,
    mess, sysadmin) removed; all now import the shared
    `@/components/shared/StatCard` (icon/label/value/sub/accent/loading shape).
    The sysadmin `autonomous` page kept its distinct `MetricCard`
    (title/tone shape) — local, not the shared component.
  - `WeekBar`: `principal/_shared`, `vice-principal/_shared`, `hod/_shared`
    re-expressed as thin persona wrappers over the new shared
    `@/components/shared/SessionWeekBar` (store-agnostic; persona stores +
    StreakBadge/streak chips stay local). `admin` + `principal` `StatCard`
    variants kept (different shapes, not safe merges).

## Pending (by group) — 0 of these redesigned
- ⬜ `(student)` 53 routes → **7 workspaces brainstormed** (Home / Academics / Requests & Passes / Mess & Living / Campus / Wellbeing & Safety / Account; see BRAINSTORM.md):
  quick wins = add SOS to `STUDENT_NAV` (idea #15) + fold `/student/qr` into `/student/id` as `?tab=` (idea #16); 4 legacy redirects (`gate-pass`, `leave-requests`, `pass-application`, `request-tracking`) stay out of nav
- ⬜ `(approver)` 185 routes, 14 personas (dedupe shared widgets first)
- ⬜ `(admin)` 76 routes → category landings
- ⬜ `(sysadmin)` 92 routes → 6 workspaces
- ⬜ `(operator)` 23, `(supervisor)` 22, `(mess)` 17
- ⬜ `(family)` 2, `(ops)` 2, `(home)` 1, `(person)` 1
- ⬜ `(root)` 51 public/shared routes
- ⬜ Unify `WeekBar`/`StatCard`/`SectionCard`/`StatusBar`  <!-- ✅ dedupe done 2026-11-29; keep row only for the StatusBar-family audit (16 role status strips are data-coupled, see DECISIONS D14) -->
- ⬜ App-wide drawer/inspector deep links
- ⬜ Regression audit + visual pass at 320/390/430/768/1024/1440

## Known issues / deviations
- Campus **Communities** tab reuses the existing `<Communities/>` widget (preserves
  posting/moderation); typed community cards live under "All" and open the drawer.
- `/circulars/share/[token]` has an API but no user-facing page; drawer uses copy-link.
- Pre-existing Edge-runtime warnings in `auth-token.ts` / `instrumentation.ts` during
  build (non-fatal; build exit 0). Left untouched (backend/infra boundary).

## Blocker
- Full "all 525 pages redesigned + green" is a multi-session program. Each group must
  be done as a slice with its own tsc/lint/build + visual verification.
