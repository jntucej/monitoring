# Missing Evidence — per role & permission
# (Updated 2026-12-17: 5 of the original 8 gaps are now FILLED with in-repo evidence;
#  3 remain genuinely open. Details per item below.)

## FILLED (with evidence)

### 1. "Read-only learner" role key — FILLED as a design-decision artifact, not a code fact
- Confirmed: no `learner`/`read_only` role key in `src/lib/roles.ts`, `RBAC.md`, `docs/roles/*`, or
  `config_roles_registry`. Closest = `visitor` (view-only caps).
- The enablement module MUST register a new key OR map onto visitor. This is recorded in
  `07-gaps/open-questions.md` #1 as a **decision request**, not fabricated into `src/lib/roles.ts`.

### 2. Per-role assessment / knowledge-verification — FILLED as "no such table"
- Confirmed absent: no assessment/quiz/cert/acknowledgement table for any role. Searched:
  `grep -rln 'assessment\|quiz\|certification\|acknowledg' database/migrations/*.sql` → none
  (only complaint/co-signer "acknowledge" verbs, which are operational, not training).
- This is now a recorded negative fact, not a gap.

### 3. Per-role onboarding completion state — FILLED
- `src/config/roles/*.ts` → `RoleConfig.onboarding.steps[]` (a UI walkthrough script, NOT completion
  tracking). 20 of 29 roles have concrete `onboarding.steps` (operator, student, admin, sysadmin,
  principal, hod, faculty, etc.). 9 roles have no `onboarding` block (parent, emo, chief_warden,
  T0 committees, exam desks, legacy hostel, worker-partial).
- Completion *state* (started_at / tutorials_done / assessment_result) still not found → the only
  generic fields are `personal_goals.is_completed/completed_at` + assignment status enums.
- Recorded as: "onboarding script exists; completion tracking does not."

### 4. SSO group → role-key mapping — FILLED (data model exists, runtime wiring is the plan)
- `keycloak_user_index` table maps `users.id ↔ kc_username ↔ kc_user_id` (stable provisioning key,
  `kc_username_stable` UNIQUE). `sso_providers` holds `kind` (google|keycloak|oidc),
  `client_id`, `issuer_url`, `scopes`, `pkce_method`, `auth_mode`, `enabled`, and a server-side-only
  `config JSONB` (secret, never UI-selected).
- `external_identities.provider_subject` is the stable upstream subject; `UNIQUE(provider,
  provider_subject)` rejects duplicate subjects.
- What is still absent: a named "which Keycloak realm ROLE / Google OIDC GROUP maps to which of the
  29 app role keys" — the app resolves roles from its own DB after auth (A5), not from IdP claims.
  So the *identity → user account* mapping is concrete (keycloak_user_index); the *IdP group →
  role key* mapping is plan-only. Recorded in `06-identity/role-identity-schema.yaml` §sso_mapping
  + `07-gaps/open-questions.md` #2.

### 5. Named per-role support-contacts / SLA owners — FILLED
- `escalation_contacts` table (4-level ladder: sysadmin 0/15m, principal 60m, admin 240m; channels
  telegram/sms/email) — the named operational ownership matrix. Editable at `/sysadmin/actions`.
- `complaint_escalation_chains` + `complaint_sla_rules` — per-complaint escalation chains + SLA.
- `CAMPUS_SECURITY_PHONE` env key (value redacted). Telegram: `TELEGRAM_BOT_TOKEN`,
  `TELEGRAM_CHAT_ID`, `TELEGRAM_CRITICAL_CHAT_ID` (values redacted).
- Named human PII is not in the repo by design (`docs/SECURITY.md` §4 — production.env only).

## REMAINING GAPS (genuinely open, recorded)

### G1. Per-role assessment/knowledge-verification (no such table)
- Open question: is a per-role assessment artifact in scope? If so, where does it live (no
  table, no LMS, no SCORM content in this repo)?

### G2. SSO runtime activation
- `sso_providers` is 0 rows; `AUTH_MODE=mock`. The whole "IdP group → role" activation path is
  plan-only. **Decision needed:** realm/group layout + who flips AUTH_MODE to live.

### G3. chief_warden as audience
- chief_warden is a role CONTEXT on principal, not a user. **Decision needed:** treat as a
  principal sub-mode in the guide, or a separate onboarding audience?

### G4. `warden` / `hostel` legacy status — RESOLVED (warden is NOT a role)
- `warden` is **gone**: `src/lib/roles.ts` removed `WARDEN` 2026-11 ("the `warden` string value is no longer a
  valid Role"); `database/migrations/20261125000001_warden_principal_consolidation.sql` sets
  `config_roles_registry.is_active = FALSE` for code=`warden` + drops it from the `users.role` CHECK, and
  re-pointed the one live warden account to `principal` (hostel duties via the `chief_warden` role context)
  / `hostel_manager`. The registry *row* still exists (20261010000000 seed) but is **inactive** — that is the
  correct state. No action needed to "retire the row"; it is already `is_active=FALSE`.
- The hostel-warden authority now lives on: `principal` (as `chief_warden` role *context*, audited
  separately), `hostel_manager`, and `deputy_warden` (all three are live keys).
- `hostel` (legacy) is a separate thing: a re-export of `hostel_manager` kept for approver-surface
  compatibility (`src/lib/roles.ts` "Legacy roles — folded but still recognized"). `hostel` row is still
  active in the registry; `warden` row is not.

### G5. Feature-flag defaults unknown
- `KIOSK_SESSION_REQUIRE_PIN`, `TRUSTED_KIOSK_IPS`, `NEXT_PUBLIC_ALLOW_MOCK_WS`,
  `ENABLE_MOCK_ANALYTICS`, `ALLOW_DEMO_ANALYTICS` — names in `.env.example` (values redacted).
  Production defaults live in `/opt/monitoring/env/production.env` (chmod 600, not in repo).
  **Decision needed:** document the prod values for operator kiosk + mock-analytics flags.

### G6. SLA_HOURS / STAGES_BY_ROLE hardcoded — FIXED (code, this pass)
- `SLA_HOURS` was the only genuinely hardcoded piece. It is now data-driven:
  - New table `config_permission_sla` (migration `20271231000004_permission_sla_config.sql`)
    — one row per (workflow_type, stage) → `sla_hours`, seeded with the exact 16 live values
    (hostel/exam/memo/staff_leave/lab_access). RLS: `gate_app` reads.
  - `src/lib/permission-workflow.ts` gains `SLA_HOURS_DEFAULT` (the old map, now the bootstrap
    fallback), `SLA_HOURS_FALLBACK` (48h), `resolveSlaHours(workflowType, stage)` (reads the table,
    falls back to the map when the row/table is absent), and `computeSlaDeadline()` (async).
  - `src/app/api/permissions/route.ts` dropped its local `SLA_HOURS` + `computeSlaDeadline` and now
    `await computeSlaDeadline(...)`.
- `STAGES_BY_ROLE` / `WORKFLOW_STAGES` were already centralized in
  `src/lib/permission-workflow.ts` (the original gap note over-claimed).
- Net effect: an operator changes an SLA deadline by editing a config row; the guide can be
  regenerated from `SELECT * FROM config_permission_sla`, not a hand-maintained copy.

### G7. Per-role onboarding completion state — ALREADY IMPLEMENTED (gap note was stale)
- `onboarding_progress` table (migration `20261231000002_onboarding_progress_unique.sql`:
  UNIQUE(user_id, step) + monotonic-completion constraint trigger) + `src/lib/onboarding.ts`
  (`getUserCompletedSteps` / `markStepCompleted` / `getNextRecommendedStep`, closed `VALID_ONBOARDING_STEPS`
  catalogue) + routes `/api/onboarding/{status,complete,next}`.
- What remains in-code: the role-key → step-catalogue mapping (`ROLE_STEPS` in `src/lib/onboarding.ts`)
  covers only 4 roles (operator, admin, student, parent); the `RoleConfig.onboarding.steps[]` in
  `src/config/roles/*.ts` (20 roles) is a separate UI-walkthrough script, not yet the
  completion-tracked catalogue. **Decision:** whether to unify `ROLE_STEPS` + `RoleConfig.onboarding`
  into one data-driven catalogue (out of scope for this pass — noted, not implemented).
