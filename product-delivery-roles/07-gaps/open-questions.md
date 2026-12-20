# Open Questions — role & permission discovery
# Updated 2026-12-17 (2nd pass). Items 1–8 below: #5, #7, #8 are now RESOLVED
# or CORRECTED in-repo; the rest remain genuine decision requests.

## RESOLVED / CORRECTED this pass
- ~~#5 `warden`/`hostel` legacy~~ — **RESOLVED**: `warden` is already deactivated in the DB
  (`20261125000001` sets `config_roles_registry.warden.is_active=FALSE` + drops it from the CHECK
  + re-points the live account to principal/hostel_manager). The registry *row* remaining is the
  correct state. No further migration needed. `hostel` (legacy, still active) is a separate
  re-export of hostel_manager.
- ~~#7 SLA_HOURS hardcoded~~ — **FIXED (code)**: `SLA_HOURS` promoted to the
  `config_permission_sla` table (new migration `20271231000004`). `resolveSlaHours()` in
  `src/lib/permission-workflow.ts` reads it data-driven with the in-code map as bootstrap fallback.
  The permissions route now `await computeSlaDeadline(...)`. Editing a config row changes an SLA
  deadline without a code change.
- ~~#8 onboarding completion state~~ — **ALREADY IMPLEMENTED (gap note was stale)**:
  `onboarding_progress` table (migration `20261231000002`, UNIQUE(user_id,step) + monotonic
  completion trigger) + `src/lib/onboarding.ts` + `/api/onboarding/{status,complete,next}`.
  Completion state is persisted. Only the role-key → step-catalogue mapping (`ROLE_STEPS`) is still
  in-code; that is the one narrow slice left, tracked under #2-style "data-driven" follow-ups.

## Still open (genuine decision requests)
1. ~~**"Read-only learner" as a first-class role** — no `learner`/`read_only` key in
   `src/lib/roles.ts` or `config_roles_registry`. Closest = `visitor`.~~
   **RESOLVED 2026-12-18:** option (a) was implemented — a real `learner` key now
   exists (`ROLES.LEARNER`, `src/config/roles/learner.ts`, migration
   `20280102000001` registered it in `config_roles_registry` +
   `users_role_check`). The unindexed `read_only_learner.yaml` was reconciled to
   document `learner`; the "Read-only learner" seed entry resolves to `learner`.

2. **SSO runtime activation (IdP group → role-key)** — `keycloak_user_index` + `sso_providers`
   exist but 0 rows; `AUTH_MODE=mock`. **Decision needed:** realm/group layout + who flips
   AUTH_MODE to live. The "which Keycloak realm-role / Google OIDC group maps to which of the 29
   app role keys" mapping is plan-only.

3. **Per-role assessment / knowledge-verification** — no table found for any role. **Decision
   needed:** is a per-role assessment artifact in scope? Where does it live (no LMS, no SCORM, no
   quiz table in this repo)?

4. **chief_warden as a guide audience** — role CONTEXT on principal (audit logs
   `role_context='chief_warden'`), not a user. **Decision needed:** treat as a principal sub-mode
   or a separate onboarding audience.

6. **Feature-flag production defaults** — `KIOSK_SESSION_REQUIRE_PIN` (prod default `true`),
   `TRUSTED_KIOSK_IPS` (prod default empty), `EXIT_FLOW_FAIL_OPEN` (prod default `false`),
   `NEXT_PUBLIC_ALLOW_MOCK_WS` / `ENABLE_MOCK_ANALYTICS` / `ALLOW_DEMO_ANALYTICS` (prod default
   unset/false) — documented defaults live in `docs/env.production.example` (lines 75–76, 175,
   276–281). The live `/opt/monitoring/env/production.env` values are secrets (chmod 600, not in
   repo). **Decision needed:** confirm the live prod values match the documented defaults.
