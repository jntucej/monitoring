# Gate Monitor — Role & User-Manual Documentation

> **Phase 1 (this tree).** Repo-derived, text-only. Every claim cites a source
> `file:line` / migration / test id, or is labelled `UNVERIFIED`. No screenshots,
> no live-UI verification, no production mutation.

## Boundary: Phase 1 vs Phase 2

| | Phase 1 (this tree) | Phase 2 (deferred) |
|---|---|---|
| Scope | Static repo + live-DB schema facts | Live UI workflows, screenshots, negative-authz against a running app |
| Done here? | **Yes** | **No** — see `verification/PHASE-2-VERIFICATION-PLAN.md` |
| Evidence | source path:line, migration, test id | controlled test accounts, generated data, captured UI |

Phase 2 must not be claimed from Phase 1. A route guard or nav item is **not**
proof of backend authorization; a `VERIFIED` label here is an *evidence state*,
separate from *lifecycle* (`ACTIVE/CONTEXT/ALIAS/…`).

## Tree

| File | Purpose |
|---|---|
| `CANONICAL-ROLE-REGISTER.md` | One row per each of the 41 `roles.ts` keys: lifecycle, classification, evidence |
| `ROLE-LIFECYCLE-AND-ALIAS-MAP.md` | Consolidations & aliases: warden→principal, hostel→hostel_manager, chief_warden context, parent↔guardian, read_only_learner→learner |
| `SOURCE-EVIDENCE-INDEX.md` | Audit trail: each reconciled claim → exact source / migration / test |
| `IMPLEMENTATION-GAPS.md` | Confirmed gaps (no committee console, API-only desks, SSO mock, broken LLM, WebAuthn RP-id) |
| `DECISIONS-REQUIRED.md` | Consolidated institutional decision list (not code) |
| `verification/PHASE-2-VERIFICATION-PLAN.md` | Deferred live-UI + negative-authz verification checklist |
| `ROLE-MODEL-AND-AUTHZ-DESIGN.md` | Recommended RBAC/ABAC/SoD model (design guidance, not implemented-control claims) |

## Source-of-truth anchors (reconciled 2026-12-18, HEAD `c2cae7931`)

- Role keys: `src/lib/roles.ts` (41 keys)
- Live CHECK: `users_role_check` (40 values, no `warden`; includes `learner`) via
  `scripts/apply-role-registry-end-state.sh` → `20280102000001_role_registry_final_end_state.sql`
- Registry: `public.config_roles_registry` (40 rows, 39 active + `warden` inactive)
- Per-role playbooks: `docs/roles/*.md` (this tree complements, not duplicates, them)
- Role configs / capability DSL: `src/config/roles/*.ts`
- Grant surface: `POST /api/admin/users/[id]/roles` (`ALL_ROLES` includes all T0 + `learner`)
