# Implementation Gaps

Confirmed gaps in the role/authorization model and surrounding platform. Each
is labelled `IMPLEMENTED / PARTIAL / MOCKED / PLANNED / BROKEN / CONFLICT`.
None of these were fixed in this phase (documentation + metadata only); they
are recorded so the next phase does not re-discover them.

## 1. T0 committees — no dedicated console  (`PARTIAL`)
- 10 statutory/advisory committee roles are registered, grantable via
  `POST /api/admin/users/[id]/roles`, and governed by `governance_matrix`
  two-person quorum + escalation ladders.
- **Gap:** no `/council/*`, `/senate/*`, etc. console UI and no
  committee-specific action endpoints. Members act only through admin role
  management + governance surfaces.
- Evidence: `20271207000001`, `src/lib/roles.ts` T0 comment,
  `01-roles/council.yaml` "console: NONE".
- Owner: product + backend. Follow-up: committee console + per-API RBAC.

## 2. Examination desks are API-only  (`PARTIAL`)
- `controller_examinations` + 3 `addl_controller_*` desks have no dedicated
  console; enforcement lives in exam-subsystem APIs.
- `exam_superintendent`/`oie`/`exam_branch` DO have consoles
  (`src/app/superintendent/*`, `src/app/exam-branch/*`).
- **Gap:** capability reference (not a full user manual) is the correct
  output for the four API-only desks; SoD between marks-entry and
  result-processing not individually traced.
- Owner: exam-branch team.

## 3. SSO / Identity is MOCK/PROTOTYPE — not production-ready  (`MOCKED`)
- `AUTH_MODE=*** `keycloak_user_index` + `sso_providers` = 0 rows; Keycloak
  is "a provider kind in the data model only … not implemented".
- **Gap:** realm/group layout + who flips `AUTH_MODE` to live is undecided.
- Evidence: `docs/identity/README.md` §1, `docs/identity/keycloak-institutional-onboarding.md`.
- Owner: security/identity. → DECISIONS-REQUIRED #1.

## 4. ~~`verifyIdToken` hardening gap~~ — **RESOLVED 2026-12-18**
- The decode-only `verifyIdToken()` no longer exists. `src/app/api/v1/identity/auth/oidc/
  callback/route.ts` verifies the Google ID token against Google's JWKS
  (`https://www.googleapis.com/oauth2/v3/certs`) with pinned
  `issuer: https://accounts.google.com` + `audience: clientId` +
  `email_verified` + nonce echo. The Keycloak path verifies against realm
  JWKS + issuer + audience + nonce + email_verified
  (`src/lib/identity/keycloak-oidc.ts` `verifyKeycloakIdToken`).
- 102/102 identity unit tests pass. Remaining item is operational only:
  live activation is blocked on DECISIONS-REQUIRED #1 (realm/group layout +
  who flips `AUTH_MODE`). The stale "decode-only" claim in
  `docs/identity/keycloak-institutional-onboarding.md` A1 was corrected
  2026-12-18.

## 5. Ollama / model-runtime path BROKEN on server  (`BROKEN`)
- `llm-proxy :8080 → host LLM gateway` (Ollama `:11434`) in design, but the
  model runtime **cannot** reach Ollama (stale bind alias; llm-proxy targets
  a removed port). Blocks any LLM-backed enablement (RAG, M1–M3).
- Evidence: `integrated-university-platform/20_UNRESOLVED_QUESTIONS.md` §1.
- Owner: infra. Not role-model work; recorded because it blocks enablement.

## 6. `WEBAUTHN_RP_ID` hostname mismatch  (`CONFLICT` — as-built vs as-intended)
- `.env.example` ships `WEBAUTHN_RP_ID=monitor.cej.in`; live hostname is
  `campus.ucej.in`. WebAuthn breaks unless the live value matches.
- Evidence: `docs/PRODUCTION-STACK.md` §7.
- **Must fix in prod.** Owner: infra/security.

## 7. No OpenAPI/GraphQL contract spec  (`PARTIAL`)
- Integration "API contract version" is not versioned; contracts are
  code + Zod. External `packages/contracts` belongs to UniversityOS, not this
  repo.
- Owner: platform.

## 8. No staging environment  (`PLANNED`)
- Production-only deploy; pre-handover verification must run on prod or a new
  target. This is why Phase 2 (live UI verification) is deferred.
- Owner: infra.

## 9. Pre-existing red tests (not introduced here)
- `tests/unit/csrf-coverage-gate.test.ts` (1 fail) and
  `tests/unit/s3-offsite-u10.test.ts` (4 fails) were red **before** this
  session; unrelated to the role model. Tracked in `docs/PRODUCTION-STACK.md`
  §13 ("test:ci red — KNOWN RED"). Do not claim the role work broke the gate.

## Non-gaps (confirmed OK)
- Role registry end-state (CHECK, registry, `learner`, config tables) is
  **applied + verified live** via `scripts/apply-role-registry-end-state.sh`.
- `warden` removal and `hostel` alias are correctly reflected in live DB.
- 762/772 unit tests pass; the 5 failures are the pre-existing set above.
