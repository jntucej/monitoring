# Baseline — Student Role Pass

- **Repo root**: /Users/akarsh/monitoring (branch: main)
- **Working tree on entry**: dirty with pre-existing user WIP:
  - `M .gitignore`, `M src/app/(admin)/admin/overview/page.tsx`, `M src/ClientProviders.tsx`, `M src/components/landing/OrchestratedHomepage.tsx`, `D src/lib/gate-mode.ts`, `?? src/components/admin/shared/analytics/`, `?? src/lib/mock/`, `?? src/services/`
  - All of these were **preserved untouched** by this pass.

## Stack
- Next.js 16.4.6 (App Router) + React 19.3.1 + TypeScript + Tailwind + HeroUI.
- **AGENTS.md note:** this Next.js version has breaking changes vs. training data; read `node_modules/next/dist/docs/` before new patterns.

## Test commands (all from repo root)
| Command | Purpose |
|---------|---------|
| `npm run dev` | dev server (port 3000) |
| `npm run typecheck` / `npx tsc --noEmit` | full type check |
| `npm run test:unit` | system test suite (`scripts/run_system_tests.ts`) |
| `npm run test:ci` | full CI gate (lints + typecheck + custom checks) |
| `npm run check:no-tabs` | "no tabs" layout rule (views are routes, not tabs) |
| `npm run build` | production build |

## Environment
- `NEXT_PUBLIC_APP_MODE=mock` in `.env.local` — client fetch shim (`src/lib/mock/fetchShim.ts`) answers `/api/*` from in-memory `MOCK_DATA`. **Server-side auth still enforces real JWT + RBAC** — mock mode does not bypass production auth.
- `DATABASE_URL` points to `localhost:5432/gate_monitor`.
- Dev server already running on port 3000 (PID 8629) when this pass began.

## Baseline failures captured (pre-existing, NOT introduced by this pass)
- `npx tsc --noEmit`: 12 errors
  - 5 × `src/app/(admin)/admin/overview/page.tsx` (user WIP: `monitoring` on `OverviewData`)
  - 2 × `src/app/api/admin/alumni/overview/route.ts`
  - 2 × `src/app/api/admin/config-center/overview/route.ts`
  - 3 × `src/components/landing/OrchestratedHomepage.tsx` (user WIP)
- `npm run check:no-tabs`: violations in `src/app/(admin)/admin/occupancy/page.tsx`
- `npm run test:unit`: **60 passed, 0 failed** (baseline clean)

## Protected areas
- Production infrastructure, real Postgres/Redis, RBAC policy, secrets (per AGENTS.md + skill authority model). This pass made no backend contract changes.
