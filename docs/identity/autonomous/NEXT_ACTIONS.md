# Next Actions (ordered)

All coding work for the Institutional-DB → Google SSO → Student-Identity
integration is **complete and verified**. The remaining items are external
decisions / owner-supplied data / a deferred deploy. No further autonomous
coding is queued.

1. **[Owner] D5 decision:** direct-app Google OIDC vs. deploy Keycloak on the
   host. (DB model is identical for both; only the provider record differs.)
2. **[Owner] Supply Google Cloud client id + secret** via the Identity
   Operations Center wizard (`PATCH /providers/[id]`) or `sso_providers`;
   set `AUTH_MODE=live`. Until then the SSO endpoint returns a structured
   503 `PROVIDER_NOT_CONFIGURED` by design.
3. **[Deploy, when authorized] Apply the 3 SSO tables to live `gate_monitor`:**
   ```
   cd /opt/monitoring/compose
   docker compose build web          # bakes 20271230000007 into /app/database/migrations
   docker compose run --rm -T migrate   # additive; probe-validated
   docker compose up -d --no-deps web caddy
   ```
   Probe run already proved: FK OK, `UNIQUE(provider, provider_subject)`
   rejects a duplicate Google subject, idempotent re-run, RLS ON, and live
   `users`=1,588 / `student_details`=1,526 unchanged.
4. **[Owner] Re-capture Identity Operations Center screenshots** (addendum-H):
   the production server on :3000 was started then found dead; restart the
   Next server and re-shoot the 19 `/identity/*` routes.
5. **[Future milestone] Postgres-back the user/session/role/audit repos** in
   `src/lib/identity` (today only the SSO-critical stores moved; the rest stay
   in-memory as the test foundation).
6. **[Future] Staff SSO readiness:** 14/14 faculty missing `employee_id` +
   empty `staff_profiles`; populate before enabling staff sign-in.

## Rollback (if the live migration is ever reverted)
```
docker compose exec -T postgres psql -U postgres -d gate_monitor -c \
  "DROP TABLE IF EXISTS sso_nonce_store, sso_providers, external_identities;
   DELETE FROM schema_migrations WHERE name LIKE '%20271230000007%';"
```
No existing table is dropped; `users`, `student_details`, RBAC are untouched.

## No-push / no-redeploy rule
All of the above stays in local `main` commits. Nothing is pushed to `origin`.
The live migration + redeploy run only on the owner's explicit go.
