# Identity & Workspace Architecture — Rollback Plan

## Phase B schema (user_assignments, appointments, teaching_assignments,
## organizational_memberships, workspace_preferences)
- Tables are additive and RLS-gated to `gate_app`. Rollback: drop tables in
  reverse order; restore `users.role`/`user_roles` as sole source of truth.
- Backfill is idempotent (ON CONFLICT DO NOTHING); safe to re-run.
- Remove migration file `database/migrations/20281225000001_identity_assignments.sql`
  and the corresponding `schema_migrations` row.

## Phase C APIs
- `/api/me/workspaces`, `/api/me/active-context` (GET/PATCH). Remove routes
  under `src/app/api/me/workspaces` and `src/app/api/me/active-context`.
- Revert `src/lib/identity/workspace-resolver.ts` (no other consumers yet).

## Phase D UI
- Remove `src/components/identity/WorkspaceSwitcher.tsx` and its shell wiring.

## Principle
- Backend remains authoritative for authorization throughout. Frontend switcher
  is a projection only; removing it never widens permissions.
