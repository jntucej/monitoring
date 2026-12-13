# College Identity & Access Management — Implementation Plan

**Module:** `/identity` (pages) + `/api/v1/identity` (contracts)
**Repo:** `/Users/akarsh/monitoring` (existing Next.js 16.4.6 project)
**Mode:** `AUTH_MODE=mock` — no real Google/Keycloak credentials, no production infra.

## Verified stack (from package.json)
- Next.js `^16.4.6`, React `^19.3.1`, Tailwind `^4`, HeroUI `@heroui/react ^3.2.8`
- Zod `^4.6.7`, Vitest `^2.1.9`, Zustand `^5.0.15` (existing state convention)
- Supabase-js present but the app uses raw `pg` (`src/lib/postgres.ts`) + a Supabase-shaped query builder
- Existing response envelope: `ok(...)` / `err(code,msg,status)` from `src/lib/api-response.ts`
- Existing auth: `withAuthorization` (`src/middleware/authorization`), `AuthContext` (`src/lib/authContext.ts`)
- Existing API orchestrator: `withApiChain` (`src/lib/api-chain.ts`)
- Existing roles: lowercase `ROLES` registry (`src/lib/roles.ts`) — must NOT be redefined

## Non-negotiable constraints honored
1. No new UI framework. Use existing HeroUI + Tailwind tokens.
2. No new state library. Use Zustand (already in use) + a typed domain-event service.
3. No schema changes to existing tables. Identity tables are NEW (migration proposal, not applied).
4. No real Google secrets in the frontend. Mock provider only.
5. All mutations share application services + repositories (no per-endpoint hardcoding).
6. Event-driven reactive UI: every mutation emits a typed domain event; stores subscribe and re-render.

## Phase breakdown

### Phase 1 — Domain layer (`src/lib/identity/`)
- `types.ts` — entities (InstitutionalUser, ExternalIdentity, Role, Permission, IdentityProvider, IdentitySession, AuditEvent, ImportBatch, IdentityEvent)
- `events.ts` — typed domain-event union + EventEmitter-ish bus + `publish`
- `schemas.ts` — Zod request/response schemas (shared with API layer)
- `services/` — user, role, provider, session, import, audit, dashboard services
- `repositories/` — interfaces + mock implementations (in-memory, seeded, deterministic)
- `mock-data.ts` — deterministic seed dataset (students/faculty/staff/admin, mixed statuses, linked/unlinked)
- `scenarios.ts` — 12 mock scenarios (login success/failure, import, provider failure, etc.)

### Phase 2 — API layer (`src/app/api/v1/identity/...`)
All endpoints from the spec, returning the `{ success, data, meta:{ requestId } }` envelope, wired to shared services (not hardcoded).

### Phase 3 — Presentation layer (`src/app/(admin)/identity/...`)
- Shell: `IdentityShell`, `IdentitySidebar`, `IdentityHeader`, breadcrumbs
- Pages: overview, users, users/[id], provisioning, imports, roles, roles/[id], providers, sso, sessions, audit, settings
- Reusable components from the spec list

### Phase 4 — Reactive wiring
- Zustand `identityStore` subscribes to domain events
- Optimistic updates + rollback on API failure
- Toasts, loading/error/empty states

### Phase 5 — Tests + docs
- Vitest: event bus, services, schema validation, a couple of API routes
- `docs/identity/` — module doc + migration proposal + security notes

## Files to create (approx. 60 files)
Will be built in 5 commits, one per phase. No deletions of existing code.
