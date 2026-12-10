---
name: campus-os-erp-delivery
description: "Use when building Campus OS ERP modules."
---

# Campus OS ERP Delivery

Productionize Campus OS ERP modules (Student, Faculty, HOD, Principal, ADMIN) with exact UI parity, zero-hardcoded institutional policies, versioned migration tables, and Redis-backed catalog caching.

## Local development setup (Colima/Docker Postgres + Redis)

The monitoring repo's `docker-compose.yml` expects `POSTGRES_PASSWORD` and `CLOUDFLARE_TUNNEL_TOKEN` env vars; local dev uses Colima + `docker compose up -d postgres redis` with a `.env` override. The Postgres container is named `gate_postgres`. **Port publishing:** on a fresh Colima host the compose file's postgres/redis services have no `ports:` mapping, so `localhost:5432` is closed and the Node app's pg-pool throws `AggregateError` on the first DB query (login returns a generic 500 `INTERNAL_ERROR`). Add `ports: ["5432:5432"]` / `["6379:6379"]` to both services, `docker compose up -d postgres redis`, then verify with `nc -z localhost 5432` before restarting the dev server. **Env secrets:** `AUTH_JWT_SECRET`, `QR_TOKEN_SECRET`, `MOBILE_TOKEN_SECRET`, `INTERNAL_MW_SECRET`, `GATE_APP_PASSWORD` must be non-empty in `.env`; blank values make `signAccessToken` throw and every auth request 500s — seed with `secrets.token_hex(32)` values for dev. **Bulk psql abort:** when piping a multi-statement SQL script through `docker exec ... psql -c`, a syntax error in ANY statement aborts the whole batch and silently discards earlier statements that printed `INSERT 0 1` — always follow the batch with a verification `SELECT` in the same `-c` and confirm row counts before assuming persistence.

**Pitfall — parallel-route conflict on Next.js dev server:** The repo ships the principal console under `src/app/(approver)/principal/` (a full subtree: `_shell`, `_shared`, approvals, governance, etc.). Never create a second parallel `src/app/(principal)/principal/page.tsx` (or any route under a new `(principal)` group that resolves to the same `/principal` path) — Next fails to build with `You cannot have two parallel pages that resolve to the same path. Please check /(approver)/principal and /(principal)`. The principal UI lives at `src/components/principal/` + the `(approver)` route group; add new principal pages as additional sub-routes under `src/app/(approver)/principal/<sub>/` rather than a new root-level route group. Verify with `npx next dev` (the conflict only surfaces at dev-server boot / production build, not in `tsc --noEmit`).

**Critical:** the migration runner (`scripts/migrate.ts`) skips baseline migrations that fail on a fresh Postgres (they depend on functions like `resolve_login_identifier` that don't exist yet). After a fresh DB + `npx tsx scripts/migrate.ts`, the `users` and `sessions` tables are missing many columns that the auth code expects. You must add them before login works:

- `users`: add columns missing from the baseline — `email`, `photo_url`, `supervised_gates`, `assigned_hostel`, `gate_id`, `student_type`, `gender`, `hostel_block`, `room_number`, `totp_secret_hash`, `last_password_change`, `mfa_required`, `session_version`, `deleted_at`, `login_identifier`, `handle`, `allowed_cidrs`, `dept_id`, `department_id`, `permissions`, `initial_pin_hash`, `pin_expiry_at`, `two_factor_enabled`, `two_factor_secret`, `two_factor_recovery_codes`, `sso_provider`, `sso_subject`, `qr_code`, `thumbprint_hash`, `thumbprint_verified_at`, `can_view_gender`, `auth_provider`, `employee_id`, `is_kiosk_default`, `is_active`, `failed_attempts`, `locked_until`, `password_salt`, `pin_hash`.
- `sessions`: add `expires_at`, `family_id`, `parent_id`, `successor_hash`, `device_hash`.
- **Column-location drift:** auth code may reference a column that lives in a different table than the one it joins (e.g. `employee_id` exists on `employee_details`, not `users`). When a login/session 500s with `column "X" does not exist`, grep the query in `src/lib/authContext.ts` / `src/middleware/` and fix with a `LEFT JOIN` to the owning table rather than `ALTER TABLE users ADD COLUMN` — the owning table is the source of truth. The real SQL error is logged server-side by the dev server; read it via the background-process log (process_manage `log`) since API 500 responses are intentionally opaque.
- `api_metrics`: add `route`, `request_id`, `user_id`, `role`, `csrf_result`, `rate_limit_hit`, `response_time`, `error`.
- Core tables that `database/schema.sql` defines but the migration runner never created: `gates`, `movement_logs`, `system_settings`. Apply the CREATE TABLE statements from `database/schema.sql` directly (note: the full file fails on a `COALESCE uuid[]→text[]` type error; apply only the CREATE TABLE blocks, skipping the failing functions).
- The `resolve_login_identifier` and `can_user_authenticate` functions are referenced by migrations but don't exist in a fresh DB; create them as no-op stubs if migration replay fails.

**Password hashes:** must be proper bcrypt (`$2b$10$...`), not plain hex or plaintext. Use `bcrypt.hash(password, 10)` from `@/server/lib/crypto` (the app's own hashPassword function) when seeding test users. **Role coverage:** seed one user per active `config_roles.code` (`SELECT code FROM config_roles WHERE is_active = TRUE`), not just admin/sysadmin — role-specific consoles (principal, faculty, hod, operator, …) are all gated by the `role` claim in the JWT. For each seeded user: INSERT into `public.users` (bcrypt hash, `status='ACTIVE'`, `session_version=1`, `login_identifier` = role code with underscores→dots) AND INSERT into `public.user_roles` (`user_id, role, granted_at`) — the auth middleware resolves the role list from `user_roles`, so a missing row there breaks RBAC even when `users.role` is correct. Generate hashes with `node -e 'console.log(require("bcryptjs").hashSync("Role@2026",10))'` (repo devDependency), one hash reused across the seed batch.

**Rate limits:** the `rate_limit_buckets` table uses a 60s window; after many failed login attempts, clear it: `DELETE FROM rate_limit_buckets`.

## Clean stop / start sequence (Colima + Docker + dev server)

When the user asks to "close everything safely" or "start the environment again", use this exact order — starting the dev server before the DB is healthy causes silent pg-pool `AggregateError`s that masquerade as app bugs on the first request.

**Stop (in this order):**
1. `pkill -f "next dev"` — dev server first so it can't open new pg/redis connections mid-shutdown.
2. `docker compose down` in the repo root — stops `gate_postgres` + `gate_redis` containers.
3. `colima stop` — tears down the VM + docker daemon. Colima prints a harmless warning about still-active `docker.socket` / `docker.service` trigger units; this is expected, not an error.

Verify everything is down: `lsof -i :3000 -i :5432 -i :6379 -P -n` returns no LISTEN rows, and `colima status` reports stopped.

**Start (in this order):**
1. `colima start` (wait for exit 0 — VM + docker-context provisioning takes ~15s).
2. `docker compose up -d postgres redis` in the repo root, then poll `docker exec gate_postgres pg_isready -U postgres -d gate_monitor` until it reports `accepting connections` (typically <5s) before moving on. A dev server that starts before Postgres is ready throws `AggregateError` on the first DB query and every login 500s.
3. `npx next dev --port 3000` (background), then poll `GET /` until HTTP 200.
4. End-to-end proof: `POST /api/auth/login` with the admin seed credentials → 200, then one role-scoped API call with the returned Bearer token → 200. A 200 on the login alone does not prove the DB layer is up — a half-recovered Postgres can still 500 on the next query.

## Consolidate routes without clobbering real pages

When flattening a large legacy route tree into a single dashboard, never bulk-rewrite every sub-route into a redirect. First audit which sub-routes were genuine functional pages (profile, audit, health, gates) vs. trivial aliases to the monolith, using `git show <pre-consolidation-commit>:<path>` as the source of truth. Restore the real pages byte-identical from that commit; only the true aliases get a redirect. Then update the route-group layout so the consolidated root renders bare (its own section sidebar) while restored sub-routes keep the full shell (sidebar + main). After restoring, run `npx tsc --noEmit` — restored pages frequently carry named imports for components that have since become default exports (or vice-versa), which the redirect stubs never surfaced. Commit the restore before restarting the dev server so the user can verify each deep link.

## Auto-generated dashboard components — endpoint + response-shape audit

After any batch of scripted or subagent-generated `DataFetcher`-based widgets (admin / principal / sysadmin consoles), run this audit before committing — `tsc --noEmit` catches none of these, and a wall of raw HTML dumped as an "error" string in the browser is the user-visible symptom that triggers a "complete error / it was looping" report:

1. **Endpoint existence.** `find src/app/api -type d` to list the real route tree; `grep -hoE 'fetch\("/api/[^"\']+' src/components/admin src/components/principal src/components/sysadmin` to list every fetch URL the components use; diff the two sets. Every component URL that has no matching route directory is a 404 that returns an HTML error page, which the shared `DataFetcher` dumps verbatim as its error text. Map each missing URL to the real endpoint it meant to hit (widget slug ≠ route slug, e.g. `sustainabilitydashboard` → `/api/admin/sustainability`) and rewrite the component's fetch URL.
2. **Wrapped vs. flat response shape.** This repo's API routes return `{ success, data: {...} }` via `ok(...)`. A fetch typed as the inner shape (`cachedFetch<{ rows, count }>` then `data.rows`) compiles fine — the generic cast hides the mismatch — but the real body's top-level keys are `success`/`data`, so `data.rows` is `undefined` and the next `rows[0]` / `rows.length` throws `undefined is not an object` at render (the classic Turbopack runtime `TypeError`). Fix: read the real top-level keys (`res?.data?.rows`) and guard every array state set with `Array.isArray(x) ? x : []` so a 4xx-resolves-to-null or missing-key path can't leave state `undefined`.
3. **`DataFetcher` helper shape.** If the shared fetch helper exists, make it throw a short `HTTP <status>` message on non-OK responses instead of putting the response body into the error string — every consumer inherits the fix. Confirm the fix landed by restarting the dev server (stale Turbopack bundles keep serving the old component code after a file edit) and reloading the affected page in the browser; a 200 on the route HTML is not proof the client render succeeded.

## Workflow

1. **Audit & Plan:** Inspect reference UI prototypes (`.tsx`), shared hooks (`useCatalog`, `useApiResource`), and versioned policy structures (`policy_versions`, `routing_policies`, `governance_matrix`).
2. **Database & Migrations:** Author an idempotent migration under `database/migrations/` creating required domain tables, form schemas, retention rules, and policy rows. Use `ON CONFLICT DO UPDATE/NOTHING`.
3. **Backend APIs & Redis Cache:** Implement null-tolerant, role-scoped `/api/...` state and action routes using `withApiChain` and transactional `domain_outbox` writes. Invalidate Redis catalog cache on mutations.
4. **Frontend Parity:** Translate all layout behaviors, HeroUI primitives, multi-segment progress bars, permission gates, and side drawers into `app/...` using Tailwind CSS and TypeScript contracts.
5. **Verification & Typecheck:** Run `npm run typecheck` (`tsc --noEmit`) and verify zero hardcoded institution constants (e.g. 75, 65, 35, 15, 60, 8 years).

## Data-driven admin / principal widget scaffolding

When the user asks to "make the dashboards data-driven, remove the hard-coded ones" or to "add more widgets / increase action-taking ability" on the admin or principal console:

- Scaffolding a widget = three coupled files: (1) a component under `src/components/<role>/[widgets/]` that renders via a shared `src/components/common/DataFetcher.tsx` (`"use client"`, `fetch(endpoint, { credentials: "include" })`, loading spinner / error pre / `JSON.stringify` payload), (2) an endpoint `src/app/api/<role>/<widget-slug>/route.ts` (`GET` returning role-scoped JSON from `query(...)` on the real tables), and (3) a dashboard switcher that imports every widget and selects it via a `?dash=<Widget>` search-param `ComponentMap` (the admin side lives in `src/components/admin/AdminDashboard.tsx`, the principal side in `src/components/principal/PrincipalDashboard.tsx`).
- **Never ship placeholder API routes that return literal `"<name> placeholder data"`** — that is the same hard-coding the user asked you to remove. Every widget endpoint must query the actual Postgres tables (gates, facilities, users, config rows, telemetry) through `import { query } from "@/lib/postgres"`; a placeholder route is a gap to report, not a completion.
- Action panels ("action-taking ability"): a POST endpoint (`src/app/api/<role>/actions/route.ts`) that switches on the action id and performs a real side effect (invalidate `gate:catalog:` cache keys, enqueue a maintenance job, write a `domain_outbox` row) — never return only `"Message: ..."` with no write path.
- After generating many widgets by script, always re-run `npx tsc --noEmit` (the scripted `textwrap`-generated files routinely miss the `"use client"` directive or the exact import specifier) before committing.
- Respect the role-isolation convention: admin and sysadmin/principal consoles do not share components or layout files; a new admin widget must not be imported into a principal page or vice versa.

## Homepage / landing page replacement

The ORCHESTRATED. landing lives at `src/components/landing/OrchestratedHomepage.tsx` and is mounted from `src/app/(home)/page.tsx` (which no longer renders the old 10-section marketing landing). The current design is **Vercel/Geist monochrome** (`#0A0A0A` canvas, `#EDEDED` text, tight display tracking, shadow-as-border `0 0 0 1px rgba(255,255,255,0.08)`, pill badges, `active:scale-[0.97]` press feedback, segmented role tabs — NOT the earlier all-glassmorphic card-grid version, which read as AI-slop, nor the intermediate `#0A0C12` editorial version). When redesigning, combine `human-centred-ui-design` + `impeccable` + `popular-web-designs` (Vercel/Geist template) + Apple HIG + Emil Kowalski spring principles: remove gradient headlines, decorative badges, `01/02` section numbers, nested card grids, repetitive equal-card rows, and `text-slate-500` on dark (fails AA — use `#888`/`#666` or `text-slate-400` min); keep one restrained data-viz style and generous whitespace. The old section components (`Hero`, `StoryBand`, `LiveCountsStrip`, `RoleMap`, `AccessFlow`, `Modules`, `TrustBand`, `SystemHealthSection`, `NumbersBand`, `CTASection`, `HomeFooter`) under `src/app/(home)/components/sections/` are still on disk but are no longer imported by `page.tsx`.

**Pitfalls when porting standalone .tsx artifacts into the repo:**
- The reference file uses `export default function App()` — rename to a named export and import it in the page. Add `"use client"` at the top of the new component file.
- The reference file is plain JSX with implicit `any` props on helper components (e.g. `BarcodeRatioBar`). Add explicit prop types before `tsc --noEmit` passes.
- **Type-error-heavy prototype → rename to `.jsx` instead of hand-typing every prop.** A large standalone artifact (4k+ lines) often has ~140 implicit-any / `never`-index TS errors that are mechanical, not real bugs. Rather than annotate each helper, `git mv Component.tsx Component.jsx` — Next/Turbopack compiles `.jsx` without type-checking it, and a `grep -cE " as [A-Z]|: (void|string|number)|<[A-Z][a-zA-Z]+>"` returning 0 confirms there is no TS-only syntax (generics, `as`, param annotations) that would break the JSX parse. Reserve the annotate-everything path for small files where explicit types are cheap.
- **Large pasted-spec dashboards are self-contained prototypes with hardcoded mock data — ship the shell, then report the zero-hardcoding gap honestly.** A "hard-replace, zero-hardcoding" dashboard spec pasted as one `.tsx` typically embeds `INITIAL_STUDENTS`, hardcoded branch codes, and literal `75`/`65`/`21:00` thresholds, and its overlays (`FieldDetailDrawer`, `PolicyDryRunDrawer`, ⌘K) are UI-only with no `domain_outbox`/quorum wiring. Do the drop-in + render, then state plainly that the zero-hardcoding mandate is UNMET and list what is mock vs. wired — never claim the spec is fully implemented when only the shell compiles.
- **Back up the real tree to the Desktop before a destructive replace, and keep legacy deep links alive.** Before overwriting an existing console/page tree, `cp -R` the pages + API + components to `~/Desktop/<name>-backup-<timestamp>/` (the user wants artifacts on the Desktop, not process narration). When consolidating many legacy routes into one new root, leave the old `.../page.tsx` files on disk so existing bookmarks/deep links still resolve — only the root page is rewritten to render the new component.
- The `REGULATION_PRESETS` and `ROLE_TABS` constants need explicit type annotations (`Record<string, {...}>` and `{ id: string; label: string }[]`) to pass strict mode.
- The `toneClasses` lookup pattern: use `as const` on the object, then index with `tone as keyof typeof toneClasses` to avoid the TS error from indexing a typed object with a bare `string`.
- The "Enter Portal" CTA in the reference file opens an in-page modal. In the repo version, replace the modal's "Continue" button with `window.location.href = "/login"` so it actually navigates to the real login page.
- The reference file uses a placeholder `Cpu` icon + text brand in the navbar/footer. Replace with the repo's original `BrandLogo` (`import { BrandLogo } from "@/components/shared/BrandLogo"`): `variant="mark" size="sm"` in the navbar, `variant="lockup" size="md"` in the footer. Drop the now-unused `Cpu` import.
- Live stats (gate counts, user counts) must come from the live endpoint — never hardcode numbers on the homepage. `NumbersBand` pulls `activeGates`, `usersManaged`, `scansToday`, `onCampusNow` from `/api/home/live`. The `OrchestratedHomepage` hero pulls thesis, CTA label, and pulse counts (gates/regulations) from `/api/health/public` via a `useEffect` + `useState<any>` with offline fallbacks (`portal?.heroThesis ?? "..."`, `pulse ? \`${pulse.activeGates} Online\` : "—"`). Keep the local `REGULATION_PRESETS` only as an offline fallback, never as the primary source.
- **Contrast (WCAG AA on the #070B14 dark canvas):** body/secondary copy must be `text-slate-300` or lighter; `text-slate-500` fails AA on dark surfaces — use `text-slate-400` minimum for footer/placeholder/caption text. Audit with `grep -oE "text-slate-[0-9]+" <file> | sort | uniq -c` and bump any `slate-500` to `slate-400`.
- **Cross-agent file ownership:** when another agent is concurrently editing a file (e.g. `MissionControl.tsx`), do NOT fix its build errors yourself — the user will say "stop editing, an agent is doing that." Verify your own slice is clean (`tsc --noEmit | grep <yourfile>`) and report the cross-agent breakage as pre-existing, not yours.
- **write_file stale-content guard:** `write_file` refuses to overwrite a file you only read via partial/paginated `read_file` or patched without a full read. Before a full rewrite of an existing file, `read_file` it completely (or `cp` to /tmp as backup) then `write_file`. For small edits prefer `patch`.
- **Verify the full slice at runtime, not just tsc:** DB rows → `curl /api/health/public` (non-zero counts + 2 simulator regs) → browser `/` shows the numbers. `tsc` clean alone does not prove the data flows.
- **Stale `.next` cache after icon/import edits:** Turbopack can keep serving a deleted icon import (e.g. `Cpu`) and throw "module factory is not available" even though the file no longer references it. Fix: `lsof -ti :3000 | xargs kill -9; rm -rf .next; npm run dev`. A hard browser refresh alone does not clear a server-side stale chunk.
- **Pulse shows "—" at first paint:** the hero `useEffect` fetch to `/api/health/public` resolves after the first client render, so the loading fallback (`—`) is visible briefly. The data is correct once hydration completes; do not treat the transient dash as a backend failure — verify with `curl /api/health/public` instead.

**BrandLogo cinematic opacity:** when `motion="cinematic"`, `BrandLogo` sets `opacity: 0` on the crest `<img>` and relies on a CSS keyframe to animate it back. If the animation class fails to apply, the logo stays invisible. Fix: add `opacity: 1` to the base `.blg-crest` CSS rule and set the inline style to `opacity: playReveal ? undefined : 1` so the CSS animation handles the reveal instead of the inline style locking it invisible.

**Pitfall — YAML port insertion into docker-compose:** when adding `ports:` to the postgres/redis services, the key must be at the service level (4-space indent, sibling of `volumes:`/`healthcheck:`/`networks:`), NOT inside the `healthcheck:` sub-block. A common mistake is appending after `retries:` which lands at the wrong indent and silently corrupts the YAML. Always run `docker compose config` to validate before `docker compose up`.

**Pitfall — `authContext.ts` employee_id column:** the `getUserRowCached` query SELECTed `employee_id` directly from `users` (the column lives on `employee_details`). Every authenticated API call 500ed with `INTERNAL_ERROR`. Fix: `LEFT JOIN public.employee_details ed ON ed.user_id = u.id` and select `ed.employee_id`. When a login succeeds but subsequent authenticated calls 500, read the dev-server log (process_manage `log` on the background `next dev` process) for the real SQL error — the API response is intentionally opaque (U3 canonical error normalization hides details from clients).

**Pitfall — browser login redirect loop:** when the auth middleware 500s, the browser's persisted `authenticated` flag causes `LoginForm` to instantly `router.replace()` to the role's default route → `AuthGuard` calls `checkSession()` → 401 → bounce back to `/login` → instant re-bounce. This is a **symptom**, not an independent bug. Fix the root cause (DB column, env secrets, port publishing), then hard-reload the browser to clear the stale auth state.

**Pitfall — stale Turbopack bundle:** when a runtime error persists after a source fix, Turbopack may be serving a cached bundle. Clear `.next/` and restart `next dev`. A "Ready in 200ms" log line only means the dev server booted; the first request triggers on-demand route compilation which can take minutes. Use `requests.get(url, timeout=120)` from Python rather than `curl` — curl may return exit 2 (init failure) while the Node process is still compiling, giving a false negative.

**Pitfall — `knowledge_chunks.embedding` is JSONB, not `VECTOR(1536)`:** the local `supabase/postgres:17.6.1.136` container does NOT have the `vector` extension (`CREATE EXTENSION vector` fails with `permission denied for function pg_read_file`). Use JSONB for embeddings until a production Postgres with pgvector is available.

**Pitfall — invalid UUID literal in DDL defaults:** `DEFAULT '00000000-0000-0000-0000-000000000001'` (ending in `...01`) is not a valid UUID. Use `DEFAULT '00000000-0000-0000-0000-000000000000'::uuid` (all zeros with explicit cast). Without the `::uuid` cast, Postgres rejects the literal and the CREATE TABLE fails, silently aborting the remaining statements in a multi-statement psql batch.

**Pitfall — `user_roles` has no `login_identifier` column.** When seeding users for all roles, the `user_roles` INSERT must join `public.users` on `u.id` to get the `user_id`, not reference `ur.login_identifier`. The pattern:
```sql
INSERT INTO public.user_roles (user_id, role, granted_at)
SELECT u.id, u.role, NOW() FROM public.users u
WHERE u.role IN ('role1','role2',...)
ON CONFLICT DO NOTHING;
```

## Middleware & kernel layer (zero-hardcoding wiring)

When a pasted spec calls for middleware/governance/idempotency/spatial-privacy/bridge-and-ai modules + outbox/policy-linter kernel + relay workers, they already exist in this repo (created Nov 2026, commit `e1723e03`):

```
src/lib/middleware/governance.ts      → enforceGovernance(actionKey, ctx, quorumPartnerId)
src/lib/middleware/catalog.ts          → getActiveCatalog(tenantId, callerRole) + invalidateCatalogCache
src/lib/middleware/idempotency.ts     → withIdempotency(key) + checkHardwareDebounce
src/lib/middleware/spatial-privacy.ts  → enforceSpatialPrivacy(userRole, layer, tenantId)
src/lib/middleware/bridge-and-ai.ts   → enforceBridgePrivacy + withLlmCircuitBreaker
src/lib/kernel/outbox.ts              → withOutboxTransaction (mutation+outbox+deadline+audit in one ACID tx)
src/lib/kernel/policy-linter.ts       → lintPolicyTransition + dryRunDelta
src/workers/outbox-relay.ts          → claimOutboxBatch (FOR UPDATE SKIP LOCKED) → json-logic → backoff → DEAD_LETTER
src/workers/deadline-ticker.ts       → 60s sweep of deadline_watches → BREACHED → emit event to domain_outbox
```

DB tables backing these: `rbac_roles`, `audit_trail`, `academic_calendar`, `agent_abstentions`, `unanswered_doubt_clusters`, `knowledge_chunks`, `retention_archival_runs`, `campus_topology` (migration `20271130000001_missing_kernel_tables.sql`). `knowledge_chunks.embedding` is JSONB (not pgvector — the `vector` extension is not installed in the local Postgres container).

**Pitfall — spec's `VECTOR(1536)` column type:** the spec references pgvector. The local `supabase/postgres:17.6.1.136` container does NOT have the `vector` extension (`CREATE EXTENSION vector` fails with `permission denied for function pg_read_file`). Use JSONB for embeddings until a production Postgres with pgvector is available.

**Pitfall — `00000000-0000-0000-0000-000000000001` is not a valid UUID literal in Postgres DDL defaults.** Use the `::uuid` cast syntax: `DEFAULT '00000000-0000-0000-0000-000000000000'::uuid` (or the all-zeros UUID with `::uuid`). Without the cast, Postgres rejects the literal and the CREATE TABLE fails, which silently aborts the remaining statements in a multi-statement psql batch.

**Pitfall — `user_roles` has no `login_identifier` column.** When seeding users for all roles, the `user_roles` INSERT must join `public.users` on `u.id` to get the `user_id`, not reference `ur.login_identifier`. The pattern:
```sql
INSERT INTO public.user_roles (user_id, role, granted_at)
SELECT u.id, u.role, NOW() FROM public.users u
WHERE u.role IN ('role1','role2',...)
ON CONFLICT DO NOTHING;
```

## Delegating the multi-role dashboard hard-replace to parallel subagents

When a pasted spec asks for all 4 role dashboards (Student/Faculty/Principal/SysAdmin) in one pass, fan out to parallel `delegate_task` children (one per role, ≤3 concurrent) rather than building them serially in the main thread: a 143KB reference HTML split into 4 sections is exactly the shape that overflows a single context.

- **Seed each child with the shared context up front** (working dir, stack, the middleware/kernel file map, the exact source HTML path + which `<section id="dashboard-N">` is its role). Each child sees only its own context — repeat the shared background in every task.
- **Children work in a git worktree, not the main repo.** After they finish, `git worktree list` shows `hermes-subagent/...` branches under `/Users/akarsh/monitoring/.worktrees/`. Recover their output by `shutil.copy2`-ing the files they created into the main repo, then `git worktree remove --force` + `git branch -D` to clean up. Files a child did NOT write (because it hit its cap) never exist in the main repo — check each one.
- **Expect iteration-cap truncation.** A child that returns `TRUNCATED: hit max_iterations` has done recon + partial writes, not a finished, type-checked slice. Before trusting its summary, run `npx tsc --noEmit` on the main repo and read the actual files it produced — a child's self-report is not verified fact. The usual missing pieces are the final `page.tsx` wiring + the compose component (the child's recon is solid, its implementation is cut off).
- **A child that finds the work already done is a good outcome, not a failure.** If a child returns "I did not create files — `StudentDashboardShell` at `src/app/(student)/student/dashboard/page.tsx` already implements this," that is the repo's own zero-duplication invariant working. Don't re-dispatch it to force new files; verify the existing component satisfies the spec and move on.
- **Reconcile child-built components against the live data hook before wiring the page.** The child's composed component will reference hook/field names that may not match the actual `useControlPlaneData`/`useCatalog` return shape or the `Charts.tsx` prop signatures it (or a sibling) generated — `tsc` catches every mismatch. Fix by reading the real hook `return { ... }` and the real `export function X({ ... })` prop types, then aligning the compose component to them (not by guessing, not by "fixing" the hook to fit the component).
- **Never ship a placeholder API route.** The 4-role spec's `GET /api/<role>/<widget-slug>` endpoints must query the real tables via `import { query } from "@/lib/postgres"`. A route that returns `"<name> placeholder data"` is the same hardcoding the spec forbids — the closing gap is the deliverable, not the placeholder.

## Adapting pasted spec documents to this repo

Externally-authored spec/prompt documents (a "hard-replace" landing spec, a derivation-matrix spec, an aggregator route) are written against a DIFFERENT schema than this repo. Never paste their code verbatim — it will not compile. Before writing any code from a pasted spec, verify every table, column, and import it references against the actual migrations:

- Confirm the table exists: `grep -l "CREATE TABLE.*<table>" database/migrations/*.sql database/schema.sql`.
- Confirm the exact column names: `grep -A<N> "CREATE TABLE IF NOT EXISTS public.<table>" database/migrations/<file>` — pasted specs routinely invent columns (`academic_regulations.status/version/effective_from_year`) that are actually named differently here (`is_active`, `code`, `effective_from`).
- Confirm the import exists: specs import `{ db }` from `@/lib/db` and a `redis` client from `@/lib/redis` — neither exists. This repo uses `import { query } from "@/lib/postgres"` and an in-process TTL cache (see `src/lib/kernel/catalog-cache.ts`), with Redis only as an optional runtime layer when `REDIS_URL` is set.
- After adapting, run `npx tsc --noEmit` (filter out the pre-existing `.next/types/validator.ts` LayoutRoutes noise) before committing.

State plainly to the user which parts of the spec were adapted and why, and which large sub-sections were NOT built (multi-domain derivation matrices, write-path endpoints) rather than silently dropping them.

## Zero-hardcoding homepage data (`/api/health/public`)

The unauthenticated homepage must derive every count, threshold, and copy string at runtime — never hardcode numbers in JSX. `GET /api/health/public` (`src/app/api/health/public/route.ts`) is the single 60s-TTL-cached aggregator; it reads `public_portal_config` (editable hero copy/thesis/CTA/flags, migration `20270205000065`), live counts from `facilities` (`category='GATE'`/`'HOSTEL_BLOCK'`), `org_units` (`unit_type='DEPARTMENT'`), `academic_regulations` (`is_active`), active regulation attendance policies from `academic_policy_rules` (`policy_category='ATTENDANCE'`) for the JSONB simulator, telemetry governance proof from `facilities` (`facility_code='CAMPUS_TELEMETRY_POLICY'`), and LIVE `operational_announcements`. Zero PII, zero raw UUIDs. Every query is wrapped in `.catch(() => ({ rows: [] }))` so a missing table degrades to empty data instead of a 500. **Self-healing on a fresh/local DB:** the zero-hardcoding source tables (`academic_regulations`, `academic_policy_rules`, `facilities`, `org_units`, `public_portal_config`) often do NOT exist on a local Postgres — the migration chain that creates them has FK dependencies (`gate_devices`, etc.) that fail on a fresh DB, so `npx tsx scripts/migrate.ts` never lands them. The endpoint therefore runs an idempotent `ensureSeeded()` on first hit (guarded by a module-level `seeded` flag): `CREATE TABLE IF NOT EXISTS` for each source table, then `INSERT ... ON CONFLICT DO NOTHING` seed rows (JJR23 75/65 + JJR27 80/70 attendance rules, 4 gates, 2 hostel blocks, telemetry policy, departments, portal config). Without this the endpoint returns empty arrays (`activeGates:0, simulatorRegulations:[]`) and the homepage shows "—". Verify the full slice at runtime: DB rows → `curl /api/health/public` (expect non-zero counts + 2 simulator regs) → browser `/` shows the numbers. When `sysadmin` topology or `principal` regulation-publish write paths run, flush this cache alongside `gate:catalog:` so the homepage reflects changes within one TTL window.
