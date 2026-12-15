# Current Phase

## Layer
Phase 3 (additive persistence) → **complete**. Phase 12 (test suite) → **complete**.
Remaining items are external-dependency / authorization blockers, not coding work.

## Objective (this pass) — DONE
- Additive SSO schema written + validated on an isolated probe clone.
- Postgres-backed provider / external-identity / nonce repos wired into
  `services.ts` (selected when `AUTH_MODE=live`).
- 22-case matching/linking/eligibility/import test suite written and passing.
- Phase-1 + Phase-2 discovery reports authored (8 docs under
  `docs/identity/discovery/`).
- Harness ledgers updated to the verified state.

## Files modified this pass
- `database/migrations/20271230000007_identity_sso_external_tables.sql` (new)
- `src/lib/identity/repositories-postgres.ts` (new; `.rows` on `query()` fixed)
- `src/lib/identity/services.ts` (Postgres repo swap under `AUTH_MODE=live`)
- `tests/unit/identity-sso-matching.test.ts` (new; 22 cases)
- `docs/identity/discovery/{1-database-schema-inventory,2-existing-user-model,3-student-data-mapping,4-role-and-permission-inventory,5-authentication-gap-analysis,6-migration-risk-report,7-proposed-identity-architecture,phase2-data-profiling}.md`
- `docs/identity/autonomous/*` (ledgers refreshed)

## Exact next action (external only)
1. **Owner decision (D5):** direct-app Google OIDC vs. deploy Keycloak on host.
2. **Owner supplies** Google Cloud client id + secret via the wizard /
   `sso_providers` (or Keycloak realm) — then set `AUTH_MODE=live`.
3. **Apply migration to live `gate_monitor`:**
   `docker compose build web` → `docker compose run --rm -T migrate` (additive
   only; probe-validated). Deferred per the no-redeploy rule; applies on the
   next normal image build.
4. **Re-capture** Identity Operations Center screenshots (production server on
   :3000 was started then found dead; addendum-H item still open).

## Bounded budget
- No further coding loops for this integration: every remaining item is
  external (creds / Keycloak decision / redeploy authorization / screenshots).
- Stop and record a blocker if any next step would modify `users`, drop a
  table, or touch academic data — none of the listed steps do.
