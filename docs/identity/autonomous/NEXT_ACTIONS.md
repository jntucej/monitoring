# Next Actions (ordered)

Architecture B (Keycloak) coding is **complete and verified** (initiate route,
JWKS-verified callback, secure-session logout, `keycloak_user_index` migration
applied live, 4 Keycloak unit tests + 22 SSO-matching + 34 authz all green,
tsc clean). Google OAuth client secret is stored server-side in the live `.env`
(never committed; `.env*` is gitignored). Remaining items are owner-only.

1. **[Owner] Deploy Keycloak.** The isolated `keycloak` + `keycloak-postgres`
   services are defined in `docker-compose.yml` (own DB port 5433, host UI
   8081) but will not start until the owner sets `KEYCLOAK_ADMIN_PASSWORD`
   + `KEYCLOAK_DB_PASSWORD` in `.env` (the `:?` guards are deliberate). Then:
   `docker compose up -d keycloak-postgres keycloak` (starts only these two;
   the gate stack is untouched).
2. **[Owner] Create in Keycloak (realm `college`):**
   - Realm `college`, client `college-monitoring` (confidential,
     authorization-code + PKCE S256, redirect
     `https://campus.ucej.in/api/v1/identity/auth/oidc/callback`).
   - Google **identity provider** in the realm: client id
     `78558850875-nljnl73h5dqn67uonmkofr0qmc7mpul4.apps.googleusercontent.com`
     + the secret (already in `.env`), scopes `openid email profile`, and the
     Google "Authorized redirect URI" = the Keycloak broker endpoint
     `https://<KEYCLOAK_HOST>/auth/realms/college/broker/google/endpoint`.
   - Set `KEYCLOAK_ISSUER=https://<KEYCLOAK_HOST>/realms/college` and
     `KEYCLOAK_CLIENT_SECRET` in `.env`.
3. **[Owner] Google console:** confirm the right OAuth client (the pasted
   secret is for `…nljnl73h5dqn67uonmkofr0qmc7mpul4`, which differs from the
   earlier `…292ng8j5um7t3g62t82ped96d3gnf59h`), add the Keycloak broker
   redirect URI + `https://campus.ucej.in` JS origin.
4. **[Then I] Build + test the flow, then set `AUTH_MODE=live`** and wire
   `gate_web` env. No provider row is enabled before the flow passes its
   tests (per the decision's §7).
5. **[Owner] Wire Cloudflare tunnel ingress** for `campus.ucej.in` (404 until
   then) + "Always Use HTTPS".

## Rollback
- `keycloak_user_index` → `DROP TABLE keycloak_user_index` (reversible).
- Keycloak services → `docker compose down keycloak keycloak-postgres`
  (isolated; gate stack untouched).
- No `users`/`student_details`/RBAC change anywhere.
