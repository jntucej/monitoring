# Role Lifecycle & Alias Map

Authoritative consolidations and aliases in the Gate Monitor role model.
"Authoritative" = enforced in code/DB. "Inert" = recognized as data-layer
compatibility but not read by any authorization path.

## Consolidations & removals

### `warden` → `principal` (REMOVED, authoritative)
- Removed 2026-11; hostel-management responsibilities consolidated into
  `principal` (hostel authority expressed via the `chief_warden` role context).
- `database/migrations/20261125000001_warden_principal_consolidation.sql`:
  sets `config_roles_registry.warden.is_active=FALSE`, drops `warden` from the
  `users.role` CHECK, re-points the live warden account to
  `principal`/`hostel_manager`.
- `src/lib/roles.ts`: no `ROLES.WARDEN` key (comment documents the removal).
- Live state (2026-12-18): `users_role_check` does NOT include `warden`;
  `SELECT count(*) FROM users WHERE role='warden'` → 0.
- Status: **authoritative removal.** No new assignment possible; historical
  audit rows retained (not purged).

### `hostel` → `hostel_manager` (ALIAS, inert)
- `hostel` is a legacy re-export of `hostel_manager` kept for
  approver-surface compatibility.
- `ROLES.HOSTEL` is declared in `src/lib/roles.ts` but has **zero app-code
  consumers** (`grep -rn "ROLES.HOSTEL" src/` → none); no grant path resolves
  `hostel` to `hostel_manager` capabilities.
- Live: registry row `hostel` is `is_active=TRUE` (data-layer compat), but
  `SELECT count(*) FROM users WHERE role='hostel'` → 0.
- Status: **inert alias.** Adds no privilege; safe to keep; do **not** wire
  capabilities to it.

## Contexts (not separate users)

### `chief_warden` — role context on `principal`
- `chief_warden` is a `CONTEXT`, not an assignable user role: it is an
  authority mode attached to a `principal` user for hostel responsibilities.
- Audit logs record `role_context='chief_warden'` separately from
  `user_role=principal`.
- Activation must be server-authorized, audited, and revocable; it must not
  let a user self-select the context to escalate.
- Status: **context** (authoritative as a concept; activation path
  `UNVERIFIED` in this pass — see DECISIONS-REQUIRED item on chief_warden
  audience).

## Reuse relationships

### `parent` ↔ `guardian` (presentation reuse, not alias)
- `parent` and `guardian` are **separate assignable keys**.
- `src/config/roles/parent.ts` spreads `GUARDIAN_CONFIG` (presentation/
  dashboard/nav reuse only): `export const PARENT_CONFIG = { ...GUARDIAN_CONFIG, id: "parent", ... }`.
- Authorization is **not** spread — grants are enforced per-user via
  `withAuthorization()` against the user's own role value; record scope still
  enforces the actual family link (`student_details.guardian_id`).
- Reuse adds zero capabilities; it does not broaden data visibility.
- Status: **canonical RBAC** × 2, with a documented presentation-layer reuse.

### `read_only_learner` → `learner` (seed-list entry resolved)
- The seed list named a "Read-only learner" role that did not exist as of
  the 2026-12-17 manifest (open-question #1 in `07-gaps`).
- **Resolved** by option (a): a real `learner` key now exists —
  `ROLES.LEARNER` (`src/lib/roles.ts` line 23), `src/config/roles/learner.ts`
  (view-only caps), and migration `20280102000001` (registry row + CHECK
  value + `config_sso_role_mapping`).
- The unindexed `read_only_learner.yaml` now documents `learner` and
  preserves the historical UNKNOWN record.
- Status: **ACTIVE, view-only.**

## Inert vs authoritative — summary

| Key | Type | Enforced by | Inert? |
|---|---|---|---|
| warden | REMOVED | CHECK + inactive registry row + 0 holders | no — hard block |
| hostel | ALIAS | registry row only; no code reads ROLES.HOSTEL | **yes** |
| chief_warden | CONTEXT | audit context on principal; activation unverified | activation path open |
| parent / guardian | CANONICAL ×2 | separate keys + family-scope enforcement | no |
| learner | CANONICAL | CHECK + registry + learner caps | no |
