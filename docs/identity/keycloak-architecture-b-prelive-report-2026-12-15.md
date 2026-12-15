# Architecture B (Keycloak) pre-live report — 2026-12-15

Status: **SAFE IMPLEMENTATION IN PROGRESS — live provider OFF, AUTH_MODE=mock.**
No production cutover is authorised by this document. Activation remains a
separate owner approval gate (see §7).

## 1. Deployment status (verified live)

- `gate_keycloak` + `gate_keycloak_postgres` are already running (up ~2h) from
  the `/opt/monitoring/compose` compose project, NOT from `/root/monitoring`.
- Image in use: `quay.io/keycloak/keycloak:26.3` (26.3.5, digest
  sha256:c1397bb9d897358d12e53f...1073); own Postgres `postgres:16-alpine`,
  own volumes `compose_keycloak_data` / `compose_keycloak_pgdata`, loopback
  only: 127.0.0.1:8081 (UI), 127.0.0.1:5433 (DB). No public exposure.
- Realm `college` does **not** exist yet (only `master`). The earlier
  bootstrap script failed because it used `client_id=account-console` for a
  password grant, which Keycloak rejects ("Client not allowed for direct
  access grants"). `admin-cli` works (verified). Health: management
  interface on container port 9000 (`/health/ready`); the app-port probe
  8081/health/ready returns 404, which is expected for KC 26.3 default split
  management port — compose healthcheck must target 9000 inside the container.
- `campus.ucej.in` is live (HTTP 200 on `/` and `/login` via Cloudflare
  tunnel). `auth.ucej.in` has **no DNS** — do not assume it.

## 2. Two-checkout divergence (root cause of most gaps)

`/root/monitoring` (ahead 8, has the B code) is NOT the deployed tree.
`/opt/monitoring/compose` (at e77bb6c8e, dirty, has 000007/000008 migrations
+ bootstrap script untracked but lacks `keycloak-oidc.ts` and the
`auth/sso/keycloak` route) IS the deployed tree. Reconciliation is required
before any rebuild. `gate_web` currently has EMPTY AUTH_MODE /
KEYCLOAK_ISSUER / KEYCLOAK_CLIENT_SECRET, so no live Keycloak call is
possible today even if the code were present.

## 3. Gaps vs the owner's 2026-12-15 decisions

1. **keycloak_user_index was already created and applied live** (migration
   20271230000008 reads it below; it exists in gate_monitor with 0 rows).
   Owner decision #4 says do not create it. It is inert (0 rows, unused by
   code). Options: leave inert, or drop it under separate approval.
   This work does NOT use it. Decision needed from owner.
2. Compose in /root pins floating `:24` (no healthcheck, no hostname,
   `--features=openid-connect` is a no-op in 26.x). Must pin 26.3 by digest,
   add 9000 healthcheck, KC_HOSTNAME/proxy config, mem caps, cap_drop.
3. Google secret pasted in chat by the owner must be **rotated**; the client
   ID in the server .env (`...nljnl73h5dqn67uonmkofr0qmc7mpul4`) differs from
   the pasted one (`...292ng8j5um7t3g62t82ped96d3gnf59h`). Reconcile in
   protected server config only. Never in chat, git, logs, or frontend.
4. App code bugs to fix before live (details in implementation):
   - initiate route returns codeVerifier to the client and may emit an empty
     authorizeUrl in "live" mode if the provider row is missing;
   - callback never sends code_verifier to the token endpoint, uses
     providerId default prov-google, never checks the OIDC nonce, never
     verifies email_verified on the google path (decode-only), and never
     issues the app session cookie;
   - logout only surfaces end_session_endpoint; it does not clear the app
     access/refresh cookies;
   - identity match uses the in-memory user store (not gate_monitor users)
     and the direct-Google path is a separate, weaker flow.
5. Callback URLs (both kept distinct):
   - A (Google -> Keycloak): `https://<AUTH_HOST>/realms/college/broker/google/endpoint`
     — modern KC has no `/auth` prefix. `<AUTH_HOST>` must be a real public
     hostname with DNS + tunnel ingress serving Keycloak. `auth.ucej.in`
     does not resolve today; until the owner picks/creates it, A cannot be
     registered with Google. Using 127.0.0.1:8081 is NOT registrable.
   - B (Keycloak -> app): `https://campus.ucej.in/api/v1/identity/auth/oidc/callback`
     — route exists; campus tunnel verified live.

## 4. Realm and client configuration (target)

- Realm `college`, enabled, registration OFF, password policy sane.
- Client `college-monitoring`: confidential, standard flow only, PKCE S256
  enforced, valid redirect = B above, web origins = https://campus.ucej.in,
  post-logout = https://campus.ucej.in/login, scopes openid/profile/email,
  direct-access grants OFF, implicit OFF.
- Google IdP `google` in realm college: client id/secret from protected
  server config (owner-entered after rotation), scopes openid email profile.
  Created only when the owner supplies the rotated secret server-side.

## 5. Provisioning preview (live gate_monitor, read-only)

- users total 1588; unique_id missing 0; unique_id dup groups 0;
  email missing/blank 0; email dup groups 0; ACTIVE 1576; DISABLED 12;
  gmail-like 1518; non-gmail 70. external_identities keycloak rows 0.
- Provisioning keys on users.unique_id (Keycloak username) and DEFAULT
  (KC user id = Keycloak subject) mapped via external_identities
  (provider='keycloak', provider_subject=KC sub). Google upstream subject
  stays inside Keycloak brokering and is NOT stored by the app.

## 6. Security / deterministic tests (target)

PKCE S256 self-consistency; authorize URL shape; JWKS-signed token accepted;
wrong-issuer / wrong-audience / expired / unverified-email rejected; nonce
mismatch rejected; code_verifier sent at exchange; duplicate-subject and
unknown-user and inactive-user handling via services. Live Google ->
Keycloak -> app test only after AUTH_HOST + rotated secret + tunnel ingress.

## 7. Activation gate (separate owner approval — NOT done here)

Do NOT enable the sso_providers keycloak row and do NOT set AUTH_MODE=live
until: realm+client+Google IdP configured with the rotated secret, AUTH_HOST
resolves through the tunnel, deterministic suite green, and the owner
approves. Rollback: disable provider row / AUTH_MODE=mock; `docker compose
stop keycloak keycloak-postgres` (isolated; gate stack untouched); optionally
DROP TABLE keycloak_user_index (owner decision).

## 8. Addendum 2026-12-15 (post-bootstrap verification)

Supersedes stale §1/§4 statements above (realm/IdP now exist):

- KC isolated stack RUNNING ~3h: `gate_keycloak` 26.3 (digest c1397bb9…,
  loopback 127.0.0.1:8081) + `gate_keycloak_postgres` (healthy,
  127.0.0.1:5433), own volumes `compose_keycloak_data`/`compose_keycloak_pgdata`,
  network `compose_gate-net`. Separate from `gate_postgres` — untouched.
- Realm `college`: enabled, registration OFF.
- Client `college-monitoring`: confidential (secret configured, never
  printed), standard flow only, PKCE S256, direct/implicit OFF,
  redirectUris=`https://campus.ucej.in/api/v1/identity/auth/oidc/callback`
  (callback B only — prior localhost test redirect removed),
  webOrigins=`https://campus.ucej.in`.
- Google IdP `google`: enabled, trustEmail=true, clientId+secret configured
  in KC (masked by API; secret value never verified in plaintext here).
  BLOCKER: secret pasted in chat must be rotated by owner server-side;
  server client ID differs from pasted one — reconcile before any live test.
- Discovery issuer is still `http://127.0.0.1:8081/realms/college`;
  `auth.ucej.in` has NO DNS. Callback A
  (`https://AUTH_HOST/realms/college/broker/google/endpoint`) cannot be
  registered until owner creates public auth host + tunnel ingress + KC_HOSTNAME.
- KC users: 0. Provisioning dry-run: 1,583 would-create, 0 dup/missing
  (script `scripts/provision-keycloak-users.mjs`, default dry-run).
- Gate intact: AUTH_MODE=mock, sso_providers 0 rows, kc_linked 0,
  keycloak_user_index inert 0 rows (owner decision pending: leave vs drop).
- Deployed gate_web still lacks B routes (initiate 404) — tree reconcile
  plan: `docs/identity/keycloak-tree-reconciliation-plan.md`. No rebuild done.

Rollback (unchanged): keep AUTH_MODE=mock + no provider row; if KC must be
stopped, `docker compose stop keycloak keycloak-postgres` in
/opt/monitoring/compose (isolated; gate stack untouched).
