# Master Context — UI Redesign Program

Last updated: 2026-11-29 (student hub BFF slice + shared-widget dedupe + token styling)
Status: **Phase One (discovery) complete. Student slice + shared-widget dedupe (D14) + token styling shipped (build green, origin/main 9492d341). Group workspaces (approver/admin/sysadmin/…) and 525-page visual regression pass pending.**

## What this app is
UCEJ / "gate-monitor" campus operations platform. One Next.js App Router application
serving many institutional roles: students, faculty, HODs, principals, vice-principals,
wardens/hostel managers, caretakers, guards/operators, mess staff, admins, sysadmins,
parents/guardians, visitors, workers, and OIE/exam staff.

## Stack (verified from package.json)
- Next.js `^16.4.6` (App Router, route groups, server components, route handlers)
- React `^19.3.1`
- `@heroui/react` `^3.2.8` — **v3 compound API** (not v2)
- Tailwind CSS `^4`
- Zustand `^5.0.15`
- Design tokens live in `src/app/globals.css` (CSS custom properties), consumed as
  `bg-bg-surface`, `text-text-primary`, `border-border`, `action-*`, `--focus-ring`.

## Repository shape
- `src/app/**` — 525 `page.tsx`, 44 `layout.tsx`, 9 `loading.tsx`, 10 `error.tsx`.
- `src/app/api/**` — 899 `route.ts` handlers.
- `src/components/**` — role folders + `ui/` primitives + `shared/` cross-cutting.
- `src/hooks/**`, `src/stores/**`, `src/lib/**`, `src/server/**`, `src/contracts/**`.

### Route groups (pages)
| Group | Pages | Nature |
|---|---:|---|
| `(approver)` | 185 | multi-persona approvals (14 sub-roles) |
| `(sysadmin)` | 92 | platform administration |
| `(admin)` | 76 | institutional administration |
| `(student)` | 53 | student self-service |
| `(root)` | 51 | public/auth/shared (`login`, `profile`, `settings`, `campus`, `chat`, …) |
| `(operator)` | 23 | gate/security operator + worker |
| `(supervisor)` | 22 | shift/gate supervision |
| `(mess)` | 17 | mess operations |
| `(family)` | 2 | parent/guardian |
| `(ops)` | 2 | ops console |
| `(home)` | 1 | landing |
| `(person)` | 1 | person profile |

Full list: see `ROUTE_INVENTORY.full.md` (generated, 525 entries).

## Hard constraints (from the brief + repo reality)
- Preserve authentication, authorization, role access, API contracts, DB contracts.
- Do not modify backend architecture / DB schemas / infra. UI redesign only.
- Never fabricate data or non-functional controls.
- Do not commit/push or run destructive git operations.
- Keep the build green (`tsc`, `next build`).

## Current verified state
- `npx tsc --noEmit` → exit 0.
- `npx next build` → exit 0 (`.next/BUILD_ID` present).
- ESLint → 0 errors; pre-existing warnings only in files touched incidentally.
- First vertical slice shipped earlier: persistent student search + unified
  `/student/campus` hub with detail drawer (see `IMPLEMENTATION_PROGRESS.md`).

## Pre-existing audit artifacts (repo root, untracked)
`UI_AUDIT_STATE.md`, `UI_ROUTE_CENSUS.md` (524 routes, no work done),
`UI_PAGE_MATRIX.md`, `UI_ROADMAP.md`, `UI_DECISIONS.md`, `MISSING_PAGES.md`.
These predate the untracked `(student)/student/hub` page (525 total). Do not overwrite;
`docs/ui-redesign/` supersedes and consolidates them.

## Reality check on scope
A truthful "redesign all 525 pages" is a multi-session program, not a single pass.
This workspace is the durable memory so the work can proceed slice by slice without
regressing. Do not claim completion while `IMPLEMENTATION_PROGRESS.md` has pending rows.
