# Architecture Overview — Gate Monitor

## Application Architecture
Gate Monitor is a full-stack Next.js 16.4.6 application using the App Router architecture. The frontend (`src/app/`) renders UI pages and API endpoints via route handlers (`src/app/api/*/route.ts`). The backend data store is PostgreSQL 17 with Row-Level Security enforced at the database level. A Node.js worker (`worker/index.mjs`) runs 36 scheduled jobs (retention, backup, monitoring) and an ops-agent (`worker/ops-agent.mjs`).

## Frontend Layer
- **Pages:** `/app/(student)`, `/app/(sysadmin)`, `/app/(operator)`, `/app/operator`, `/app/admin`, `/app/faculty`, etc.
- **Layouts:** Parent shells per role group, providing role-aware navigation and header/footer.
- **Components:** `src/components/` — 95 components reported with zero importers (UNWIRED-UI.md).
- **Forms:** Zod schemas for validation; controlled components across `/admin/`, `/faculty/`, `/student/`.
- **Access Control:** `AuthGuard` using `allowedRoles` from YAML config + server-side `withAuthorization` middleware.

## Backend Layer
- **API Endpoints:** ~800 route handlers under `src/app/api/`. Each gate has `withAuthorization`/`withAdminMutation` wrapping.
- **Authorization Middleware:** `src/middleware/authorization.ts` — checks `requiredRole`/`requiredPermission` + RLS.
- **Database Abstraction:** Direct Postgres queries via `query()` and `from(...)` (Supabase SDK not used; custom migrations).
- **RLS Policies:** `NOBYPASSRLS` role; `users.role` CHECK constraint validates role keys against `config_roles_registry`.

## Data Model
- **Users Table:** `public.users` — columns: `id`, `email`, `password_hash`, `role`, `unique_id`, `residential_status`, `guardian_id`, `hostel_block`, `hostel_room`, `deleted_at`.
- **Roles Table:** `public.config_roles_registry` — `code`, `display`, `tier`, `is_privileged`, `is_super`, `is_active`.
- **Additional Tables:** `students`, `faculty`, `staff`, `mess`, `gate_passes`, `attendance_daily`, `requests`, `policy_drafts`, `backups`, `migrations`.
- **Indexes & Triggers:** 437 migration files span schema evolution — baseline, security RLS hardening, role registry, attendance fixes, audit trails, session cleanup.

## Authentication Model
- **OIDC Providers:** Google OpenID Connect (primary); Keycloak institutional realm (planned, not live).
- **AUTH_MODE:** `mock` by default, protected by live-switch guard (4 env vars: `ENABLE_MOCK_ANALYTICS`, `NEXT_PUBLIC_MOCK_ANALYTICS`, `NEXT_PUBLIC_WS_MOCK`, `NEXT_PUBLIC_ALLOW_MOCK_WS`).
- **JWT Tokens:** `verifyIdToken` uses JWKS + issuer + audience + nonce + email_verified verification chain.
- **SSO Group Mapping:** Not yet wired (PLANNED/MOCK/PROTOTYPE).

## Authorization Model
- **Token Flow:** Bearer JWT from OIDC / SSO → `Authorization: Bearer <token>` header.
- **Route Guard:** `AuthGuard` on Next.js App Router pages uses `allowedRoles` per role group: `(student)`, `(sysadmin)`, `(family)`, `(ops)`, `(person)`.
- **API Guard:** `withAuthorization(handler, {requiredRole|requiredPermission})` on every route handler — enforced server-side regardless of UI visibility.
- **Fail-Closed vs Fail-Open:** Security caps (`security`) deny if absent; UX caps (`ux`) only affect presentation affordance.
- **Two-Person Quorum:** `principal` + `dean`/`sysadmin` for `principal.emergency.command`, `principal.class.confirm.on_behalf`.

## Infrastructure
- **Reverse Proxy:** Caddy with Cloudflare Tunnel (`cloudflared`).
- **Docker Compose:** `docker-compose.yml` + `docker-compose.dev.yml`.
- **Worker Services:** 36 jobs in `worker/jobs/` (retention, offsite backup, disk/memory watchdog).
- **Backup & Recovery:** `backup-crypto-v2.js`, `verify-hdd-backup.sh`, `sync-cold-backup.sh`, `log-ship.sh`.
- **CI/CD:** GitHub Actions with pre-commit hooks; automated deployment verification (`deploy-verify.sh`, `gate-s5-*` scripts).
- **Monitoring:** Prometheus + Alertmanager; metrics exported via `metricsMiddleware`.
