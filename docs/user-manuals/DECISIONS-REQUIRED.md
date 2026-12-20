# Decisions Required

Consolidated list of **institutional / product decisions** that this
reconciliation surfaced but cannot resolve on its own (no code changes made
without an answer here). Each item: the question, the options, and why it's
blocked. Do **not** implement speculative access for any of these — the
model fails closed until a decision lands.

## 1. SSO runtime activation
- **Question:** What is the Keycloak realm/group (or Google OIDC group)
  layout, and who flips `AUTH_MODE` from `mock` to `live`?
- **Options:** (a) Keycloak realm-roles → app role keys via
  `config_sso_role_mapping` (table now exists, empty); (b) Google OIDC groups;
  (c) keep `keycloak_user_index` identity→account mapping only and leave
  role-granting in the app DB.
- **Live state on cejtest (2026-12-18):** `KEYCLOAK_ISSUER=https://auth.ucej.in/realms/college`
  (discovery → 200), `sso_providers.keycloak enabled=true`,
  `keycloak_user_index` 0 rows, `AUTH_MODE=*** The code path is complete
  and hardened; flipping to live is a one-line `.env` change.
- **Execution pack:** `docs/user-manuals/verification/AUTH-MODE-LIVE-FLIP-RUNBOOK.md`
  (pre-flight → flip → pilot verify → rollback, with RACI).
- **Blocked on:** the three institutional decisions in that runbook §1
  (realm/group → role-key mapping via `config_sso_role_mapping`;
  email-match linkage of the 1591 `users`; named authorized flipper +
  pilot scope) + security sign-off.

## 2. Per-role assessment / knowledge-verification artifact
- **Question:** Is a per-role assessment in scope, and where does it live?
- **Fact:** No table for any role's assessment; no LMS, no SCORM, no quiz
  table in this repo. `learner.assessments.take` is a UX cap, not a backed
  data model.
- **Options:** (a) out of scope; (b) add a quiz/assessment table + workflow;
  (c) external LMS integration.
- **Blocked on:** L&D / product decision.

## 3. `chief_warden` as a guide audience
- **Question:** Treat `chief_warden` as a principal sub-mode or a separate
  onboarding audience?
- **Fact:** It's a role **context** on `principal` (audit
  `role_context='chief_warden'`), not a separate user. Activation path not
  yet traced to a server-authorized, revocable flow (UNVERIFIED).
- **Options:** (a) chapter inside the principal manual; (b) separate
  quick-reference + context-activation reference.
- **Blocked on:** institutional confirmation of how/when the context is
  activated + audited.

## 4. Feature-flag production defaults
- **Question:** Confirm the live prod values match the documented defaults.
- **Flag set:** `KIOSK_SESSION_REQUIRE_PIN` (prod default `true`),
  `TRUSTED_KIOSK_IPS` (default empty), `EXIT_FLOW_FAIL_OPEN` (default
  `false`), `NEXT_PUBLIC_ALLOW_MOCK_WS`, `ENABLE_MOCK_ANALYTICS`,
  `ALLOW_DEMO_ANALYTICS` (default unset/false).
- **Blocked on:** ops confirming live values in `/opt/monitoring/env/production.env`
  (secrets, not in repo).

## 5. DLQ storage location + replay ownership
- **Question:** Where is the outbox/DLQ stored and who replays it?
- **Fact:** outbox/DLQ reuse confirmed, but location + replay owner is an
  open decision (`integrated-university-platform/20_UNRESOLVED_QUESTIONS.md` §5).
- **Blocked on:** platform ownership.

## 6. Product EOL / renewal / tenant-vacation policy
- **Question:** Is there a product-level EOL or renewal cycle?
- **Fact:** `retention_policies` + `retention-cold-archive` exist, but no
  product EOL/renewal cycle (live single tenant).
- **Blocked on:** product/GTM decision.

## 7. `verifyIdToken` + `WEBAUTHN_RP_ID` production hardening
- **`verifyIdToken` — RESOLVED (code, 2026-12-18):** the decode-only verify
  no longer exists; Google + Keycloak ID tokens are verified against JWKS
  with issuer/audience/nonce/email_verified (see
  IMPLEMENTATION-GAPS §4). No further code work.
- **`WEBAUTHN_RP_ID` — OPEN:** live `.env` (line 76) ships the stale
  `monitor.cej.in`; `.env.example` already carries the correct
  `campus.ucej.in`. One-line env change + `docker compose up -d web` needed
  before any WebAuthn use.
- **Blocked on:** security sign-off for the live-auth cutover.

## Standing rule
Until a decision lands, the relevant surface stays in its current
fail-closed / registered-only / mock state. No permission, deny-rule, or
context-activation is added speculatively to close any of these.
